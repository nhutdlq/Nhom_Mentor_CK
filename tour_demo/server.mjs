import http from 'node:http';
import {csv,xlsx} from './exports.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { TourSystem, AppError, hash, passwordHash, passwordOK } from './core.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));mkdirSync(path.join(root,'data'),{recursive:true});
export function createServer(app=new TourSystem(path.join(root,'data','tour.sqlite'))){
 const limits=new Map();const limit=(key,max,ms)=>{const now=Date.now();let a=(limits.get(key)??[]).filter(t=>t>now-ms);if(a.length>=max)throw new AppError('Vui lòng thử lại sau',429);a.push(now);limits.set(key,a);};
 const json=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');const route=url.pathname;const token=(req.headers.authorization??'').replace(/^Bearer /,'');
   let data={};if(req.method==='POST'){let raw='';for await(const c of req){raw+=c;if(raw.length>100000)throw new AppError('Dữ liệu quá lớn',413);}try{data=raw?JSON.parse(raw):{};}catch{throw new AppError('JSON không hợp lệ');}}
   const require=(perm)=>{const u=app.require(token,perm);if(u.must_change&&route!=='/api/password')throw new AppError('Cần đổi mật khẩu ban đầu',403);return u;};
   if(route==='/api/login'&&req.method==='POST'){limit('login:'+req.socket.remoteAddress,20,900000);return json(res,app.login(data.username,data.password));}
   if(route==='/api/password'&&req.method==='POST'){const u=app.require(token);if(!passwordOK(data.old_password,u.password_hash)||typeof data.password!=='string'||data.password.length<8)throw new AppError('Mật khẩu không hợp lệ');app.tx(()=>{app.run('UPDATE users SET password_hash=?,must_change=0 WHERE id=?',passwordHash(data.password),u.id);app.run('DELETE FROM sessions WHERE user_id=?',u.id);app.audit(u.username,'PASSWORD_CHANGE','user',u.id);});return json(res,{ok:true,relogin:true});}
   if(route==='/api/catalog')return json(res,app.catalog(url.searchParams.get('q')??'',Object.fromEntries(url.searchParams)));
   if(route==='/api/options')return json(res,{levels:app.difficultyLevelDAL.list(),hold_minutes:app.param('HOLD_MINUTES'),max_tickets:app.param('MAX_TICKETS'),cancel_hours:app.param('CANCEL_HOURS')});
   if(route==='/api/logout'&&req.method==='POST')return json(res,app.logout(token));
   if(route==='/api/book'&&req.method==='POST')return json(res,app.book(data),201);
   if(route==='/api/access'&&req.method==='POST'){limit('verify:'+data.code+':'+req.socket.remoteAddress,5,900000);return json(res,app.requestAccess(data.code,data.email));}
   if(route==='/api/verify'&&req.method==='POST')return json(res,app.verify(data.token));
   if(route==='/api/booking'){const id=Number(url.searchParams.get('id'));if(!Number.isInteger(id)||id<1)throw new AppError('Mã không hợp lệ');if(token)require('order_read');else app.customer(req.headers['x-customer-token'],id);app.expire();return json(res,app.booking(id));}
   if(route==='/api/cancel'&&req.method==='POST'){if(token){const u=require('order_cancel');return json(res,app.cancel(data.id,data.reason,u.username));}app.customer(req.headers['x-customer-token'],data.id);return json(res,app.cancel(data.id,data.reason));}
   if(route==='/api/orders'){require('order_read');return json(res,app.listOrders(Object.fromEntries(url.searchParams)));}
   if(route==='/api/tours'){require('tour_write');return json(res,app.tourDAL.list());}
   if(route==='/api/tour/catalog'){require('tour_write');return json(res,app.loadTourCatalog(token));}
   if(route==='/api/tour'){require('tour_write');return json(res,app.getTour(token,Number(url.searchParams.get('id'))));}
   if(route==='/api/tour/save'&&req.method==='POST')return json(res,app.saveTour(data,require('tour_write')));
   if(route==='/api/tour/remove'&&req.method==='POST')return json(res,app.removeTour(data.id,require('tour_write')));
   if(route==='/api/departures'){require('departure_write');return json(res,app.departureCatalog());}
   if(route==='/api/departure/save'&&req.method==='POST')return json(res,app.saveDeparture(data,require('departure_write')));
   if(route==='/api/departure/toggle'&&req.method==='POST')return json(res,app.toggleDeparture(data.id,data.open,require('departure_write')));
   if(route==='/api/payments'){require('finance');return json(res,{payments:app.all('SELECT * FROM payments ORDER BY id DESC'),refunds:app.all('SELECT * FROM refunds ORDER BY id DESC')});}
   if(route==='/api/reconcile/refund'&&req.method==='POST')return json(res,app.reconcileRefund(data.payment_id,data.reason??'Hoàn giao dịch bất thường',require('finance')));
   if(route==='/api/refund/complete'&&req.method==='POST')return json(res,app.completeRefund(data.id,data.amount,data.receipt,require('finance')));
   if(route==='/api/report'){require('report');return json(res,app.report(url.searchParams.get('from')??'0000',url.searchParams.get('to')??'9999',Object.fromEntries(url.searchParams)));}
   if(route==='/api/manifest'){const u=require('manifest');const id=Number(url.searchParams.get('departure_id'));if(!app.one('SELECT id FROM departures WHERE id=?',id))throw new AppError('Không tìm thấy đợt',404);const rows=app.manifest(id);return json(res,app.rights(u.id).includes('user_admin')?rows:rows.map(({document_no,...row})=>row));}
   if(route==='/api/users'){require('user_admin');return json(res,app.loadUserCatalog(token).users);}
   if(route==='/api/user/catalog'){require('user_admin');return json(res,app.loadUserCatalog(token));}
   if(route==='/api/user/create'&&req.method==='POST'){require('user_admin');return json(res,app.createUser(token,data.username,data.name,data.password,data.roles),201);}
   if(route==='/api/user/roles'&&req.method==='POST'){const actor=require('user_admin');return json(res,{...app.saveUserRoles(token,data.id,data.roles),relogin:actor.id===data.id});}
   if(route==='/api/user/active'&&req.method==='POST'){const actor=require('user_admin');return json(res,{...app.setUserActive(token,data.id,data.active),relogin:actor.id===data.id});}
   if(route==='/api/user/save'&&req.method==='POST')return json(res,app.saveUser(data,require('user_admin')));
   if(route==='/api/parameters'){const user=require('user_admin');if(req.method==='POST')return json(res,app.saveParameters(data,user));return json(res,app.all('SELECT * FROM parameters ORDER BY code'));}
   if(route==='/api/reconcile'&&req.method==='POST')return json(res,app.reconcilePayment(data,require('finance')));
   if(route==='/api/reconciliation'){require('finance');return json(res,app.all("SELECT * FROM audit_logs WHERE action='RECONCILE' ORDER BY id DESC"));}
   if(route==='/api/export'&&req.method==='POST'){
    let rows,filename;
    if(data.kind==='manifest'){const user=require('manifest');rows=app.exportManifest(data.departure_id,data.fields,user);filename='Danh_sach_doan';}
    else if(data.kind==='report'){const user=require('report');const r=app.report(data.from??'0000',data.to??'9999',data);rows=[['Từ UTC','Đến UTC','Thu hợp lệ','Hoàn','Thu ròng','Chờ đối soát'],[data.from??'',data.to??'',r.income,r.refunds,r.net,r.unresolved]];app.audit(user.username,'REPORT_EXPORT','report','PERIOD',JSON.stringify({from:data.from,to:data.to}));filename='Bao_cao_thu_hoan';}
    else throw new AppError('Loại kết xuất không hợp lệ');
    const format=data.format==='xlsx'?'xlsx':'csv';const content=format==='xlsx'?xlsx(rows):csv(rows);
    res.writeHead(200,{'Content-Type':format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="${filename}.${format}"`,'Cache-Control':'no-store'});return res.end(content);
   }
   if(route==='/api/webhook'&&req.method==='POST')return json(res,app.webhook(data.payload,data.signature));
   // These endpoints are deliberately limited to the local learning demo.
   if(route==='/api/demo/mailbox')return json(res,app.all('SELECT * FROM email_outbox WHERE recipient=? ORDER BY id DESC',url.searchParams.get('email')??''));
   if(route==='/api/demo/pay'&&req.method==='POST'){require('finance');const b=app.booking(data.id);const payload={order_code:b.code,amount:data.amount??b.total,transaction_id:data.transaction_id??'MOCK-'+Date.now()};return json(res,app.webhook(payload,app.sign(payload)));}
   if(route==='/api/database'){require('user_admin');return json(res,app.all("SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").map(t=>({...t,rows:app.one(`SELECT count(*) n FROM ${t.name}`).n,columns:app.all(`PRAGMA table_info(${t.name})`),keys:app.all(`PRAGMA foreign_key_list(${t.name})`)})));}
   if(route==='/api/audit'){require('user_admin');return json(res,app.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100'));}
   if(route.startsWith('/api/'))throw new AppError('Không tìm thấy chức năng',404);
   const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};if(!files[route])throw new AppError('Không tìm thấy trang',404);
   const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
   res.writeHead(200,{'Content-Type':types[path.extname(files[route])],'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'"});res.end(readFileSync(path.join(root,'public',files[route])));
  }catch(e){json(res,{fieldErrors:e.fieldErrors??{},error:e instanceof AppError?e.message:e.code?.startsWith('SQLITE')?'Dữ liệu trùng hoặc vi phạm ràng buộc':'Lỗi xử lý; thao tác chưa hoàn tất'},e.status??400);}
 });
 const timer=setInterval(()=>{try{app.expire();}catch{}},60000);timer.unref();server.on('close',()=>clearInterval(timer));return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const server=createServer();server.listen(Number(process.env.PORT??8787),'127.0.0.1',()=>console.log('Mentor Tour demo: http://127.0.0.1:'+server.address().port+' | Chỉ dữ liệu mô phỏng.'));
}
