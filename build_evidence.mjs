import {TourSystem} from './tour_demo/core.mjs';
import {writeFileSync, mkdirSync} from 'node:fs';
mkdirSync('evidence',{recursive:true});
const app=new TourSystem('evidence/mentor_lab03.sqlite',{clock:()=>new Date('2026-10-13T03:00:00.000Z')});
const input=(n,email)=>({departure_id:1,contact_name:'Khách mẫu',phone:'0901234567',email,tickets:n,passengers:Array.from({length:n},(_,i)=>({name:'Hành khách mẫu '+(i+1),birth_date:'2002-05-20',gender:'Nữ'}))});
const pay=(b,amount,tx)=>{const p={order_code:b.code,amount,transaction_id:tx};return app.webhook(p,app.sign(p));};
const a=app.book(input(2,'mau1@example.test'));pay(a,a.total,'LAB03_TX001');
const b=app.book(input(1,'mau2@example.test'));pay(b,b.total,'LAB03_TX002');app.cancel(b.id,'Hủy mẫu đủ điều kiện');
const c=app.book(input(1,'mau3@example.test'));pay(c,1000000,'LAB03_TX003');
const tables=app.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map(({name})=>({name,columns:app.all(`PRAGMA table_info('${name}')`),foreign_keys:app.all(`PRAGMA foreign_key_list('${name}')`),count:app.one(`SELECT count(*) n FROM ${name}`).n}));
const queries=[
 ['Bảng tham số','SELECT code,value FROM parameters ORDER BY code'],
 ['Tour và lịch khởi hành','SELECT t.id,t.name,d.id departure_id,d.capacity,d.price FROM tours t JOIN departures d ON d.tour_id=t.id ORDER BY t.id'],
 ['Đơn đặt và giá chốt','SELECT id,code,tickets,unit_price,total,status,cancel_hours FROM bookings ORDER BY id'],
 ['Giao dịch thanh toán','SELECT provider_tx,booking_id,amount,status FROM payments ORDER BY id'],
 ['Hồ sơ hoàn','SELECT payment_id,booking_id,amount,status FROM refunds ORDER BY id'],
 ['Khóa ngoại và toàn vẹn','PRAGMA foreign_key_check'],
 ['Kiểm tra CSDL','PRAGMA integrity_check']
].map(([title,sql])=>({title,sql,rows:app.all(sql)}));
writeFileSync('evidence/metadata.json',JSON.stringify({sqlite:app.one('SELECT sqlite_version() version').version,foreign_keys:app.one('PRAGMA foreign_keys').foreign_keys,tables,queries},null,2));
console.log(JSON.stringify({tables:tables.length,foreign_keys:tables.reduce((s,t)=>s+t.foreign_keys.length,0),rows:tables.reduce((s,t)=>s+t.count,0),integrity:queries.at(-1).rows}));app.close();
