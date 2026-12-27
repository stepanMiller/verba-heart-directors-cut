import {createRequire} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import path from 'node:path'
const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const engine=process.argv[2]||'chrome'
assert.ok(['chrome','webkit'].includes(engine))
const browser=await (engine==='webkit'?webkit:chromium).launch(engine==='webkit'?{}:
  process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const out=process.env.QA_OUT||'runs'
fs.mkdirSync(out,{recursive:true})
const server=spawn('python3',['-u','-m','http.server','0','--bind','127.0.0.1'],{stdio:['ignore','pipe','ignore']})
const url='http://127.0.0.1:'+String((await once(server.stdout,'data'))[0]).match(/port (\d+)/)[1]+'/'
const ids=['start','coronary','risk','estimate','plaque','wave','stroke','labs','structure','tests']
const buttons={coronary:['[data-phase],.zoom',3],risk:['[data-risk]',4],plaque:['[data-stage]',4],stroke:['[data-brain]',3],
  labs:['[data-lab]',6],structure:['[data-vessel]',4],tests:['[data-test]',7]}
const views=[[1440,900,false],[390,844,true],[844,390,true],[820,1180,true],[1180,820,true],[320,568,true],[1280,720,false],[1024,768,false],[1366,768,false]]
const errors=[]
console.log(engine,browser.version(),views.length,'viewports')
async function testView([w,h,m]){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:m,isMobile:m,reducedMotion:'reduce',deviceScaleFactor:1})
 const loc=sel=>p.locator(sel)
 const issue=(...data)=>{errors.push([w,...data]);console.error('Issue',w,...data)}
 const full=[1440,390,844].includes(w)
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>issue('js',e.message))
 p.on('response',r=>{if(r.status()>=400)issue(r.status(),r.url())})
 p.on('requestfailed',r=>{if(!/cancel|abort/i.test(r.failure()?.errorText||''))issue('request',r.url(),r.failure()?.errorText)})
 try{
  await p.goto(url)
  await p.evaluate(()=>document.fonts.ready)
  assert.deepEqual(await loc('main section').evaluateAll(ss=>ss.map(s=>s.id)),ids)
  assert.equal(await loc('html').evaluate(el=>el.classList.contains('story')),m)
  assert.equal(await loc('.dots button').count(),ids.length)
  assert.equal(await p.evaluate(()=>document.querySelectorAll('[id]').length-new Set([...document.querySelectorAll('[id]')].map(el=>el.id)).size),0,'Duplicate IDs')
  // SVG-only affordances; no emoji or Unicode arrow glyphs in the lecture UI.
  assert.ok(await p.evaluate(()=>!/[\u2190-\u21ff\u27f0-\u27ff\u{1f300}-\u{1faff}\u27a1\ufe0f]/u.test(document.body.innerText)))
  assert.equal(await loc('#estimate .dropdown .select-chevron').count(),3)
  assert.equal(await loc('#risk .risk-icon').count(),8)
  assert.equal(await loc('#risk [aria-pressed=true] .checkmark').count(),1)
  assert.equal(await loc('#region').evaluate(el=>getComputedStyle(el).appearance),'none')
  if(m)assert.equal(await loc('html').evaluate(el=>getComputedStyle(el).scrollSnapType),'none','Mobile scroll snap')
  const capability=()=>p.evaluate(()=>({touch:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches,story:document.documentElement.classList.contains('story')}))
  const inputMode=await capability()
  if(m){
    console.log(w,'touch environment',inputMode)
    assert.ok(inputMode.story&&(inputMode.touch>0||inputMode.coarse),'No touch capability')
    await loc('#index').tap()
    await loc('dialog[open] #exit').tap()
    await loc('dialog').waitFor({state:'hidden'})
  }
  // Cover film uses the same modal and leaves the lecture position intact.
  if([1440,390,844,820,1180].includes(w)){
    assert.equal(await loc('video').count(),0)
    await loc('#watchIntro').click()
    await loc('dialog[open] #introFilm').waitFor({state:'visible'})
    const video=loc('#introFilm')
    const bounds=await video.boundingBox()
    assert.ok(bounds.width<=w+1&&bounds.height<=h+1&&bounds.width>100&&bounds.height>60,'Video not fitted to screen')
    assert.equal(await video.getAttribute('playsinline'),'')
    const mediaStatus=await video.evaluate(v=>v.canPlayType('video/mp4; codecs="avc1.64001f, mp4a.40.2"'))
    if(mediaStatus){
      await p.waitForFunction(()=>{const v=document.querySelector('#introFilm');return v?.currentTime>0.1&&!v.paused},null,{timeout:12000})
      assert.ok(Math.abs(await video.evaluate(v=>v.duration)-52.5)<.15,'Unexpected film duration')
      console.log(w,'intro playback passed')
    }else console.log(w,'intro modal passed, H264 unavailable in this runner')
    await loc('dialog[open] #exit').click()
    await loc('dialog').waitFor({state:'hidden'})
    await p.waitForFunction(()=>!document.querySelector('#introFilm'))
    await p.waitForFunction(()=>document.querySelector('#current').textContent==='01')
  }
  const heights=[]
  const waitAt=async id=>{
    await p.waitForFunction(([id,index])=>Math.abs(document.getElementById(id).getBoundingClientRect().top)<=2
      && Number(document.querySelector('#current').textContent)===index,[id,ids.indexOf(id)+1])
  }
  const snap=async (i,name='')=>{
    const shot=suffix=>p.screenshot({path:path.join(out,w+'-'+i+name+suffix+'.jpg'),quality:m?89:92})
    if(!m)return shot('')
    // Whole-element screenshots of tall scenes can reset Chromium's touch
    // emulation. Keep the real viewport including the sticky header.
    const s=loc('#'+ids[i])
    const stops=await s.evaluate(el=>{
      const top=document.querySelector('header').getBoundingClientRect().bottom
      const box=el.getBoundingClientRect(),step=innerHeight-top
      const first=Math.max(0,scrollY+box.top-top)
      const last=Math.max(first,scrollY+box.bottom-innerHeight)
      const count=Math.ceil((last-first)/step)
      return Array.from({length:count+1},(_,j)=>first+(last-first)*j/(count||1))
    })
    for(const [j,pos] of stops.entries()){
      await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),pos)
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
      await shot(j?'-part'+(j+1):'')
    }
    assert.deepEqual(await capability(),inputMode,'Touch emulation changed while capturing '+ids[i])
  }
  const close=async()=>{
    await loc('dialog[open] #exit').click()
    await loc('dialog').waitFor({state:'hidden'})
  }
  // Read all geometry in one layout pass. Count visible controls only.
  const layout=async (s,variant='')=>{
    const r=await s.evaluate(el=>{
      const box=el.getBoundingClientRect()
      const story=document.documentElement.classList.contains('story')
      const top=story?box.top:box.top+document.querySelector('header').offsetHeight
      const bottom=story?box.bottom:box.bottom-document.querySelector('footer').offsetHeight
      const failures=[]
      for(const c of el.querySelectorAll('button,input,select,.result h3,.answer,.lead,.copy h2')){
        const a=c.getBoundingClientRect(),style=getComputedStyle(c)
        if(!a.width||!a.height||style.visibility==='hidden'||style.opacity==='0'||a.width<3)continue
        if(a.left<-2||a.right>innerWidth+2||a.top<top-2||a.bottom>bottom+2)
          failures.push([c.id||c.outerHTML.slice(0,58),[a.left,a.right,a.top-top,bottom-a.bottom].map(Math.round)])
      }
      return {height:Math.round(box.height),width:document.documentElement.scrollWidth,failures,id:el.id}
    })
    if(!m&&r.height>h+2)issue(r.id,variant,'height',r.height)
    if(r.width>w+1)issue(r.id,variant,'overflow',r.width)
    if(r.failures.length)issue(r.id,variant,'clipped',JSON.stringify(r.failures))
    return r.height
  }
  const image=async s=>{
    const imgs=s.locator('.visual img:visible')
    if(!await imgs.count())throw Error('Missing image in '+await s.getAttribute('id'))
    await imgs.evaluateAll(async list=>{
      const visible=list.filter(img=>getComputedStyle(img).visibility==='visible'&&Number(getComputedStyle(img).opacity)>.9)
      if(!visible.length)throw Error('All image layers hidden')
      for(const im of visible){
        if(im.loading==='lazy'&&!im.complete)im.scrollIntoView({block:'nearest',behavior:'instant'})
        await im.decode()
        if(!im.naturalWidth||!im.clientWidth||!im.clientHeight)throw Error('Image did not render: '+im.src)
      }
    })
  }
  const calculator=async(s,i)=>{
    const field=id=>loc('#estimate #'+id)
    const pick=async (key,val)=>s.locator('[data-'+key+'="'+val+'"]').click()
    const fill=async (id,v)=>field(id).fill(String(v))
    const value=async expected=>{
      const txt=(await field('value').textContent()).replace(/\s|%/g,'').replace(',','.')
      assert.equal(Number(txt),expected,'Unexpected percentage '+txt+' vs '+expected)
      assert.equal(await field('alert').isVisible(),false,'Unexpected error on valid profile')
    }
    const invalid=async()=>{
      assert.ok(await field('alert').isVisible()&&(await field('alert').innerText()).trim(),'Missing explanation')
      assert.doesNotMatch(await field('value').innerText(),/%|NaN|Infinity/,'Stale percentage after invalid input')
    }
    await value(14)
    if(full){
      await field('howRisk').click()
      await loc('dialog[open]').waitFor()
      assert.match(await loc('dialog').innerText(),/PREVENT/i)
      await close()
      await field('compare').click();await value(5.9)
      await pick('sex','f');await value(4.2)
      await field('region').selectOption('3');await value(13.7)
      await fill('age',39);await invalid()
      await fill('age',69);assert.equal((await field('model').innerText()).trim(),'SCORE2')
      await fill('age',70);assert.equal((await field('model').innerText()).trim(),'SCORE2-OP')
      await fill('age',75);await fill('tc','4,5');await fill('hdl','1.4')
      await layout(s,'SCORE2-OP')
      if(w!==844)await snap(i,'-op')
      await fill('age',90);await invalid()
      await field('riskReset').click();await value(14)
      await field('units').selectOption('mg');await value(14)
      await field('units').selectOption('mmol');await value(14)
      await field('slider').press('ArrowRight')
      assert.equal(await field('sbp').inputValue(),'141')
      await fill('sbp',180);assert.ok(await field('warning').isVisible())
      await fill('sbp',140);await value(14)
      assert.equal(await field('warning').isVisible(),false)
      await field('age').press('ArrowLeft')
      assert.equal((await loc('#current').textContent()).trim(),'04','Editing input navigated away')
    }
    await pick('kind','prevent');await value(6.5)
    await layout(s,'PREVENT')
    if([1440,390,844,820,1280,320].includes(w))await snap(i,'-prevent')
    if(full){
      for(const [years,scores] of [[10,[6.5,4.3,2.6]],[30,[29.7,19.6,15.2]]]){
        await pick('years',years)
        assert.ok((await field('horizon').innerText()).includes(String(years)))
        for(const [j,score] of scores.entries()){
          await field('endpoint').selectOption(String(j));await value(score)
        }
      }
      await fill('age',59);assert.ok(await s.locator('[data-years="30"]').isEnabled())
      await fill('age',60);assert.ok(await s.locator('[data-years="30"]').isDisabled())
      assert.match(await field('horizon').innerText(),/10/)
      await fill('age',80);await invalid()
      await fill('age',29);await invalid()
      await fill('age',50)
      await fill('bmi','40');await invalid()
      await fill('bmi','25');await fill('egfr','14');await invalid()
      await fill('egfr','90');await field('units').selectOption('mg')
      await fill('tc',130);await fill('hdl',20)
      assert.ok(!await field('alert').isVisible())
      await field('units').selectOption('mmol')
      assert.equal(Number((await field('hdl').inputValue()).replace(',','.')),.5172)
      await field('units').selectOption('mg')
      await fill('tc',129);await invalid()
      await fill('tc',200);await fill('hdl',45);await fill('sbp',160);await fill('bmi',35)
      await pick('sex','f')
      for(const id of ['smoke','diabetes','treated']){
        const label=field(id).locator('xpath=ancestor::label[1]')
        if(await label.count())await label.click()
        else await field(id).click()
      }
      await field('endpoint').selectOption('0');await value(14.7)
      await pick('years',30);await value(53)
      await pick('kind','esc');await invalid()
      await layout(s,'excluded')
    }else await pick('kind','esc')
    await field('riskReset').click();await value(14)
    console.log(w,'calculator passed',full?'all models + bounds + units':'both tabs')
  }
  for(const [i,id] of ids.entries()){
    const s=loc('#'+id)
    await s.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
    if(!m)await waitAt(id)
    else await p.waitForFunction(id=>document.querySelector('#'+id).getBoundingClientRect().top<innerHeight, id)
    if(id==='plaque')await loc('[data-stage="2"]').click()
    if(id==='stroke')await loc('[data-brain="2"]').click()
    if(id!=='wave'&&id!=='estimate')await image(s)
    heights.push(await layout(s))
    if([1440,390,844,820,1280,320].includes(w))await snap(i)
    if(id==='estimate')await calculator(s,i)
    if((full||['labs','structure','tests'].includes(id))&&buttons[id]){
      const [selector,count]=buttons[id]
      const choices=await s.locator(selector).all()
      const diagnostic=['labs','structure','tests'].includes(id)
      const questions=new Set()
      assert.equal(choices.length,count,id+' controls')
      for(const [k,c] of choices.entries()){
        await c.click()
        await image(s)
        if(diagnostic){
          assert.equal(await c.getAttribute('aria-pressed'),'true')
          const question=(await s.locator('.result h3').innerText()).trim()
          assert.ok(question&&(await s.locator('.answer').innerText()).trim(),id+' lacks a medical explanation')
          questions.add(question)
          if(id==='structure'){
            const zoom=s.locator('.inspect')
            assert.equal(await zoom.isVisible(),k<2)
            if(k<2){
              const art=s.locator('.visual img'),src=await art.getAttribute('src')
              await zoom.click();await image(s)
              assert.notEqual(await art.getAttribute('src'),src,'Vessel close-up did not appear')
              await layout(s,'vessel close-up '+k)
              if(full&&w!==844)await snap(i,'-zoom'+k)
              await zoom.click();await image(s)
              assert.equal(await art.getAttribute('src'),src,'Vessel close-up did not close')
            }
          }
          if(id==='tests'){
            assert.equal(await s.locator('.beats').isVisible(),k===6)
            if(k===6)assert.ok(await s.locator('.intervals span').count()>1)
            assert.equal(await s.locator('.wall').isVisible(),k===4)
          }
          if(id==='tests'&&k===4){
            const pair=s.locator('[data-stiff]')
            assert.equal(await pair.count(),2)
            const response=await s.locator('.response').innerText()
            for(const index of [1,0]){
              await pair.nth(index).click()
              assert.equal(await pair.nth(index).getAttribute('aria-pressed'),'true')
              assert.equal((await s.locator('.response').innerText())===response,index===0)
              await image(s)
            }
          }
          if(full){
            await s.locator('.detail').click()
            await loc('dialog[open] dl').waitFor()
            const n=await loc('dialog dl dt').count()
            assert.ok(n>=2&&n===await loc('dialog dl dd').count(),'Incomplete method description')
            if(await loc('dialog').evaluate(d=>d.scrollWidth>d.clientWidth+1))issue(id,k,'dialog overflows')
            await close()
          }
        }
        await layout(s,'state '+k)
        if(full&&w!==844)await snap(i,'s'+k)
      }
      if(diagnostic)assert.equal(questions.size,count,id+' repeated clinical questions')
    }
    if(full&&id==='wave'){
      await loc('#startWave').click();await p.waitForTimeout(330);await loc('#startWave').click()
      await loc('#wave input').press('ArrowRight')
      if(!await loc('#wave canvas').evaluate(c=>c.width>100))issue('wave')
    }
  }
  await loc('#end').click();await close()
  await loc('#index').click()
  assert.equal(await loc('dialog [data-go]').count(),ids.length)
  await loc('dialog [data-go="0"]').click()
  await loc('dialog').waitFor({state:'hidden'})
  if(!m){
    await waitAt('start')
    for(const [key,id] of [['ArrowRight','coronary'],['End','tests'],['PageUp','structure'],['Home','start']]){
      await p.keyboard.press(key)
      await waitAt(id)
    }
    await loc('#next').click();await waitAt('coronary')
    await loc('#prev').click();await waitAt('start')
  }
  if(m&&engine==='chrome'&&w===390){
    const cd=await p.context().newCDPSession(p)
    for(const el of ['#start .visual','#risk input','#slider','#wave canvas','#wave input','#stroke .visual','#labs .visual','#structure .visual','#tests .visual']){
      const target=loc(el)
      await target.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.waitForTimeout(130)
      const b=await target.boundingBox(),y=b.y+b.height*.5,x=b.x+b.width*.5,from=await p.evaluate(()=>scrollY)
      for(let step=0;step<12;step++){
        await cd.send('Input.dispatchTouchEvent',{type:step===0?'touchStart':'touchMove',touchPoints:[{x,y:y-step*18}]});await p.waitForTimeout(17)
      }
      await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(320)
      const delta=await p.evaluate(()=>scrollY)-from
      console.log('touch',el,delta);if(delta<65)issue(el,'stuck',delta)
    }
  }
  console.log(w,heights.join(' '),'complete',errors.length,'issues to date')
 }catch(e){
   issue('test error',e.stack)
   await p.screenshot({path:path.join(out,w+'-failure.jpg')}).catch(()=>{})
   console.error('Scene',await loc('#current').textContent().catch(()=>'?'),'URL',p.url())
 }finally{await p.close()}
}
async function playback(){
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'})
  p.setDefaultTimeout(6000)
  p.on('pageerror',e=>errors.push(['playback',e.message]))
  try{
    await p.goto(url+'#wave')
    await p.waitForFunction(()=>Number(document.querySelector('#current').textContent)===6)
    const phase=()=>document.querySelector('#wave input').value
    await p.waitForFunction(initial=>document.querySelector('#wave input').value!==initial,await p.evaluate(phase))
    await p.locator('#motion').click()
    const frozen=await p.evaluate(phase)
    await p.waitForTimeout(230)
    assert.equal(await p.evaluate(phase),frozen,'Stop did not freeze the wave')
    await p.locator('#motion').click()
    await p.waitForFunction(initial=>document.querySelector('#wave input').value!==initial,frozen)
    await p.keyboard.press('ArrowRight')
    await p.waitForFunction(()=>Math.abs(document.querySelector('#stroke').getBoundingClientRect().top)<=2)
    if(await p.evaluate(()=>document.fullscreenEnabled)){
      await p.locator('#screen').click()
      await p.waitForFunction(()=>Boolean(document.fullscreenElement))
      await p.locator('#screen').click()
      await p.waitForFunction(()=>!document.fullscreenElement)
      console.log('Fullscreen round trip passed')
    }else console.log('Fullscreen unavailable in this browser')
    console.log('Normal motion, direct URL, pause/resume, animated navigation passed')
  }finally{await p.close()}
}
async function rotate(){
  const portrait={width:390,height:844},landscape={width:844,height:390}
  const p=await browser.newPage({viewport:portrait,hasTouch:true,isMobile:true,reducedMotion:'reduce',deviceScaleFactor:1})
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>errors.push(['rotation',e.message]))
  const at=async id=>{
    await p.waitForFunction(([id,index])=>{
      const scene=document.elementFromPoint(innerWidth/2,Math.min(180,innerHeight/2))?.closest('section')
      return scene?.id===id&&Number(document.querySelector('#current').textContent)===index
    },[id,ids.indexOf(id)+1])
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow after rotating '+id)
  }
  try{
    await p.goto(url+'#estimate')
    await p.evaluate(()=>document.fonts.ready)
    await at('estimate')
    await p.locator('#age').fill('75')
    await p.locator('#age').blur()
    for(const id of ['estimate','stroke','labs','structure','tests']){
      await p.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
      await at(id)
      for(const viewport of [landscape,portrait]){
        await p.setViewportSize(viewport)
        // Check after the resize event and the next rendering cycle,
        // not while the old dimensions still report the right chapter.
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
        await p.waitForTimeout(330)
        console.log('Rotating',id,viewport.width,await p.evaluate(()=>[innerWidth,innerHeight,scrollY,location.hash,document.elementFromPoint(innerWidth/2,175)?.closest('section')?.id]))
        await at(id)
      }
    }
    assert.equal(await p.locator('#age').inputValue(),'75')
    assert.equal((await p.locator('#model').textContent()).trim(),'SCORE2-OP')
    console.log('Portrait to landscape and back passed on 5 scenes, form values retained')
  }catch(e){
    console.error('Rotation failed at',p.url(),p.viewportSize())
    console.error('geometry',await p.evaluate(()=>[...document.querySelectorAll('main section')].map(e=>[e.id,Math.round(e.getBoundingClientRect().top)])))
    await p.screenshot({path:path.join(out,'rotation-failure.jpg')})
    throw e
  }finally{await p.close()}
}
try{
  await rotate()
  for(const view of views)await testView(view)
  await playback()
}finally{await browser.close();server.kill()}
if(errors.length){console.log(JSON.stringify(errors));process.exitCode=1}
