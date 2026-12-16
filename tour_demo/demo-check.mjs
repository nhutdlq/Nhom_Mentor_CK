import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {TourSystem} from './core.mjs';
import {createServer} from './server.mjs';
const app=new TourSystem(':memory:'),server=createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
async function request(path,data,token,customer,expect){const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(customer?{'X-Customer-Token':customer}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});if(expect){assert.equal(r.status,expect);return;}assert.ok(r.ok,path+' '+r.status);return r.headers.get('content-type').includes('json')?r.json():r.arrayBuffer();}
const stages=[];
function record(stage,b){const s=app.seats(1),r=app.report();stages.push({stage,status:b?.status??'CHUA_DAT',refund_status:b?.refunds?.[0]?.status??'',...s,income:r.income,refund:r.refunds,net:r.net});}
try{
 const admin=(await request('/api/login',{username:'admin',password:'Mentor@2026'})).token;
 const finance=(await request('/api/login',{username:'ketoan',password:'Mentor@2026'})).token;
 const operator=(await request('/api/login',{username:'dieuhanh',password:'Mentor@2026'})).token;
 record('Ban đầu');
 const payload={departure_id:1,contact_name:'Khách minh họa',email:'demo@example.test',phone:'0901234567',tickets:2,passengers:[{name:'Khách A',birth_date:'2002-05-20',gender:'Nữ',document_no:'DEMO-001'},{name:'Khách B',birth_date:'2002-05-20',gender:'Nam'}]};
 const b=await request('/api/book',payload);assert.equal(b.total,7600000);record('Đặt tour',b);
 await request('/api/booking?id='+b.id,undefined,undefined,undefined,403);
 await request('/api/access',{code:b.code,email:payload.email});const mails=await request('/api/demo/mailbox?email='+payload.email);const link=mails.find(m=>m.body.includes('#verify/')).body.split('#verify/')[1];const c=(await request('/api/verify',{token:link})).access;
 const detail=()=>request('/api/booking?id='+b.id,undefined,undefined,c);
 assert.equal((await detail()).status,'CHO_THANH_TOAN');
 await request('/api/demo/pay',{id:b.id,transaction_id:'DEMO-001'},finance);const paid=await detail();assert.equal(paid.status,'DA_THANH_TOAN');record('Thanh toán',paid);
 const list=await request('/api/manifest?departure_id=1',undefined,operator);assert.equal(list.length,2);assert.ok(!('document_no' in list[0]));
 const listAdmin=await request('/api/manifest?departure_id=1',undefined,admin);assert.equal(listAdmin[0].document_no,'DEMO-001');
 await request('/api/export',{kind:'manifest',format:'xlsx',departure_id:1,fields:['document_no']},operator,undefined,403);
 await request('/api/cancel',{id:b.id,reason:'Hủy mẫu'},undefined,c);const cancelled=await detail();assert.equal(cancelled.status,'DA_HUY');assert.equal(cancelled.refunds[0].status,'CHO_HOAN');record('Hủy',cancelled);
 await request('/api/refund/complete',{id:cancelled.refunds[0].id,amount:b.total,receipt:'REF-DEMO-001'},finance);const refunded=await detail();assert.equal(refunded.refunds[0].status,'DA_HOAN');record('Hoàn tiền',refunded);
 assert.deepEqual(stages.map(r=>[r.sold,r.held,r.available,r.net]),[[0,0,20,0],[0,2,18,0],[2,0,18,7600000],[0,0,20,7600000],[0,0,20,0]]);
 const xlsx=await request('/api/export',{kind:'report',format:'xlsx'},finance);assert.equal(Buffer.from(xlsx).subarray(0,2).toString(),'PK');
 await request('/api/report',undefined,operator,undefined,403);await request('/api/tours',undefined,finance,undefined,403);
 const result={date:new Date().toISOString(),status:'pass',scope:'HTTP/SQLite, không phải ảnh trình duyệt; dữ liệu trong bộ nhớ',stages,checks:['Xác minh khách','Giới hạn quyền giấy tờ','Phân quyền kế toán/điều hành','Xuất XLSX','Dòng tiền và chỗ']};
 writeFileSync(new URL('../evidence/demo-results.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{await new Promise(r=>server.close(r));app.close();}
