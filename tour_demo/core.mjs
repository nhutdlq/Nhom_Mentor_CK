import {SQLiteStore,TourDAL,DifficultyLevelDAL,UserDAL,RoleDAL,UserRoleDAL,SessionDAL,AuditLogDAL} from './storage.mjs';
import { randomBytes, scryptSync, timingSafeEqual, createHash, createHmac } from 'node:crypto';

export class AppError extends Error { constructor(message,status=400,fieldErrors={}){super(message);this.status=status;this.fieldErrors=fieldErrors;} }
export const hash=s=>createHash('sha256').update(String(s)).digest('hex');
export function passwordHash(password){const salt=randomBytes(16).toString('hex');return `${salt}:${scryptSync(password,salt,32).toString('hex')}`;}
export function passwordOK(password,stored){try {const [salt,h]=stored.split(':');return timingSafeEqual(scryptSync(password,salt,32),Buffer.from(h,'hex'));}catch{return false;}}
export class TourSystem {
 constructor(path=':memory:',options={}){
  this.store=new SQLiteStore(path);this.db=this.store.db;
  this.tourDAL=new TourDAL(this.store);this.difficultyLevelDAL=new DifficultyLevelDAL(this.store);this.userDAL=new UserDAL(this.store);this.roleDAL=new RoleDAL(this.store);this.userRoleDAL=new UserRoleDAL(this.store);this.sessionDAL=new SessionDAL(this.store);this.auditLogDAL=new AuditLogDAL(this.store);
  this.clock=options.clock??(()=>new Date());this.secret=options.secret??randomBytes(32).toString('hex');
  this.seed();
 }
 now(){return this.clock().toISOString();}
 one(sql,...args){return this.store.one(sql,...args);}
 all(sql,...args){return this.store.all(sql,...args);}
 run(sql,...args){return this.store.run(sql,...args);}
 tx(fn){return this.store.tx(fn);}
 audit(actor,action,type,id,detail=''){this.auditLogDAL.append(actor,action,type,id,detail,this.now());}
 param(code){return this.one('SELECT value FROM parameters WHERE code=?',code).value;}
 seed(){if(this.one('SELECT count(*) n FROM users').n)return;
  this.tx(()=>{
   this.run('INSERT INTO difficulty_levels VALUES(1,?,?)','Trung bình','Phù hợp người có sức khỏe và chuẩn bị cơ bản.');
   this.run('INSERT INTO difficulty_levels VALUES(2,?,?)','Dễ','Trải nghiệm nhẹ.');
   this.run('INSERT INTO difficulty_levels VALUES(3,?,?)','Khó','Cần thể lực và kỹ năng phù hợp.');
   const params=[['HOLD_MINUTES',15],['CANCEL_HOURS',72],['MAX_TICKETS',10],['TOKEN_MINUTES',10],['CAPACITY_MIN',5],['CAPACITY_MAX',45]];
   params.forEach(([k,v])=>this.run('INSERT INTO parameters VALUES(?,?,?,?)',k,v,k,this.now()));
   for(const [id,name,price] of [[1,'Trekking trải nghiệm 3 ngày 2 đêm',3800000],[2,'Khám phá thiên nhiên và chèo SUP',1500000]]){
    this.run('INSERT INTO tours VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,name,'Tour trải nghiệm nội địa, dữ liệu minh họa.','Ngày 1 di chuyển; ngày 2 trải nghiệm; ngày cuối trở về.',id===1?3:2,'Thành phố Hồ Chí Minh',price,1,1,1,this.now());
    const start=new Date(this.clock().getTime()+45*86400000);start.setUTCHours(1,0,0,0);
    const end=new Date(start.getTime()+(id===1?2:1)*86400000+9*3600000);
    this.run('INSERT INTO departures VALUES(?,?,?,?,?,?,?,?,?)',id,id,start.toISOString(),end.toISOString(),new Date(start.getTime()-86400000).toISOString(),20,price,1,1);
   }
   const perms=['tour_write','departure_write','order_read','order_cancel','finance','report','manifest','user_admin'];
   perms.forEach(k=>this.run('INSERT INTO permissions VALUES(?,?)',k,k));
   const rp={admin:perms,dieuhanh:['tour_write','departure_write','order_read','manifest'],kinhdoanh:['order_read','order_cancel'],ketoan:['order_read','finance','report']};
   for(const [role,rights] of Object.entries(rp)){this.run('INSERT INTO roles VALUES(?,?)',role,role);rights.forEach(k=>this.run('INSERT INTO role_permissions VALUES(?,?)',role,k));}
   for(const [i,user,role] of [[1,'admin','admin'],[2,'dieuhanh','dieuhanh'],[3,'ketoan','ketoan'],[4,'kinhdoanh','kinhdoanh']]){
    this.run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',i,user,user,passwordHash('Mentor@2026'),1,0,this.now());this.run('INSERT INTO user_roles VALUES(?,?)',i,role);
   }
  });
 }
 expire(){return this.tx(()=>this.expireInTx());}
 expireInTx(){const now=this.now();const expired=this.all("SELECT id FROM bookings WHERE status='CHO_THANH_TOAN' AND expires_at<=?",now);
  for(const b of expired){this.run("UPDATE bookings SET status='HET_HAN',version=version+1 WHERE id=?",b.id);this.run("UPDATE payment_intents SET status='EXPIRED' WHERE booking_id=?",b.id);this.audit('SYSTEM','EXPIRE','booking',b.id);}
  return expired.length;
 }
 seats(departureId){const d=this.one('SELECT capacity FROM departures WHERE id=?',departureId);if(!d)throw new AppError('Không tìm thấy đợt',404);
  const x=this.one("SELECT coalesce(sum(CASE WHEN status='DA_THANH_TOAN' THEN tickets ELSE 0 END),0) sold, coalesce(sum(CASE WHEN status='CHO_THANH_TOAN' AND expires_at>? THEN tickets ELSE 0 END),0) held FROM bookings WHERE departure_id=?",this.now(),departureId);
  return {capacity:d.capacity,sold:x.sold,held:x.held,available:d.capacity-x.sold-x.held};
 }
 departureCatalog(){return this.all("SELECT d.*,t.name tour_name,coalesce(sum(CASE WHEN b.status='DA_THANH_TOAN' THEN b.tickets ELSE 0 END),0) sold,coalesce(sum(CASE WHEN b.status='CHO_THANH_TOAN' AND b.expires_at>? THEN b.tickets ELSE 0 END),0) held FROM departures d JOIN tours t ON t.id=d.tour_id LEFT JOIN bookings b ON b.departure_id=d.id GROUP BY d.id ORDER BY d.id",this.now()).map(d=>({...d,available:d.capacity-d.sold-d.held}));}
 catalog(q='',filters={}){
  const f=filters, numeric=k=>{if(f[k]===undefined||f[k]==='')return null;const n=Number(f[k]);if(!Number.isSafeInteger(n)||n<0)throw new AppError('Bộ lọc không hợp lệ',400,{[k]:'Nhập số nguyên không âm'});return n;};
  const min=numeric('min_price'),max=numeric('max_price'),level=numeric('difficulty_id');
  if(min!==null&&max!==null&&min>max)throw new AppError('Giá tối thiểu lớn hơn giá tối đa');
  for(const k of ['date_from','date_to'])if(f[k]&&(!/^\d{4}-\d{2}-\d{2}$/.test(f[k])||Number.isNaN(Date.parse(f[k]))||new Date(f[k]).toISOString().slice(0,10)!==f[k]))throw new AppError('Ngày lọc không hợp lệ');
  if(f.date_from&&f.date_to&&f.date_from>f.date_to)throw new AppError('Khoảng ngày không hợp lệ');
  const departures=this.departureCatalog();
  return this.all('SELECT t.*,l.name difficulty FROM tours t JOIN difficulty_levels l ON t.difficulty_id=l.id WHERE t.active=1 AND t.name LIKE ?',`%${q}%`).filter(t=>(level===null||t.difficulty_id===level)&&(!f.origin||t.origin.toLocaleLowerCase('vi').includes(String(f.origin).toLocaleLowerCase('vi')))).map(t=>({...t,departures:departures.filter(d=>d.tour_id===t.id).sort((a,b)=>a.starts_at.localeCompare(b.starts_at))})).map(t=>({...t,departures:t.departures.filter(d=>{
   const day=new Date(Date.parse(d.starts_at)+7*3600000).toISOString().slice(0,10);
   return (min===null||d.price>=min)&&(max===null||d.price<=max)&&(!f.date_from||day>=f.date_from)&&(!f.date_to||day<=f.date_to);
  })})).filter(t=>!(min!==null||max!==null||f.date_from||f.date_to)||t.departures.length);
 }
 validatePeople(b){if(!Number.isInteger(b.tickets)||b.tickets<1||b.tickets>this.param('MAX_TICKETS'))throw new AppError('Số vé phải từ 1 đến '+this.param('MAX_TICKETS'),400,{tickets:'Số vé không hợp lệ'});
  if(!b.contact_name?.trim()||!/^[0-9+][0-9 -]{8,15}$/.test(b.phone??'')||!/^\S+@\S+\.\S+$/.test(b.email??''))throw new AppError('Thông tin liên hệ không hợp lệ');
  if(!Array.isArray(b.passengers)||b.passengers.length!==b.tickets)throw new AppError('Số hành khách phải bằng số vé');
  for(const p of b.passengers)if(!p.name?.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(p.birth_date??'')||Number.isNaN(Date.parse(p.birth_date))||new Date(p.birth_date).toISOString().slice(0,10)!==p.birth_date||p.birth_date>this.now().slice(0,10)||!['Nam','Nữ','Khác'].includes(p.gender))throw new AppError('Thông tin hành khách không hợp lệ');
  for(const p of b.passengers)if(p.document_no!=null&&(typeof p.document_no!=='string'||p.document_no.length>50))throw new AppError('Giấy tờ mẫu tối đa 50 ký tự');
 }
 book(b){this.validatePeople(b);return this.tx(()=>{
  this.expireInTx();const d=this.one('SELECT d.*,t.active FROM departures d JOIN tours t ON d.tour_id=t.id WHERE d.id=?',b.departure_id);
  if(!d||!d.open||!d.active||d.cutoff_at<=this.now())throw new AppError('Đợt không còn mở bán');
  if(this.seats(d.id).available<b.tickets)throw new AppError('Không đủ chỗ',409);
  const code='B'+randomBytes(5).toString('hex').toUpperCase();const expires=new Date(this.clock().getTime()+this.param('HOLD_MINUTES')*60000).toISOString();
  const id=Number(this.run('INSERT INTO bookings(code,departure_id,contact_name,phone,email,tickets,unit_price,total,status,created_at,expires_at,cancel_hours) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',code,d.id,b.contact_name.trim(),b.phone,b.email.toLowerCase(),b.tickets,d.price,d.price*b.tickets,'CHO_THANH_TOAN',this.now(),expires,this.param('CANCEL_HOURS')).lastInsertRowid);
  for(const p of b.passengers)this.run('INSERT INTO passengers(booking_id,name,birth_date,gender,document_no,notes) VALUES(?,?,?,?,?,?)',id,p.name.trim(),p.birth_date,p.gender,p.document_no??null,p.notes??'');
  this.run('INSERT INTO payment_intents(booking_id,provider,provider_order,payment_url,amount,status,expires_at) VALUES(?,?,?,?,?,?,?)',id,'MOCK',code,'#payment/'+code,d.price*b.tickets,'CREATED',expires);
  this.audit('CUSTOMER','CREATE','booking',id);this.mail(id,b.email,'Đơn đặt Tour '+code,'Đã tạo đơn; giữ chỗ đến '+expires);
  return this.one('SELECT * FROM bookings WHERE id=?',id);
 });}
 mail(id,email,subject,body){this.run('INSERT INTO email_outbox(booking_id,recipient,subject,body,status,created_at) VALUES(?,?,?,?,?,?)',id,email,subject,body,'MO_PHONG',this.now());}
 login(username,password){const u=this.one('SELECT * FROM users WHERE username=?',username);if(!u||!u.active||!passwordOK(password,u.password_hash))throw new AppError('Sai thông tin hoặc tài khoản bị khóa',401);
  const token=randomBytes(32).toString('hex');this.run('INSERT INTO sessions VALUES(?,?,?,?)',hash(token),u.id,new Date(this.clock().getTime()+3600000).toISOString(),this.now());
  return {token,user:{id:u.id,name:u.name,username:u.username,must_change:u.must_change},permissions:this.rights(u.id)};
 }
 rights(id){return this.all('SELECT DISTINCT permission_code FROM user_roles ur JOIN role_permissions rp ON rp.role_code=ur.role_code WHERE user_id=?',id).map(p=>p.permission_code);}
 require(token,permission){const u=this.one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1',hash(token??''),this.now());if(!u)throw new AppError('Cần đăng nhập',401);if(permission&&!this.rights(u.id).includes(permission))throw new AppError('Không có quyền',403);return u;}
 requestAccess(code,email){const b=this.one('SELECT * FROM bookings WHERE code=? AND email=?',code,String(email).toLowerCase());if(!b)return {message:'Nếu thông tin phù hợp, liên kết xác minh đã được tạo trong hộp thư mô phỏng.'};
  const token=randomBytes(32).toString('hex');this.run('INSERT INTO customer_tokens VALUES(?,?,?,?,?,?)',hash(token),b.id,'LINK',new Date(this.clock().getTime()+this.param('TOKEN_MINUTES')*60000).toISOString(),null,this.now());this.mail(b.id,b.email,'Xác minh quyền truy cập đơn','Liên kết mô phỏng: #verify/'+token);return {message:'Nếu thông tin phù hợp, liên kết xác minh đã được tạo trong hộp thư mô phỏng.'};
 }
 verify(token){return this.tx(()=>{const x=this.one("SELECT * FROM customer_tokens WHERE token_hash=? AND purpose='LINK' AND used_at IS NULL AND expires_at>?",hash(token),this.now());if(!x)throw new AppError('Liên kết hết hạn hoặc đã dùng',401);this.run('UPDATE customer_tokens SET used_at=? WHERE token_hash=?',this.now(),x.token_hash);const access=randomBytes(32).toString('hex');this.run('INSERT INTO customer_tokens VALUES(?,?,?,?,?,?)',hash(access),x.booking_id,'ACCESS',new Date(this.clock().getTime()+this.param('TOKEN_MINUTES')*60000).toISOString(),null,this.now());return {access,booking_id:x.booking_id};});}
 customer(token,id){const x=this.one("SELECT * FROM customer_tokens WHERE token_hash=? AND purpose='ACCESS' AND booking_id=? AND expires_at>?",hash(token??''),id,this.now());if(!x)throw new AppError('Cần xác minh email của đơn',403);return x;}
 booking(id){const b=this.one('SELECT b.*,d.starts_at,t.name tour_name FROM bookings b JOIN departures d ON d.id=b.departure_id JOIN tours t ON t.id=d.tour_id WHERE b.id=?',id);if(!b)throw new AppError('Không tìm thấy đơn',404);return {...b,passengers:this.all('SELECT * FROM passengers WHERE booking_id=?',id),refunds:this.all('SELECT * FROM refunds WHERE booking_id=?',id)};}
 sign(payload){return createHmac('sha256',this.secret).update(JSON.stringify(payload)).digest('hex');}
 webhook(payload,signature){const expected=this.sign(payload);if(typeof signature!=='string'||!(/^[0-9a-f]{64}$/i).test(signature)||!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(signature,'hex')))throw new AppError('Chữ ký mô phỏng không hợp lệ',400);
  if(!payload.transaction_id||!Number.isSafeInteger(payload.amount)||payload.amount<=0||!payload.order_code)throw new AppError('Giao dịch không hợp lệ');
  return this.tx(()=>{this.expireInTx();const old=this.one('SELECT * FROM payments WHERE provider=? AND provider_tx=?','MOCK',payload.transaction_id);if(old)return {duplicate:true,status:old.status};
   const b=this.one('SELECT * FROM bookings WHERE code=?',payload.order_code);let status='CHO_DOI_SOAT',reason='Không tìm thấy đơn';
   if(b){reason=b.status!=='CHO_THANH_TOAN'?'Đơn không còn giữ chỗ':payload.amount!==b.total?'Số tiền không khớp':'';
    if(!reason){status='DA_XAC_MINH';this.run("UPDATE bookings SET status='DA_THANH_TOAN',paid_at=?,version=version+1 WHERE id=?",this.now(),b.id);this.run("UPDATE payment_intents SET status='PAID' WHERE booking_id=?",b.id);this.mail(b.id,b.email,'Xác nhận thanh toán','Đơn '+b.code+' đã thanh toán.');}}
   this.run('INSERT INTO payments(provider,provider_tx,booking_id,order_code,amount,status,received_at,reason,payload_hash) VALUES(?,?,?,?,?,?,?,?,?)','MOCK',payload.transaction_id,b?.id??null,payload.order_code,payload.amount,status,this.now(),reason,hash(JSON.stringify(payload)));
   this.audit('GATEWAY_MOCK','PAYMENT','booking',b?.id??payload.order_code,status);return {duplicate:false,status,reason};
  });}
 cancel(id,reason,actor='CUSTOMER'){return this.tx(()=>{this.expireInTx();const b=this.booking(id);if(['DA_HUY','HET_HAN'].includes(b.status))return b;
  if(b.status==='DA_THANH_TOAN'&&Date.parse(b.starts_at)-this.clock().getTime()<b.cancel_hours*3600000)throw new AppError('Không đủ mốc '+b.cancel_hours+' giờ để hủy tự động',409);
  this.run("UPDATE bookings SET status='DA_HUY',canceled_at=?,cancellation_reason=?,version=version+1 WHERE id=?",this.now(),reason||'Khách yêu cầu',id);this.run("UPDATE payment_intents SET status='CANCELED' WHERE booking_id=?",id);
  if(b.status==='DA_THANH_TOAN'){const pay=this.one("SELECT * FROM payments WHERE booking_id=? AND status='DA_XAC_MINH'",id);this.run('INSERT INTO refunds(payment_id,booking_id,amount,status,reason,requested_at) VALUES(?,?,?,?,?,?)',pay.id,id,pay.amount,'CHO_HOAN',reason||'Hủy đủ điều kiện',this.now());}
  this.audit(actor,'CANCEL','booking',id);return this.booking(id);
 });}
 reconcileRefund(paymentId,reason,user){return this.tx(()=>{const pay=this.one('SELECT * FROM payments WHERE id=?',paymentId);if(!pay||pay.status!=='CHO_DOI_SOAT')throw new AppError('Chỉ lập hoàn cho giao dịch đang đối soát');const old=this.one('SELECT * FROM refunds WHERE payment_id=?',paymentId);if(old)return old;
  const id=Number(this.run('INSERT INTO refunds(payment_id,booking_id,amount,status,reason,requested_at) VALUES(?,?,?,?,?,?)',paymentId,pay.booking_id,pay.amount,'CHO_HOAN',reason,this.now()).lastInsertRowid);this.audit(user.username,'REFUND_REQUEST','payment',paymentId,reason);return this.one('SELECT * FROM refunds WHERE id=?',id);
 });}
 completeRefund(id,amount,receipt,user){return this.tx(()=>{const r=this.one('SELECT * FROM refunds WHERE id=?',id);if(!r)throw new AppError('Không tìm thấy hồ sơ',404);if(r.status==='DA_HOAN')return r;if(amount!==r.amount||!receipt?.trim())throw new AppError('Số tiền hoặc chứng từ không hợp lệ');
  if(this.one('SELECT id FROM refunds WHERE receipt=?',receipt))throw new AppError('Chứng từ đã dùng',409);
  this.run("UPDATE refunds SET status='DA_HOAN',completed_at=?,receipt=?,processed_by=? WHERE id=?",this.now(),receipt,user.id,id);
  this.run("UPDATE payments SET status='DA_HOAN' WHERE id=? AND status='CHO_DOI_SOAT'",r.payment_id);
  this.audit(user.username,'REFUND_COMPLETE','refund',id,receipt);return this.one('SELECT * FROM refunds WHERE id=?',id);
 });}
 report(from='0000',to='9999',filters={}){for(const t of [from,to])if(!['0000','9999'].includes(t)&&(Number.isNaN(Date.parse(t))||!/^\d{4}-\d{2}-\d{2}T/.test(t)))throw new AppError('Kỳ báo cáo không hợp lệ');if(from>to)throw new AppError('Kỳ báo cáo không hợp lệ');
  const conditions=[],values=[];for(const [k,col] of [['tour_id','d.tour_id'],['departure_id','d.id']])if(filters[k]!==undefined&&filters[k]!==''){const v=Number(filters[k]);if(!Number.isInteger(v)||v<1)throw new AppError('Bộ lọc báo cáo không hợp lệ');conditions.push(col+'=?');values.push(v);}
  const scope=conditions.length?' AND p.booking_id IN (SELECT b.id FROM bookings b JOIN departures d ON d.id=b.departure_id WHERE '+conditions.join(' AND ')+')':'';
  const income=this.one("SELECT coalesce(sum(p.amount),0) n FROM payments p WHERE p.status='DA_XAC_MINH' AND p.received_at>=? AND p.received_at<?"+scope,from,to,...values).n;
  const refunds=this.one("SELECT coalesce(sum(r.amount),0) n FROM refunds r JOIN payments p ON p.id=r.payment_id WHERE r.status='DA_HOAN' AND r.completed_at>=? AND r.completed_at<? AND p.status='DA_XAC_MINH'"+scope,from,to,...values).n;
  const unresolved=this.one("SELECT coalesce(sum(p.amount),0) n FROM payments p WHERE p.status='CHO_DOI_SOAT' AND p.received_at>=? AND p.received_at<?"+scope,from,to,...values).n;
  return {income,refunds,net:income-refunds,unresolved,departures:this.departureCatalog().filter(d=>(!filters.tour_id||d.tour_id===Number(filters.tour_id))&&(!filters.departure_id||d.id===Number(filters.departure_id))).map(({id,capacity,sold,held,available})=>({id,capacity,sold,held,available}))};
 }
 manifest(id){return this.all("SELECT b.code,p.name,p.birth_date,p.gender,p.document_no,p.notes FROM passengers p JOIN bookings b ON b.id=p.booking_id WHERE b.departure_id=? AND b.status='DA_THANH_TOAN' ORDER BY b.id,p.id",id);}
 saveTour(data,user){const id=data.id;const fields=[data.name?.trim(),data.description?.trim()??'',data.itinerary?.trim()??'',data.days,data.origin?.trim(),data.reference_price,data.difficulty_id];
  if(!fields[0]||!fields[4]||fields[0].length<5||fields[0].length>200||!Number.isInteger(data.days)||data.days<1||!Number.isSafeInteger(data.reference_price)||data.reference_price<=0)throw new AppError('Thông tin Tour không hợp lệ');
  const errors={};if(!fields[1])errors.description='Mô tả không được để trống';if(!fields[2])errors.itinerary='Lịch trình không được để trống';
  if(!Number.isInteger(data.difficulty_id)||!this.one('SELECT id FROM difficulty_levels WHERE id=?',data.difficulty_id))errors.difficulty_id='Chọn mức độ hợp lệ';
  if(this.one('SELECT id FROM tours WHERE name=? AND id<>?',fields[0],id??0))errors.name='Tên tour đã tồn tại';
  if(Object.keys(errors).length)throw new AppError('Kiểm tra các trường được đánh dấu',400,errors);
  return this.tx(()=>{if(id){const old=this.tourDAL.getTour(id);if(!old)throw new AppError('Không tìm thấy Tour',404);if(old.version!==data.version)throw new AppError('Tour đã được cập nhật, hãy tải lại',409);this.run('UPDATE tours SET name=?,description=?,itinerary=?,days=?,origin=?,reference_price=?,difficulty_id=?,version=version+1 WHERE id=?',...fields,id);}else data.id=Number(this.run('INSERT INTO tours(name,description,itinerary,days,origin,reference_price,difficulty_id,created_at) VALUES(?,?,?,?,?,?,?,?)',...fields,this.now()).lastInsertRowid);
   this.audit(user.username,'SAVE_TOUR','tour',data.id);return this.one('SELECT * FROM tours WHERE id=?',data.id);
  });}
 removeTour(id,user){return this.tx(()=>{if(!this.tourDAL.getTour(id))throw new AppError('Không tìm thấy Tour',404);if(this.one("SELECT d.id FROM departures d WHERE d.tour_id=? AND (d.open=1 OR EXISTS(SELECT 1 FROM bookings b WHERE b.departure_id=d.id AND (b.status='DA_THANH_TOAN' OR (b.status='CHO_THANH_TOAN' AND b.expires_at>?))))",id,this.now()))throw new AppError('Còn đợt mở bán hoặc đơn hiệu lực',409);
  if(this.one('SELECT id FROM departures WHERE tour_id=?',id)){this.run('UPDATE tours SET active=0,version=version+1 WHERE id=?',id);}else this.run('DELETE FROM tours WHERE id=?',id);this.audit(user.username,'REMOVE_TOUR','tour',id);return {ok:true};
 });}
 saveDeparture(data,user){return this.tx(()=>{this.expireInTx();const old=data.id?this.one('SELECT * FROM departures WHERE id=?',data.id):null;if(data.id&&!old)throw new AppError('Không tìm thấy đợt',404);
  const tour=this.one('SELECT * FROM tours WHERE id=?',data.tour_id);if(!tour?.active)throw new AppError('Tour không hoạt động');
  const times=['starts_at','ends_at','cutoff_at'];for(const k of times)if(!data[k]||Number.isNaN(Date.parse(data[k])))throw new AppError('Lịch không hợp lệ');
  if(data.starts_at.slice(0,10)<=this.now().slice(0,10)||data.ends_at<data.starts_at||data.cutoff_at>data.starts_at||!Number.isInteger(data.capacity)||data.capacity<this.param('CAPACITY_MIN')||data.capacity>this.param('CAPACITY_MAX')||!Number.isSafeInteger(data.price)||data.price<=0)throw new AppError('Lịch, giá hoặc sức chứa không hợp lệ');
  if(old){if(old.version!==data.version)throw new AppError('Đợt đã thay đổi, hãy tải lại',409);const s=this.seats(old.id);if(data.capacity<s.held+s.sold)throw new AppError('Sức chứa thấp hơn số chỗ hiệu lực',409);if((s.held+s.sold)>0&&(data.starts_at!==old.starts_at||data.ends_at!==old.ends_at||data.tour_id!==old.tour_id))throw new AppError('Không đổi lịch khi có đơn hiệu lực',409);this.run('UPDATE departures SET tour_id=?,starts_at=?,ends_at=?,cutoff_at=?,capacity=?,price=?,version=version+1 WHERE id=?',data.tour_id,data.starts_at,data.ends_at,data.cutoff_at,data.capacity,data.price,old.id);}else data.id=Number(this.run('INSERT INTO departures(tour_id,starts_at,ends_at,cutoff_at,capacity,price,open) VALUES(?,?,?,?,?,?,?)',data.tour_id,data.starts_at,data.ends_at,data.cutoff_at,data.capacity,data.price,data.open?1:0).lastInsertRowid);
  this.audit(user.username,'SAVE_DEPARTURE','departure',data.id);return this.one('SELECT * FROM departures WHERE id=?',data.id);
 });}
 toggleDeparture(id,open,user){return this.tx(()=>{const d=this.one('SELECT d.*,t.active FROM departures d JOIN tours t ON t.id=d.tour_id WHERE d.id=?',id);if(!d)throw new AppError('Không tìm thấy đợt',404);if(open&&(!d.active||d.cutoff_at<=this.now()||this.seats(id).available<=0))throw new AppError('Không thể mở bán',409);this.run('UPDATE departures SET open=?,version=version+1 WHERE id=?',open?1:0,id);this.audit(user.username,'TOGGLE_DEPARTURE','departure',id);return {ok:true};});}
 saveUser(data,actor){return this.tx(()=>{
  data={...data,roles:Array.isArray(data.roles)?[...new Set(data.roles)]:data.roles};
  const errors={};if(!/^[A-Za-z0-9_]{3,50}$/.test(data.username??''))errors.username='Tên đăng nhập gồm 3–50 chữ, số hoặc dấu gạch dưới';
  if(!data.name?.trim())errors.name='Nhập họ tên';
  if(!Array.isArray(data.roles)||!data.roles.length||data.roles.some(r=>!this.one('SELECT code FROM roles WHERE code=?',r)))errors.roles='Chọn ít nhất một nhóm hợp lệ';
  if(this.one('SELECT id FROM users WHERE username=? AND id<>?',data.username??'',data.id??0))errors.username='Tên đăng nhập đã tồn tại';
  if(Object.keys(errors).length)throw new AppError('Kiểm tra thông tin tài khoản',400,errors);
  if(data.id){const old=this.userDAL.get(data.id);if(!old)throw new AppError('Không tìm thấy tài khoản',404);
   const isAdmin=this.userRoleDAL.list(data.id).includes('admin');
   if(old.active&&isAdmin&&(!data.active||!data.roles.includes('admin'))&&this.one("SELECT count(*) n FROM users u JOIN user_roles r ON r.user_id=u.id WHERE u.active=1 AND r.role_code='admin'").n<=1)throw new AppError('Không làm mất quản trị viên hoạt động cuối cùng',409);
   this.run('UPDATE users SET username=?,name=?,active=? WHERE id=?',data.username,data.name.trim(),data.active?1:0,data.id);
   this.run('DELETE FROM user_roles WHERE user_id=?',data.id);this.sessionDAL.revoke(data.id);
  }else{if(typeof data.password!=='string'||data.password.length<8)throw new AppError('Mật khẩu ít nhất 8 ký tự',400,{password:'Nhập ít nhất 8 ký tự'});
   data.id=Number(this.run('INSERT INTO users(username,name,password_hash,active,must_change,created_at) VALUES(?,?,?,?,?,?)',data.username,data.name.trim(),passwordHash(data.password),1,1,this.now()).lastInsertRowid);}
  for(const role of data.roles)this.run('INSERT INTO user_roles VALUES(?,?)',data.id,role);
  this.audit(actor.username,'SAVE_USER','user',data.id);return {id:data.id};
 });}
 listOrders(filters={}){this.expire();const clauses=[],values=[];
  for(const [k,col] of [['code','b.code'],['email','b.email']])if(filters[k]){clauses.push(col+' LIKE ?');values.push('%'+filters[k]+'%');}
  if(filters.departure_id){if(!Number.isInteger(Number(filters.departure_id)))throw new AppError('Mã đợt không hợp lệ');clauses.push('b.departure_id=?');values.push(Number(filters.departure_id));}
  if(filters.status){if(!['CHO_THANH_TOAN','DA_THANH_TOAN','DA_HUY','HET_HAN'].includes(filters.status))throw new AppError('Trạng thái không hợp lệ');clauses.push('b.status=?');values.push(filters.status);}
  const bounds={};for(const key of ['created_from','created_to'])if(filters[key]){const value=String(filters[key]);if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw new AppError('Ngày tạo không hợp lệ');bounds[key]=value;}
  if(bounds.created_from&&bounds.created_to&&bounds.created_from>bounds.created_to)throw new AppError('Khoảng ngày tạo không hợp lệ');
  if(bounds.created_from){clauses.push('b.created_at>=?');values.push(new Date(bounds.created_from+'T00:00:00+07:00').toISOString());}
  if(bounds.created_to){clauses.push('b.created_at<?');values.push(new Date(Date.parse(bounds.created_to+'T00:00:00+07:00')+86400000).toISOString());}
  return this.all('SELECT b.*,t.name tour_name FROM bookings b JOIN departures d ON d.id=b.departure_id JOIN tours t ON t.id=d.tour_id'+(clauses.length?' WHERE '+clauses.join(' AND '):'')+' ORDER BY b.id DESC',...values);
 }
 loadTourCatalog(token){this.require(token,'tour_write');return {tours:this.tourDAL.list(),levels:this.difficultyLevelDAL.list()};}
 getTour(token,id){this.require(token,'tour_write');const t=this.tourDAL.getTour(id);if(!t)throw new AppError('Không tìm thấy Tour',404);return t;}
 loadUserCatalog(token){this.require(token,'user_admin');return {users:this.userDAL.list().map(u=>({...u,roles:this.userRoleDAL.list(u.id)})),roles:this.roleDAL.list()};}
 getUserWithRoles(token,id){this.require(token,'user_admin');const u=this.userDAL.get(id);if(!u)throw new AppError('Không tìm thấy tài khoản',404);return {...u,roles:this.userRoleDAL.list(id)};}
 createUser(token,username,name,password,roles){const actor=this.require(token,'user_admin');return this.saveUser({username,name,password,roles},actor);}
 saveUserRoles(token,id,roles){const actor=this.require(token,'user_admin'),old=this.getUserWithRoles(token,id);return this.saveUser({...old,roles},actor);}
 setUserActive(token,id,active){if(typeof active!=='boolean')throw new AppError('Trạng thái không hợp lệ');const actor=this.require(token,'user_admin'),old=this.getUserWithRoles(token,id);return this.saveUser({...old,active},actor);}
 logout(token){this.run('DELETE FROM sessions WHERE token_hash=?',hash(token??''));return {ok:true};}
 saveParameters(values,user){return this.tx(()=>{const current=Object.fromEntries(this.all('SELECT code,value FROM parameters').map(x=>[x.code,x.value]));
  for(const [k,v] of Object.entries(values)){if(!(k in current)||!Number.isInteger(v)||v<=0)throw new AppError('Tham số phải là số nguyên dương đã khai báo');current[k]=v;}
  if(current.MAX_TICKETS>10||current.CAPACITY_MIN<5||current.CAPACITY_MAX>45||current.CAPACITY_MIN>current.CAPACITY_MAX)throw new AppError('Vượt trần dữ liệu: 10 vé và sức chứa 5–45');
  for(const [k,v] of Object.entries(values))this.run('UPDATE parameters SET value=?,updated_at=? WHERE code=?',v,this.now(),k);
  this.audit(user.username,'PARAMETERS_UPDATE','parameters','ALL',JSON.stringify(values));return current;
 });}
 reconcilePayment(input,user){return this.tx(()=>{
  this.expireInTx();const pay=this.one('SELECT * FROM payments WHERE id=?',input.payment_id);
  if(!pay)throw new AppError('Không tìm thấy giao dịch',404);
  if(!input.source?.trim()||!input.conclusion?.trim())throw new AppError('Cần nguồn kiểm tra và kết luận');
  if(input.action==='confirm'){
   if(input.consent!==true)throw new AppError('Cần ghi nhận khách đồng ý ghép khoản tiền vào đơn đích');
   if(pay.status!=='CHO_DOI_SOAT'||this.one('SELECT id FROM refunds WHERE payment_id=?',pay.id))throw new AppError('Giao dịch đã xử lý hoặc có hồ sơ hoàn',409);
   const b=this.one('SELECT * FROM bookings WHERE code=?',input.booking_code);
   if(!b||b.status!=='CHO_THANH_TOAN'||b.expires_at<=this.now()||b.total!==pay.amount)throw new AppError('Chỉ ghép khoản đủ tiền với đơn còn giữ chỗ',409);
   if(this.one("SELECT id FROM payments WHERE booking_id=? AND status='DA_XAC_MINH'",b.id))throw new AppError('Đơn đã có khoản thu',409);
   this.run("UPDATE payments SET booking_id=?,status='DA_XAC_MINH',reason=? WHERE id=?",b.id,input.conclusion.trim(),pay.id);
   this.run("UPDATE bookings SET status='DA_THANH_TOAN',paid_at=?,version=version+1 WHERE id=?",this.now(),b.id);
   this.run("UPDATE payment_intents SET status='PAID' WHERE booking_id=?",b.id);
  }else if(input.action!=='note')throw new AppError('Lựa chọn đối soát không hợp lệ');
  this.audit(user.username,'RECONCILE','payment',pay.id,JSON.stringify({source:input.source.trim(),conclusion:input.conclusion.trim(),action:input.action,booking_code:input.booking_code??null,consent:input.consent===true}));return {ok:true};
 });}
 exportManifest(id,fields,user){if(!this.one('SELECT id FROM departures WHERE id=?',id))throw new AppError('Không tìm thấy đợt',404);
  const allowed=['code','name','birth_date','gender','notes'];if(this.rights(user.id).includes('user_admin'))allowed.push('document_no');
  const selected=[...new Set(fields??['code','name','birth_date','gender','notes'])];if(!selected.length||selected.some(x=>!allowed.includes(x)))throw new AppError('Trường xuất không được phép',403);
  const records=this.manifest(id),labels={code:'Mã đơn',name:'Họ tên',birth_date:'Ngày sinh',gender:'Giới tính',notes:'Ghi chú',document_no:'Giấy tờ'};
  this.audit(user.username,'MANIFEST_EXPORT','departure',id,JSON.stringify({fields:selected,rows:records.length}));return [selected.map(k=>labels[k]),...records.map(r=>selected.map(k=>r[k]??''))];
 }
 close(){this.store.close();}
}
