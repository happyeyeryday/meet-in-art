/** Record the real standalone app to a 108-second H.264 MP4, with captions. */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const evidence=path.join(root,'evidence/handin-2026-12-15');await mkdir(evidence,{recursive:true});
const target=path.join(root,'deliverables/提交版/朱昭荣+宋琪语_与画相逢_作品录屏.mp4');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--disable-dev-shm-usage','--disable-background-networking']});
const log={kind:'Continuous real browser screen capture, H.264 MP4, explanatory captions',syntheticPhotos:true,events:[],externalRequests:[],completed:false};
let encoder,timer,cdp,start,lastFrame,frames=0,encodeError='';
try {
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 await context.route('**/*',r=>{if(/^https?:/.test(r.request().url())){log.externalRequests.push(r.request().url());return r.abort();}return r.continue();});
 const p=await context.newPage();
 await p.goto(pathToFileURL(path.join(root,'deliverables/提交版/朱昭荣+宋琪语_与画相逢_作品体验.html')).href+'?splash=0&art=desperate',{timeout:120000});
 await p.locator('[data-demo="desperate"]').waitFor({timeout:120000});await p.evaluate(()=>document.fonts.ready);
 async function caption(text){log.events.push({seconds:start?(performance.now()-start)/1000:0,text});console.log(text);await p.evaluate(t=>{let e=document.querySelector('#record-caption');if(!e){e=document.createElement('div');e.id='record-caption';e.style.cssText='position:fixed;bottom:14px;left:50%;transform:translateX(-50%);width:1120px;padding:13px 22px;background:#26332aee;color:#fffdf3;font:18px/1.65 PaintingCJK,"Microsoft YaHei",sans-serif;text-align:center;z-index:20000;pointer-events:none;border-radius:4px';document.body.append(e);}e.textContent=t;},text);}
 await caption('与画相逢：沿地图认识人物画，用自己的身体重新观察，再把尝试收进艺术护照。');
 encoder=spawn(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-r','25','-i','pipe:0','-an','-c:v','libx264','-preset','ultrafast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:['pipe','ignore','pipe']});
 encoder.stderr.on('data',b=>{encodeError+=b.toString();});encoder.stdin.on('error',()=>{});
 const finished=new Promise((resolve,reject)=>{encoder.on('error',reject);encoder.on('close',code=>code===0?resolve():reject(new Error(encodeError||'Video encoding failed')));});
 lastFrame=await p.screenshot({type:'jpeg',quality:85});
 cdp=await context.newCDPSession(p);cdp.on('Page.screencastFrame',event=>{lastFrame=Buffer.from(event.data,'base64');cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});});
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:85,maxWidth:1440,maxHeight:900,everyNthFrame:1});
 start=performance.now();
 const flush=()=>{const target=Math.floor((performance.now()-start)/1000*25);while(frames<target){encoder.stdin.write(lastFrame);frames++;}};
 timer=setInterval(flush,40);
 const until=async seconds=>{const wait=seconds*1000-(performance.now()-start);if(wait>0)await p.waitForTimeout(wait);};
 const scroll=async selector=>{await p.locator(selector).evaluate(e=>e.scrollIntoView({block:'start',behavior:'smooth'}));await p.waitForTimeout(600);};
 await until(8);await p.locator('[data-era="e4"]').click();await caption('探索世界：切换六个时期，地图地点与作品随之变化；也能按名称和难度查找。');
 await until(17);await scroll('#artGrid');await until(23);
 await p.locator('[data-demo="desperate"]').click();await p.evaluate(()=>window.scrollTo(0,0));
 await caption('选择《绝望的人》，观察双臂、紧凑取景与衣袖。接下来使用两张标明 AI 合成的示例照片。');await until(31);
 await p.locator('#load-pair').click();await p.waitForFunction(()=>document.querySelector('#export-json')?.disabled===false,{},{timeout:90000});
 await p.evaluate(()=>window.scrollTo({top:0,behavior:'smooth'}));await caption('两张照片都经过本地模型实际识别。辅助线让原画与仿拍的姿态、位置和大小可以对照。');await until(45);
 await scroll('.feedback');await caption('反馈指出肩肘腕、人物远近与配色的差异，帮助下一次调整；这些数值不是艺术成绩。');await until(58);
 await scroll('#reflection');await p.locator('#reflection-text').fill('双臂展开后，我更注意到画中手臂围住头部的折线。保留日常的白衬衫。这是 AI 合成示例的功能演示。');
 await p.locator('#save').click();await p.locator('#toast').filter({hasText:'已保存'}).waitFor();
 const download=p.waitForEvent('download');await p.locator('#export-json').click();await (await download).saveAs(path.join(evidence,'recorded-session.json'));
 await caption('写下自己的发现，保存两次尝试；也可以导出对比图片与记录。');await until(70);
 await p.locator('nav [data-nav="passport"]').click();await p.evaluate(()=>window.scrollTo(0,0));await caption('我的护照：完成的仿拍成为作品印章，保存在个人作品集中。');await until(82);
 await p.locator('#openBookBtn').click();
 async function drag(selector,side,x,y){const item=p.locator(selector).first();await item.scrollIntoViewIfNeeded();const a=await item.boundingBox(),b=await p.locator('.book-page').nth(side).boundingBox();await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width*x,b.y+b.height*y,{steps:18});await p.mouse.up();await p.waitForTimeout(800);}
 await caption('打开护照内页，把仿拍、原画和印章拖进书页，排成属于自己的艺术图鉴。');
 await drag('.rail-item[data-kind="photo"]',0,.4,.4);
 await drag('.rail-item[data-kind="original"][data-ref="desperate"]',1,.4,.35);
 await drag('.rail-item[data-kind="stamp"]',1,.45,.72);
 await drag('.rail-item[data-kind="sticker"]',0,.7,.72);
 await until(99);await caption('网页可直接打开，核心体验无需 API。记录留在当前浏览器；从观看画中人，到重新理解画中人。');
 await until(108);flush();clearInterval(timer);timer=null;await cdp.send('Page.stopScreencast');encoder.stdin.end();await finished;
 log.completed=true;log.durationSeconds=frames/25;log.frames=frames;log.output=path.relative(root,target);console.log('MP4 saved:',log.durationSeconds,'seconds');
}finally{if(timer)clearInterval(timer);if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end();await writeFile(path.join(evidence,'recording.json'),JSON.stringify(log,null,2)+'\n');await browser.close();}
