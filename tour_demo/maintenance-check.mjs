import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
import {TourSystem} from './core.mjs';
const dir=mkdtempSync(path.join(tmpdir(),'mentor-restore-'));let app;
try{const live=path.join(dir,'tour.sqlite'),backup=path.join(dir,'backup.sqlite'),restored=path.join(dir,'restored.sqlite');
 app=new TourSystem(live);const b=app.book({departure_id:1,contact_name:'Khách sao lưu',phone:'0901234567',email:'backup@example.test',tickets:1,passengers:[{name:'Hành khách',birth_date:'2002-05-20',gender:'Nữ'}]});const code=b.code;app.close();app=null;
 copyFileSync(live,backup);copyFileSync(backup,restored);app=new TourSystem(restored);assert.equal(app.one('PRAGMA integrity_check').integrity_check,'ok');assert.equal(app.all('PRAGMA foreign_key_check').length,0);assert.equal(app.booking(b.id).code,code);
 const result={date:new Date().toISOString(),status:'pass',scope:'Sao lưu khi dừng máy chủ và phục hồi tệp SQLite; giữ đơn, toàn vẹn và khóa ngoại',not_tested:'Mất điện hoặc hỏng thiết bị vật lý'};writeFileSync(new URL('../evidence/restore-results.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{app?.close();rmSync(dir,{recursive:true,force:true});}
