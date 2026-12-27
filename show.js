'use strict';
// Interaction and native story mode adapted from VERBA Metabolic Intelligence 1.1.
const $=(s,e=document)=>e.querySelector(s), $$=(s,e=document)=>[...e.querySelectorAll(s)];
const root=document.documentElement, sections=$$('main section'), panel=$('dialog');
const anchor=sections.find(s=>'#'+s.id===location.hash);
const pad=n=>String(n).padStart(2,'0'), icon=(el,name)=>$('use',el).setAttribute('href','#'+name);
// Keep a touch device in story mode across orientation and trackpad changes.
const touchStory=matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints>0 && /Macintosh|iPad|iPhone|iPod|Android/.test(navigator.userAgent));
const useStory=()=>touchStory || matchMedia('(max-width:800px)').matches;
let still=matchMedia('(prefers-reduced-motion:reduce)').matches, now=-1, frame, moving=false;
const asset=k=>'assets/'+k+'.webp';
function updateImage(id,file,alt){
 const img=$(id+' img');img.alt=alt;if(img.closest('.live'))img.loading='eager';
 if(img.getAttribute('src')!==asset(file))img.src=asset(file);
}
function label(b,s){b.setAttribute('aria-label',s);b.title=s}
function choose(id,key,fn,i){
 const s=$(id), buttons=$$('[data-'+key+']',s);
 function select(v){
  s.dataset.mode=String(v);
  buttons.forEach((btn,n)=>btn.setAttribute('aria-pressed',String(v===n)));
  fn(v,s);
 }
 buttons.forEach((b,n)=>{b.openDetail=()=>select(n);b.onclick=b.openDetail});select(i);
}
choose('#coronary','phase',(i,s)=>{
 $('.answer',s).textContent=i?'В фазу расслабления приток крови к мышце левого желудочка усиливается.':'При сокращении мышца сдавливает мелкие сосуды. Приток крови к стенке левого желудочка уменьшается.';
},1);
$('.zoom').onclick=e=>{
 const state=$('#coronary').classList.toggle('near'),el=e.currentTarget;
 el.setAttribute('aria-pressed',state);$('span',el).textContent=state?'Показать сердце целиком':'Приблизить артерию';
};
const risks=[
 ['pressure','Сердце и аорта','Повышенное давление увеличивает нагрузку на сердце и стенки артерий.'],
 ['lipids','Стенка артерии','Частицы ЛПНП могут задерживаться в стенке артерии и участвовать в росте бляшки.'],
 ['smoke','Внутренняя поверхность сосуда','Курение повреждает внутреннюю выстилку сосудов и повышает вероятность тромбоза.'],
 ['blood','Кровь в сосуде','Если уровень глюкозы долго остаётся высоким, это может повреждать сосуды.']
];
const factors=new Set([0]),range=$('#risk input');
function exposure(){
 const t=+range.value,n=factors.size;
 $('#duration').textContent=t<30?'Недавно':t<72?'Годы':'Много лет';
 range.setAttribute('aria-valuetext',$('#duration').textContent);
 $('#risk').style.setProperty('--exposure',1+t*.0025);
 $('#combined').textContent=!n?'Включите один или несколько факторов.':(n===1?'Один фактор. ':n+' фактора вместе. ')+(t<30?'Обсудите с врачом, как уменьшить воздействие.':t<72?'Важны и длительность воздействия, и сочетание факторов.':'Длительное воздействие может повышать риск. Это иллюстрация, без расчёта прогноза.');
}
function risk(){
 const i=[...factors].at(-1);
 const [src,title,description]=risks[i]||['cover','Обсуждение с врачом','Даже без этих четырёх факторов врачу важно учитывать возраст и семейный анамнез.'];
 updateImage('#risk',src,title);$('#risk .legend').textContent=title;
 $('#risk .answer').textContent=description;
 $$('#risk button').forEach((b,k)=>b.setAttribute('aria-pressed',factors.has(k)));
 exposure();
}
$$('[data-risk]').forEach((b,i)=>b.onclick=()=>{if(factors.has(i))factors.delete(i);else factors.add(i);risk()});
range.oninput=exposure;risk();
const plaque=[
 ['vessel-mid','Бляшка в стенке артерии','Бляшка находится в стенке артерии. Её покрывает тонкий слой ткани, и кровь продолжает проходить.'],
 ['thrombus-rupture','Разрыв покрышки бляшки','Если покрышка разрывается, кровь соприкасается с содержимым бляшки. К месту повреждения прикрепляются тромбоциты.'],
 ['thrombus-formed','Тромб на месте повреждения','На месте разрыва растёт сгусток крови. Он может сузить просвет артерии или полностью перекрыть его.'],
 ['macro','Эритроциты в сетке фибрина','В увеличенном фрагменте видны нити фибрина. Они образуют сеть, которая укрепляет тромб и удерживает клетки крови.']
];
choose('#plaque','stage',(i,s)=>{
 const [pic,title,explain]=plaque[i];
 updateImage('#plaque',pic,title);$('.answer',s).textContent=explain;
 s.classList.toggle('night',i===3);
 const more=$('[data-stage="3"]');
 $('span',more).textContent=i===3?'К общему виду артерии':'Рассмотреть тромб вблизи';
 icon(more,i===3?'close':'plus');more.onclick=()=>{if(s.dataset.mode==='3')$('[data-stage="2"]').click();else more.openDetail()};
 if(sections[now]===s)tone();
},0);
// The fourth stage is an insert, with its own return to the matched wide shot.

choose('#stroke','brain',(i,s)=>{
 $('.answer',s).textContent=['По артерии кровь поступает к участку мозга и приносит кислород.','Сгусток перекрыл ветвь мозговой артерии. Дальше по этому сосуду кровь уже не проходит.','В зоне за закупоркой тканям не хватает кислорода. Если кровоток не восстановится вовремя, клетки мозга могут погибнуть.'][i];
},0);
const wave=$('#wave'),canvas=$('canvas'),scrub=$('#wave input'),run=$('#startWave');
let anim=0,p=.48,prev=0,playing=!still,artist=null,dispose;
function draw(){
 if(!artist)artist=window.arteries(canvas);
 artist.draw(p);scrub.value=Math.round(1000*p);
}
function tick(t){
 anim=0;
 if(!playing||document.hidden||!wave.classList.contains('live')||panel.open)return;
 if(!prev||t-prev>=32){
   p=(p+(prev?Math.min(t-prev,100):0)/3900)%1;prev=t;draw()
 }
 anim=requestAnimationFrame(tick);
}
function play(v){
 playing=v;prev=0;cancelAnimationFrame(anim);icon(run,v?'pause':'play');label(run,v?'Остановить волну':'Пустить волну');
 if(v)anim=requestAnimationFrame(tick);
}
function animation(v){
 still=!v;root.classList.toggle('still',still);
 icon($('#motion'),v?'pause':'play');label($('#motion'),v?'Остановить анимацию':'Включить анимацию');play(v)
}
$('#motion').onclick=()=>animation(still);run.onclick=()=>play(!playing);
$('#reset').onclick=()=>{p=0;draw();play(true)};
scrub.oninput=()=>{play(false);p=+scrub.value/1000;draw()};
animation(!still);
document.addEventListener('visibilitychange',()=>play(playing));
const observer=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  target.classList.toggle('live',isIntersecting);
  if(target===wave){
   clearTimeout(dispose);
   if(isIntersecting){draw();play(playing)}
   else{cancelAnimationFrame(anim);dispose=setTimeout(()=>{artist?.destroy();artist=null;canvas.width=1;canvas.height=1},1800)}
  }
 }
},{rootMargin:'8% 0px'});
sections.forEach(s=>observer.observe(s));
$('.total').textContent=' / '+pad(sections.length);
const nav=sections.map((s,i)=>'<button data-go="'+i+'" aria-label="'+s.dataset.name+'"></button>').join('');
$('.dots').innerHTML=nav;
function tone(){
 document.body.classList.toggle('dark',sections[now]?.classList.contains('night'));
}
let storyWidth=innerWidth, rotating=false;
function sync(){
 frame=0;
 if(rotating||(root.classList.contains('story')&&Math.abs(innerWidth-storyWidth)>96))return;
 let i=0;
 sections.forEach((s,k)=>{if(s.getBoundingClientRect().top<innerHeight*.47)i=k});
 const doc=document.documentElement;
 doc.style.setProperty('--read',Math.min(1,Math.max(0,scrollY/Math.max(1,doc.scrollHeight-innerHeight))));
 if(now===i){
  if(!moving&&(!anchor||initialResolved)&&location.hash&&location.hash!=='#'+sections[i].id)history.replaceState(null,'','#'+sections[i].id);
  return;
 }
 now=i;tone();$('#current').textContent=pad(i+1);$('#prev').disabled=i===0;
 label($('#next'),i===sections.length-1?'Вернуться к обложке':'Следующая сцена');
 $('#next').textContent=i===sections.length-1?'К началу':'Далее';
 $$('.dots button').forEach((b,k)=>{if(k===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
 if(!moving&&(!anchor||initialResolved)&&(scrollY>1||location.hash))history.replaceState(null,'','#'+sections[i].id);
}
let timer,initialResolved=!anchor;
function go(i){
 const s=sections[i];if(!s)return;
 if(panel.open)panel.close();
 if(document.activeElement?.closest('main'))document.activeElement.blur();
 moving=true;history.replaceState(null,'','#'+s.id);
 s.scrollIntoView({behavior:still?'instant':'smooth',block:'start'});
 if(still)sync();
 clearTimeout(timer);timer=setTimeout(()=>{moving=false;sync()},900);
}
let rotationFrame, rotationTimer;
function releaseOrientation(){
 if(!rotating)return;
 cancelAnimationFrame(rotationFrame);
 clearTimeout(rotationTimer);
 rotating=false;
 sync();
}
// Never fight a new gesture, or a presenter who has already moved on.
for(const ev of ['pointerdown','keydown','touchstart','wheel'])window.addEventListener(ev,releaseOrientation,{passive:true,capture:true});
function layout(){
 const before=root.classList.contains('story'),story=useStory();
 const change=before!==story||(story&&Math.abs(innerWidth-storyWidth)>96);
 root.classList.toggle('story',story);
 storyWidth=innerWidth;
 if(change&&now>=0){
  const active=sections[now];
  rotating=true;
  clearTimeout(timer);moving=false;
  cancelAnimationFrame(rotationFrame);
  clearTimeout(rotationTimer);
  const restore=()=>{
   const bar=story?$('header').getBoundingClientRect().bottom:0;
   const desired=Math.max(0,Math.round(scrollY+active.getBoundingClientRect().top-bar));
   if(Math.abs(scrollY-desired)>1)window.scrollTo({top:desired,behavior:'instant'});
  };
  restore();
  // WebKit can restore a proportional scroll offset after its first resize frame.
  rotationFrame=requestAnimationFrame(()=>{restore();rotationFrame=requestAnimationFrame(restore)});
  rotationTimer=setTimeout(()=>{restore();releaseOrientation()},220);
 }
 if(artist)draw();sync();
}
layout();
window.addEventListener('resize',layout);
window.addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(sync)},{passive:true});
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(+b.dataset.go)});
$('#prev').onclick=()=>go(now-1);$('#next').onclick=()=>go((now+1)%sections.length);
let full=$('#screen');
if(!document.fullscreenEnabled)full.style.display='none';
full.onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()};
document.addEventListener('fullscreenchange',()=>label(full,document.fullscreenElement?'Выйти из полноэкранного режима':'На весь экран'));
document.addEventListener('keydown',e=>{
 if(panel.open||e.defaultPrevented||e.target.closest('input,select,textarea,[contenteditable]')||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='f'&&document.fullscreenEnabled){full.click();return}
 if(e.key==='m'){$('#index').click();return}
 if(useStory()&&['ArrowUp','ArrowDown','PageDown','PageUp',' '].includes(e.key))return;
 if(e.key===' '&&e.target.closest('button,a'))return;
 const n={ArrowLeft:now-1,ArrowUp:now-1,PageUp:now-1,ArrowRight:now+1,ArrowDown:now+1,PageDown:now+1,' ':now+1,Home:0,End:sections.length-1}[e.key];
 if(n!==undefined){e.preventDefault();go(n)}
});
function show(title,html){
 panel.classList.remove('film-panel');
 $('#panelTitle').textContent=title;$('#details').innerHTML=html;panel.showModal();panel.scrollTop=0;
}
panel.onclick=e=>{if(e.target===panel&&!(e.offsetX>=0&&e.offsetX<=panel.offsetWidth&&e.offsetY>=0&&e.offsetY<=panel.offsetHeight))panel.close()};
$('#exit').onclick=()=>panel.close();
panel.onclose=()=>{
 const video=$('video',panel);
 if(video){video.pause();video.removeAttribute('src');video.load();$('#details').textContent='';}
 panel.classList.remove('film-panel');
 play(playing);
};
$('#watchIntro').onclick=()=>{
 show('Сердце до симптомов','<video id="introFilm" controls playsinline preload="metadata" src="assets/verba-heart-intro.mp4" aria-label="Вступительный фильм VERBA Heart"></video>');
 panel.classList.add('film-panel');
 const video=$('#introFilm');
 video.play().catch(()=>{}); // On devices requiring a further gesture, native video controls are available.
};
$('#index').onclick=()=>show('Сцены',sections.map((s,i)=>'<button data-go="'+i+'" '+(i===now?'aria-current="step"':'')+'><span>'+pad(i+1)+'</span>'+s.dataset.name+'</button>').join('')+'<p class="fine">Юлия Кондальская · VERBA<br>Учебные иллюстрации. Версия для обсуждения с врачом. Не заменяет консультацию.</p><p class="fine"><a href="review/">Скриншоты и сравнение</a></p>');
$('#end').onclick=()=>show('На приёме', '<p>Какие факторы риска важны именно для меня?</p><p>На какой вопрос ответит это исследование?</p><p>Как его результат изменит наши дальнейшие действия?</p><p class="fine">Юлия Кондальская · VERBA<br>Экспериментальная редакция для обсуждения. Материал не заменяет медицинскую консультацию.</p><button class="cta" data-go="0">К началу лекции</button>');

if(anchor)requestAnimationFrame(()=>{anchor.scrollIntoView({behavior:'instant',block:'start'});initialResolved=true;sync()});
