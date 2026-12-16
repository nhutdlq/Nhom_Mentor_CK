// Optional real-browser checks. Install the dev dependency and Chromium first.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';import {TourSystem} from './core.mjs';import {createServer} from './server.mjs';
const app=new TourSystem(':memory:'),server=createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[],checks=[];let acceptDialogs=true;
page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>acceptDialogs?d.accept():d.dismiss());
const out=new URL('../screenshots_current/',import.meta.url);mkdirSync(out,{recursive:true});
async function screen(code){await page.waitForFunction(c=>document.querySelector('#main').dataset.screen===c,code);await page.screenshot({path:fileURLToPath(new URL(code+'.png',out)),fullPage:true});checks.push(code);}
async function go(hash){await page.goto(base+'/#'+hash);}
try{
 await go('home');await screen('MH01');await page.locator('[data-action=detail]').first().click();await page.locator('[data-action=booking]').first().click();await screen('MH02');
 await page.locator('[name=contact_name]').fill('Khách giao diện');await page.locator('[name=phone]').fill('0901234567');await page.locator('[name=email]').fill('browser@example.test');await page.locator('[name=pname0]').fill('Hành khách mẫu');await page.locator('#booking button:not([type=button])').click();await screen('MH03');
 await page.locator('#access button').click();await screen('MH04');await page.locator('[data-action=verify]').first().click();await screen('MH05');
 await go('login');await screen('MH06');await page.locator('#login button').click();await page.locator('[data-action=admin][data-id=tours]').waitFor();
 await page.locator('[data-action=admin][data-id=tours]').click();await page.locator('[data-action=tour-edit][data-id="0"]').click();await page.locator('[name=name]').fill('Tour kiểm thử giao diện');await page.locator('[name=description]').fill('Mô tả mẫu');await page.locator('[name=itinerary]').fill('Lịch trình mẫu');await page.locator('[name=difficulty_id]').selectOption('2');await screen('MH07');
 acceptDialogs=false;await page.locator('[data-action=admin][data-id=orders]').click();assert.equal(await page.locator('#main').getAttribute('data-screen'),'MH07');assert.equal(await page.locator('[name=name]').inputValue(),'Tour kiểm thử giao diện');acceptDialogs=true;
 await page.locator('#tour button:not([type=button])').click();await page.locator('text=Tour kiểm thử giao diện').waitFor();assert.equal(app.one('SELECT difficulty_id FROM tours WHERE name=?','Tour kiểm thử giao diện').difficulty_id,2);
 await page.locator('[data-action=admin][data-id=departures]').click();await page.locator('[data-action=departure-edit]').first().click();await screen('MH08');
 await go('admin/orders');await screen('MH09');await go('admin/finance');await screen('MH10');await go('admin/report');await screen('MH11');
 const download=page.waitForEvent('download');await page.locator('[data-action=report-export][data-id=xlsx]').click();assert.ok((await download).suggestedFilename().endsWith('.xlsx'));
 await go('admin/manifest');await screen('MH12');await go('admin/users');await page.locator('[data-action=user-new]').click();await screen('MH13');await page.locator('[name=username]').fill('browser_multi');await page.locator('[name=name]').fill('Tài khoản mẫu');await page.locator('[name=password]').fill('Mentor@2026');await page.locator('[name=roles][value=dieuhanh]').check();await page.locator('[name=roles][value=ketoan]').check();await page.locator('#user button:not([type=button])').click();await page.locator('text=browser_multi').waitFor();assert.equal(app.all('SELECT * FROM user_roles WHERE user_id=(SELECT id FROM users WHERE username=?)','browser_multi').length,2);
 await go('admin/database');await screen('MH14');
 await page.setViewportSize({width:390,height:844});
 for(const hash of ['home','admin/tours','admin/departures','admin/orders','admin/finance','admin/report','admin/manifest','admin/users','admin/database']){await go(hash);await page.waitForFunction(()=>document.querySelector('#main').dataset.state==='XEM');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),hash+' tràn ngang');}
 await page.screenshot({path:fileURLToPath(new URL('mobile.png',out)),fullPage:true});assert.deepEqual(errors,[]);
 const result={date:new Date().toISOString(),status:'pass',screens:checks,desktop:'1366x900',mobile:'390x844',page_errors:errors};writeFileSync(new URL('../evidence/browser-results.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();await new Promise(r=>server.close(r));app.close();}
