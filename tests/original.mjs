import {chromium} from 'playwright';
import fs from 'node:fs';
fs.mkdirSync('baseline',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
for(const url of ['https://verba-heart.website.yandexcloud.net/','https://stepanmiller.github.io/verba-heart-lab/v2/']){
 try {
 const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});
 console.log(url,r.status());
 await page.locator('.desktop-deck .experience').nth(14).waitFor({state:'attached',timeout:12000});
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(1500);
 for(const id of [1,3,4,8,9,10,11]){
  let scene=page.locator('.desktop-deck .experience').nth(id-1);
  await scene.evaluate(e=>e.scrollIntoView({behavior:'instant',block:'start'}));
  await page.waitForTimeout(1600);
  let box=await scene.boundingBox();
  if(Math.abs(box.y)>10)throw Error('frame misalignment '+box.y);
  console.log(id,await scene.locator('h1').first().innerText());
  await page.screenshot({path:'baseline/'+id+'.jpg',quality:92});
 }
 fs.writeFileSync('baseline/origin.txt',url+'\n'+new Date().toISOString());break;
 }catch(e){console.log(e.message)}
}
await browser.close();
if(!fs.existsSync('baseline/origin.txt'))process.exitCode=1;
