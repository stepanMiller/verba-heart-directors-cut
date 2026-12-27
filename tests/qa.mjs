import {chromium,webkit} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
const server=spawn('python3',['-m','http.server','8448','--bind','127.0.0.1'],{stdio:'ignore'})
const url='http://127.0.0.1:8448/'
const engine=process.argv[2]||'chrome'
const browser=await (engine==='webkit'?webkit:chromium).launch(engine==='webkit'?{}:{channel:'chrome'})
fs.mkdirSync('runs',{recursive:true})
const errors=[]
try{
 for(const [w,h,m] of [[1440,900,false],[390,844,true],[844,390,true],[820,1180,true],[1180,820,true],[320,568,true],[1280,720,false],[1024,768,false],[1366,768,false]]){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:m,isMobile:m,reducedMotion:'reduce',deviceScaleFactor:1})
 p.on('pageerror',e=>errors.push([w,'js',e.message]))
 p.on('response',r=>{if(r.status()>=400)errors.push([w,r.status(),r.url()])})
 await p.goto(url);await p.evaluate(()=>document.fonts.ready)
 const ss=p.locator('main section')
 assert.equal(await ss.count(),7)
 const goto=async i=>{await ss.nth(i).evaluate(s=>s.scrollIntoView({behavior:'instant'}));await p.waitForTimeout(85)}
 const snap=async (i,name='')=>{
   const path='runs/'+w+'-'+i+name+'.jpg'
   if(m)await ss.nth(i).screenshot({path,quality:89,timeout:5000})
   else await p.screenshot({path,quality:92})
 }
 let heights=[]
 for(let i=0;i<7;i++){
   await goto(i)
   if(i===3)await p.locator('[data-stage="2"]').click()
   if(i===5)await p.locator('[data-brain="2"]').click()
   await p.waitForTimeout(90)
   const s=ss.nth(i)
   const box=await s.boundingBox();heights.push(Math.round(box.height))
   if(!m&&box.height>h+2)errors.push([w,'height',i,box.height])
   if([1440,390,844,820,1280,320].includes(w))await snap(i)
   if([1440,390,844].includes(w)){
    const choices=await s.locator('[data-phase],.zoom,[data-risk],[data-stage],[data-brain],[data-test]').all()
    for(const [k,c] of choices.entries()){
      await c.click({timeout:3000})
      await p.waitForTimeout(60)
      const img=s.locator('img')
      if(await img.count()){
        await img.evaluate(im=>im.decode())
        if(!await img.evaluate(im=>im.naturalWidth>0&&im.clientWidth>0&&getComputedStyle(im).visibility==='visible'&&Number(getComputedStyle(im).opacity)>.9))errors.push([w,i,k,'image'])
      }
      if(w!==844)await snap(i,'s'+k)
    }
    if(i===4){
      await p.locator('#startWave').click();await p.waitForTimeout(330);await p.locator('#startWave').click()
      await p.locator('#wave input').press('ArrowRight')
      if(!await p.locator('canvas').evaluate(c=>c.width>100))errors.push([w,'wave'])
    }
   }
   const width=await p.evaluate(()=>document.documentElement.scrollWidth)
   if(width>w+1)errors.push([w,i,'overflow',width])
 }
 console.log(w,heights.join(' '),'issues',JSON.stringify(errors))
 await p.locator('#end').click();await p.locator('#exit').click()
 await p.locator('#index').click();await p.locator('dialog [data-go="0"]').click()
 await p.waitForTimeout(200)
 if(!m){
  await p.keyboard.press('ArrowRight');await p.waitForTimeout(180)
  if((await p.locator('#current').textContent())!=='02')errors.push([w,'keyboard'])
 }
 if(m&&engine==='chrome'&&w===390){
 const cd=await p.context().newCDPSession(p)
 for(const el of ['#start .visual','#risk input','#wave canvas','#wave input','#stroke .visual']){
   const target=p.locator(el)
   await target.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.waitForTimeout(130)
   const b=await target.boundingBox(), y=b.y+b.height*.5,x=b.x+b.width*.5,from=await p.evaluate(()=>scrollY)
   for(let step=0;step<12;step++){
    await cd.send('Input.dispatchTouchEvent',{type:step===0?'touchStart':'touchMove',touchPoints:[{x,y:y-step*18}]});await p.waitForTimeout(17)
   }
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(320)
   let delta=await p.evaluate(()=>scrollY)-from;console.log('touch',el,delta);if(delta<65)errors.push([el,'stuck',delta])
 }
 }
 await p.close()
 }
}finally{await browser.close();server.kill()}
if(errors.length){console.log(JSON.stringify(errors));process.exitCode=1}
