// Exercises the real screen render functions against a real HTTP/SQLite server.
// This is an HTML contract check, not a browser or pixel-layout test.
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {TourSystem} from './core.mjs';
import {createServer} from './server.mjs';
const app=new TourSystem(':memory:');const server=createServer(app);
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const noop=()=>{};
function element(){return {innerHTML:'',textContent:'',dataset:{},style:{},classList:{contains:()=>false},setAttribute:noop,removeAttribute:noop,append:noop,remove:noop,addEventListener:noop,querySelectorAll:()=>[],querySelector:()=>null};}
const main=element(),toast=element();main.prepend=n=>{main.innerHTML=n.innerHTML+main.innerHTML;};main.querySelector=()=>element();main.insertAdjacentHTML=(_,html)=>main.innerHTML+=html;
const storage=new Map();const sessionStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
const sandbox={console,fetch:(url,opts)=>fetch(new URL(url,base),opts),URL,URLSearchParams,Blob,FormData,Element:class{},setTimeout,clearTimeout,sessionStorage,location:{hash:''},confirm:()=>true,window:{addEventListener:noop},document:{querySelector:s=>s==='#main'?main:toast,querySelectorAll:()=>[],addEventListener:noop,createElement:element}};
vm.createContext(sandbox);const text=readFileSync(new URL('./public/app.js',import.meta.url),'utf8').replace(/route\(\);\s*$/,'');
vm.runInContext(text+`;globalThis.screens={home,detail,booking,payment,lookup,mailbox,order,login,tourEdit,departureEdit,admin,userEdit,setAuth:x=>{auth=x;},setCustomer:x=>{customer=x;}};`,sandbox);
const s=sandbox.screens,results=[];const out=new URL('../previews/',import.meta.url);mkdirSync(out,{recursive:true});
async function check(code,fn,need=[]){await fn();assert.equal(main.dataset.screen,code);for(const token of need)assert.ok(main.innerHTML.includes(token),code+': '+token);assert.ok(!main.innerHTML.includes('undefined'),code+' undefined');results.push({screen:code,status:'pass',checks:need});writeFileSync(new URL(code+'.html',out),`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${code}</title><link rel="stylesheet" href="../tour_demo/public/style.css"><body><header>Bản xem bố trí ${code} từ hàm dựng giao diện · nút không hoạt động trong bản xem tĩnh</header><main>${main.innerHTML}</main></body></html>`);}
try{
 await check('MH01',()=>s.home(),['difficulty_id','min_price','date_from','Trang 1/1']);
 await check('MH02',()=>s.booking(1),['passengers','contact_name','tickets','doc0']);
 const b=app.book({departure_id:1,contact_name:'Khách mẫu',phone:'0901234567',email:'ui@example.test',tickets:1,passengers:[{name:'Hành khách mẫu',birth_date:'2002-05-20',gender:'Nữ'}]});sessionStorage.setItem('last_booking',JSON.stringify(b));
 await check('MH03',()=>s.payment(b),[b.code,'access']);
 await check('MH04',()=>s.lookup(),['access','email']);
 app.requestAccess(b.code,b.email);const token=app.all('SELECT body FROM email_outbox').at(-1).body.split('#verify/')[1];const access=app.verify(token);s.setCustomer(access);
 await check('MH05',()=>s.order(b.id),[b.code,'cancel']);
 await check('MH06',()=>s.login(),['login','password']);
 s.setAuth(app.login('admin','Mentor@2026'));
 await check('MH07',()=>s.tourEdit(1),['difficulty_id','description','itinerary']);
 await check('MH08',()=>s.departureEdit(1),['tour_id','capacity','starts_at']);
 await check('MH09',()=>s.admin('orders'),[b.code,'order']);
 await check('MH10',()=>s.admin('finance'),['Hồ sơ hoàn tiền','Lịch sử đối soát']);
 await check('MH11',()=>s.admin('report'),['report','report-export','xlsx']);
 await check('MH12',()=>s.admin('manifest'),['export_field','manifest-export','document_no']);
 await check('MH13',()=>s.userEdit(3),['type="checkbox"','roles','Lưu nhóm quyền']);
 await check('MH14',()=>s.admin('database'),['parameters','audit']);
 // Additional state regressions; keep original 14 preview files intact.
 const stateChecks=[];
 const adm=app.require(app.login('admin','Mentor@2026').token);
 for(let i=0;i<7;i++)app.saveTour({name:'Phân trang tour '+i,description:'Dữ liệu mẫu',itinerary:'Lịch trình',days:2,origin:'TPHCM',reference_price:1000000,difficulty_id:1},adm);
 await s.home();assert.ok(main.innerHTML.includes('Trang 1/2'));assert.ok(main.innerHTML.includes('catalog-page'));
 vm.runInContext('catalogPage=2',sandbox);await s.home();assert.ok(main.innerHTML.includes('Trang 2/2'));stateChecks.push('MH01 phân trang và chuyển trang');
 // Recreate the script context to verify persisted report filters actually rehydrate.
 sessionStorage.setItem('auth',JSON.stringify(app.login('admin','Mentor@2026')));
 sessionStorage.setItem('report_period',JSON.stringify({from:'2026-10-08T17:00:00.000Z',to:'2026-10-10T17:00:00.000Z',tour_id:'1'}));
 const sandbox2={...sandbox};vm.createContext(sandbox2);
 vm.runInContext(text+';globalThis.reloaded={admin};',sandbox2);
 await sandbox2.reloaded.admin('report');
 assert.match(main.innerHTML,/name="from"[^>]*value="2026-10-09"/);assert.match(main.innerHTML,/name="to"[^>]*value="2026-10-10"/);assert.match(main.innerHTML,/name="tour_id"[^>]*value="1"/);
 stateChecks.push('MH11 khôi phục kỳ và tour sau tải lại');
 sessionStorage.removeItem('report_period');sessionStorage.removeItem('auth');
 // Drive timer deterministically without a browser.
 let nextTick;const oldTimeout=sandbox.setTimeout,oldClear=sandbox.clearTimeout;
 sandbox.setTimeout=(fn,ms)=>{if(ms===3000)nextTick=fn;return 1;};sandbox.clearTimeout=()=>{};
 sandbox.location.hash='#order/'+b.id;
 await s.order(b.id);assert.equal(typeof nextTick,'function');
 const payload={order_code:b.code,amount:b.total,transaction_id:'RENDER-POLL'};
 app.webhook(payload,app.sign(payload));await nextTick();assert.ok(main.innerHTML.includes('DA_THANH_TOAN'));
 sandbox.location.hash='#home';nextTick=null;await s.order(b.id);assert.equal(nextTick,null);
 sandbox.setTimeout=oldTimeout;sandbox.clearTimeout=oldClear;
 stateChecks.push('MH05 kiểm định kỳ và ngừng khi rời chi tiết');
 s.setAuth(app.login('ketoan','Mentor@2026'));await assert.rejects(()=>s.admin('users'));
 const result={date:new Date().toISOString(),kind:'HTML contract checks with real HTTP backend; no browser execution',screens:results,total:results.length,passed:results.length,state_checks:stateChecks};
 writeFileSync(new URL('../evidence/render-results.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await new Promise(r=>server.close(r));app.close();}
