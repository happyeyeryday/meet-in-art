import {chromium} from '@playwright/test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const out=process.env.EVIDENCE_DIR || path.join(root,'evidence/handin-2026-12-15');await mkdir(out,{recursive:true});
const file=path.join(root,'deliverables/提交版/朱昭荣+宋琪语_与画相逢_作品体验.html');
const result={mode:'Direct file:// open with external network blocked',passed:false,checks:[],cases:[],externalRequests:[],errors:[],warnings:[]};
const check=(name,value)=>{assert.ok(value,name);result.checks.push(name);};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--disable-dev-shm-usage','--disable-background-networking','--proxy-server=http://127.0.0.1:9']});
try {
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 await context.route('**/*',r=>{if(/^https?:/.test(r.request().url())){result.externalRequests.push(r.request().url());return r.abort();}return r.continue();});
 const p=await context.newPage();p.on('pageerror',e=>result.errors.push(e.message));p.on('console',m=>{if(m.type()==='warning'||m.type()==='error')result.warnings.push(m.text().slice(0,1000));});
 await p.goto(pathToFileURL(file).href,{waitUntil:'load',timeout:120000});
 await p.locator('[data-demo="desperate"]').waitFor({timeout:120000});await p.evaluate(()=>document.fonts.ready);
 check('six eras and three complete demos',await p.locator('[data-era]').count()===6&&await p.locator('[data-demo]').count()===3);
 check('all examples visible on first open',await p.locator('.splash').count()===0 &&
   await p.locator('[data-demo]').evaluateAll(cards=>cards.every(c=>c.getBoundingClientRect().bottom<=innerHeight)));
 await p.waitForFunction(()=>[...document.querySelectorAll('[data-demo] img')].every(img=>img.naturalWidth>0));
 await p.screenshot({path:path.join(out,'standalone-home.png'),animations:'disabled'});
 await p.locator('nav [data-nav="studio"]').click();
 check('default studio has complete demo',await p.locator('#load-pair').isVisible());
 await p.locator('nav [data-nav="explore"]').click();
 if(process.argv.includes('--gallery')){
   const tested=new Set();
   const photo=path.join(root,'app/public/demo/fifer-after.png');
   for (const era of await p.locator('[data-era]').evaluateAll(els=>els.map(el=>el.dataset.era))) {
     await p.locator(`[data-era="${era}"]`).click();
     const ids=await p.locator('#artGrid [data-art]').evaluateAll(els=>els.map(el=>el.dataset.art));
     for (const id of ids) {
       await p.locator(`[data-art="${id}"]`).evaluate(el=>el.click());
       await p.locator('[data-upload="0"]').setInputFiles(photo);
       await p.locator('.feedback .metrics').waitFor({timeout:90000});
       const portrait=await p.locator('.portrait-metrics').count()>0;
       const values=await p.locator('.feedback .metrics strong').allTextContents();
       check(id+': '+(portrait?'portrait':'body')+' comparison with test photo',
         values.every(v=>v && !/—|NaN|Infinity/.test(v)) && (portrait || values[0].includes('肩宽')));
       tested.add(id);
       await p.locator('nav [data-nav="explore"]').click();
     }
   }
   check('all 40 map works compared',tested.size===40);
 }
 for(const id of ['desperate','yawning','fifer']) {
   await p.locator('nav [data-nav="explore"]').click();await p.locator(`[data-demo="${id}"]`).click();
   await p.locator('#load-pair').click();
   await p.waitForFunction(()=>document.querySelector('#export-json')?.disabled===false,{},{timeout:120000});
   const pending=p.waitForEvent('download');await p.locator('#export-json').click();const target=path.join(out,`standalone-${id}.json`);await (await pending).saveAs(target);
   const data=JSON.parse(await readFile(target,'utf8'));
   result.cases.push({id,statuses:data.attempts.map(a=>a.analysis.status),poseErrors:data.attempts.map(a=>a.analysis.poseError),points:data.attempts.map(a=>Object.keys(a.analysis.points).length)});
   check(id+': two real model results with 33 landmarks',data.attempts.every(a=>a.analysis.status==='ok'&&Object.keys(a.analysis.points).length===33&&a.analysis.poseError!==null));
   check(id+': AI demonstration labels retained',data.attempts.every(a=>a.provenance==='ai-generated'));
   await p.locator('#reflection-text').fill('单文件作品体验：这是 AI 合成示例的功能演示。');await p.locator('#save').click();await p.locator('#toast').filter({hasText:'已保存'}).waitFor();
   if(id==='desperate'){
     const imageDownload=p.waitForEvent('download');await p.locator('#export-png').click();await (await imageDownload).saveAs(path.join(out,'standalone-comparison.png'));check('PNG comparison exported',true);
     await p.evaluate(()=>window.scrollTo(0,0));await p.locator('#toast.visible').waitFor({state:'hidden'});await p.screenshot({path:path.join(out,'standalone-studio.png'),fullPage:true});
   }
 }
 await p.locator('nav [data-nav="passport"]').click();check('three saved sessions appear in passport',await p.locator('.gallery-card').count()===3);
 await p.locator('#openBookBtn').click();
 async function drag(selector,side,x,y){const item=p.locator(selector).first();await item.scrollIntoViewIfNeeded();const a=await item.boundingBox(),b=await p.locator('.book-page').nth(side).boundingBox();await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width*x,b.y+b.height*y,{steps:12});await p.mouse.up();}
 await drag('.rail-item[data-kind="photo"]',0,.35,.4);await drag('.rail-item[data-kind="original"][data-ref="desperate"]',1,.35,.35);await drag('.rail-item[data-kind="sticker"]',1,.7,.7);
 check('photo, original and sticker can be placed in book',await p.locator('.book-page .bk-item').count()===3);
 await p.screenshot({path:path.join(out,'standalone-passport.png')});await p.locator('[data-act="close"]').click();
 await p.reload();await p.locator('nav [data-nav="passport"]').waitFor({timeout:120000});await p.locator('nav [data-nav="passport"]').click();
 check('saved records survive file reload',await p.locator('.gallery-card').count()===3);await p.locator('#openBookBtn').click();check('book layout survives file reload',await p.locator('.book-page .bk-item').count()===3);
 check('zero external requests',result.externalRequests.length===0);check('zero uncaught errors',result.errors.length===0);result.passed=true;
 console.log(JSON.stringify({passed:true,checks:result.checks.length,cases:result.cases}));
} finally {await writeFile(path.join(out,'standalone-check.json'),JSON.stringify(result,null,2)+'\n');await browser.close();}
