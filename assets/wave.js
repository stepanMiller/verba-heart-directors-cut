/* VERBA Heart · The pulse wave
   An oblique section through two compliant tubes. A cylindrical surface
   projected onto canvas, no imported model, textures or GPU requirement.
   Relative times and deformation are illustrative, not measurements. */
(() => {
  "use strict";
  const PI = Math.PI, TAU = PI*2, {sin,cos,pow,exp,sqrt,abs,max,min} = Math;
  const W = 1024, H = W/1.32, R = 106, q = .635, margin = 91, width = 1060, baseY = 153;
  const bell = t => exp(-t*t);
  const r = x => R / (1+max(x,0)*.00068);
  function random(seed) {
    return () => ((seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  }
  function plate(w,h,k=1) {
    const a=document.createElement('canvas');
    a.width=Math.round(w*k);
    a.height=Math.round(h*k);
    const c=a.getContext('2d');
    c.scale(k,k);
    return c;
  }
  function line(c,color,size,x,y) {
    c.beginPath();
    c.lineWidth=size;
    c.strokeStyle=color;
    c.moveTo(x,y);
  }
  function glow(c,x,y,w,h,color,alpha=1) {
    c.save();
    c.translate(x,y);
    c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);
    g.addColorStop(1,'transparent');
    c.fillStyle=g;
    c.globalAlpha=alpha;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }

  // The outer surface wraps in phi around the projected axis.
  function xyz(z,phi) {
    const radius=r(z)*(1+.006*sin(z*.12+phi*3)+.004*cos(z*.28+phi*4));
    return [z+q*radius*cos(phi),radius*sin(phi)];
  }

  function surface(c,rand,k) {
    const dw=Math.ceil(width*k), dh=Math.ceil(2*baseY*k);
    const im=c.createImageData(dw,dh), p=im.data;
    const noise=new Float32Array(65536);
    for(let j=0;j<noise.length;j++) noise[j]=rand()-.5;
    function f(x,y) {
      const u=x|0,v=y|0,fx=x-u,fy=y-v;
      const j=((v&255)<<8)+(u&255);
      return ((1-fx)*noise[j]+fx*noise[(j+1)&65535])*(1-fy)+((1-fx)*noise[(j+256)&65535]+fx*noise[(j+257)&65535])*fy;
    }
    for(let i=0;i<dw;i++) {
      const x=i/k-margin;
      if(x<0)continue;
      const rr=r(x);
      for(let j=0;j<dh;j++) {
        const y=j/k-baseY, t=y/rr;
        if(abs(t)>1.03) continue;
        const e=f(56+x*.05,40+y*.029)*.024+f(x*.31,60+y*.16)*.006;
        const a=(1-abs(t+e))*rr*k+.5;
        if(a<0) continue;
        const v=t+e, z=sqrt(max(0,1-v*v));
        const s=x-q*rr*z;
        const fold=f(s*.12+55,170+y*.035), grain=f(s*.55+125,100+y*.14);
        const mottled=f(50+x*.035,17+y*.048), large=f(50+x*.012,60+y*.018);
        const fibres=f(x*.075,150+y*.46+fold*1.5);
        const b=fold*.15+grain*.092+mottled*.195+large*.23+fibres*.13+(rand()-.5)*.085;
        const light=pow(max(.01,z*.65-v*.77),1.85);
        const warm=bell((v+.88)/.16);
        const shine=bell((v+.46+fold*.1+large*.14+fibres*.068)/.16);
        const rim=bell((v-.86)/.165);
        const spec=(.52+fibres+grain*.48+fold*.4+mottled*.35);
        const tone=light*(1+b)+rim*.30+warm*.095;
        const sparkle=spec*shine+warm*spec*.34;
        const o=(j*dw+i)*4;
        p[o]=72+tone*133+b*87+sparkle*96+rim*19;
        p[o+1]=14+tone*73+b*63+sparkle*105+rim*9;
        p[o+2]=18+tone*51+b*49+sparkle*95+rim*9;
        p[o+3]=min(1,a)*255;
      }
    }
    c.putImageData(im,0,0);
  }

  function weave(c,rand) {
    c.save();
    c.globalCompositeOperation='source-atop';
    c.lineCap='round';
    c.lineJoin='round';
    // Loose connective fibres, helices and highlights.
    for(let i=0;i<1250;i++) {
      const z=rand()*(width-margin), p=rand()*3.1-1.55;
      const dz=rand()*106+8,dp=(rand()-.5)*.88;
      const phase=rand()*TAU;
      line(c,rand()<.45?'#6c0a18':'#ffdbc5',rand()*.8+.32,...xyz(z,p));
      for(let j=1;j<=14;j++) {
        const u=j/14;
        c.lineTo(...xyz(z+u*dz,p+dp*u+.015*sin(phase+u*5)+rand()*.007));
      }
      c.globalAlpha=rand()*.175*(1.08-p*.32);
      c.stroke();
    }
    for(let i=0;i<500;i++) {
      const z=rand()*width, p=rand()*3.1-1.55;
      const dp=rand()*.65;
      line(c,rand()<.42?'#540712':'#ffdbc5',.7+rand(),...xyz(z,p));
      for(let j=1;j<=14;j++) c.lineTo(...xyz(z+rand()*1.2,p+dp*j/14));
      c.globalAlpha=rand()*.1;
      c.stroke();
    }
    // Vasa vasorum branch within the adventitia.
    function branch(z,p,angle,length,weight,depth) {
      const points=[xyz(z,p)];
      for(let i=1;i<=20;i++) {
        angle+=.43*(rand()-.5);
        z+=cos(angle)*length/20;
        p+=sin(angle)*length/(20*r(z));
        if(abs(p)>1.55 || z<0)break;
        const pt=xyz(z,p);
        points.push(pt);
        if(depth>0 && (i===8 || i===17))
          branch(z,p,angle+(i===8?1:-1)*(.44+rand()*.65),length*.55,weight*.54,depth-1);
      }
      const first=points[0], end=points[points.length-1];
      if(points.length<3)return;
      for(const [offset,color,w,opacity] of [[0,'#500c16',3.4,.12],[.6,'#ffdbc5',1.4,.36],[0,'#560914',1.22,.56],[-.34,'#ce6658',.28,.34]]) {
        c.globalAlpha=opacity;
        const vein=c.createLinearGradient(first[0],first[1],end[0],end[1]);
        vein.addColorStop(0,depth===2?color+'00':color);
        vein.addColorStop(.25,color);
        vein.addColorStop(.68,color);
        vein.addColorStop(1,color+'00');
        line(c,vein,w*weight,first[0],first[1]+offset*weight);
        for(let i=1;i<points.length;i++) c.lineTo(points[i][0],points[i][1]+offset*weight);
        c.stroke();
      }
    }
    for(let i=0;i<14;i++) branch(rand()*910,rand()*2.5-1.25,(i%2 ? PI : 0)+(rand()-.5)*1.7,78+rand()*125,1.25+rand()*1.42,2);
    c.globalAlpha=1;
    for(let i=0;i<750;i++) {
      const x=rand()*920,phi=-.48+(rand()+rand()+rand()-1.5)*.36;
      const [u,v]=xyz(x,phi);
      c.fillStyle='rgba(255,245,212,'+(rand()*.68)+')';
      c.beginPath();
      c.ellipse(u,v,rand()*2.3+.27,.16+rand()*.51,rand()*.82-.36,0,TAU);
      c.fill();
    }
    c.restore();
  }

  function section(c,rand) {
    const phase=rand()*TAU;
    const ripple=a=>1+.009*sin(7*a+phase)+.006*sin(12*a)+.003*sin(22*a+phase)+.002*cos(32*a);
    function ring(rad,shift=0){
      c.beginPath();
      for(let i=0;i<=320;i++) {
        const a=i*TAU/320, s=rad*ripple(a);
        c.lineTo(shift+q*s*cos(a),s*sin(a));
      }
      c.closePath();
    }
    const g=c.createLinearGradient(-34,-R,44,R);
    for(const [x,color] of [[0,'#ffc69d'],[.18,'#f1977c'],[.54,'#be5343'],[.8,'#9e392f'],[1,'#621924']])g.addColorStop(x,color);
    ring(R);
    c.fillStyle=g;
    c.fill();
    c.lineWidth=1.1;
    c.strokeStyle='#f8ab9266';
    c.stroke();
    // Layered media, elastic lamellae and thin inner lining.
    for(let n=0;n<1200;n++){
      const a=rand()*TAU, length=rand()*.56+.036;
      const r=R*(.663+rand()*.333);
      const col=rand()<.46?'#6b0716':'#ffe2b9';
      line(c,col,.45+rand()*1.3,q*r*ripple(a)*cos(a),r*ripple(a)*sin(a));
      for(let j=1;j<=14;j++){
        const u=a+j/14*length, d=r*ripple(u)+(rand()-.5)*.65;
        c.lineTo(q*d*cos(u),d*sin(u));
      }
      c.globalAlpha=rand()*.32;
      c.stroke();
    }
    c.globalAlpha=1;
    for(const [ratio,w,color] of [[.92,2.5,'#ffd5a648'],[.888,1.7,'#761c2677'],[.753,2,'#8c132488'],[.74,3,'#ffd0a3b8'],[.705,4.8,'#ffd4b9aa'],[.686,1.8,'#fff8dcd9']]){
      ring(ratio*R);
      c.strokeStyle=color;
      c.lineWidth=w;
      c.stroke();
    }
    c.save();
    ring(.678*R);c.clip();
    c.save();c.scale(q,1);
    const lumen=c.createRadialGradient(25,-24,0,24,-26,116);
    for(const [stop,color] of [[0,'#19060a'],[.29,'#260509'],[.52,'#581014'],[.71,'#a82f24'],[1,'#ea7b52']]) lumen.addColorStop(stop,color);
    c.fillStyle=lumen;
    c.fillRect(-R,-R,2*R,2*R);
    for(let i=0;i<400;i++){
      const start=rand()*TAU,d=40+rand()*130;
      c.beginPath();
      c.arc(d*.18,-d*.185,d*.64,start,start+rand()*.6);
      c.lineWidth=rand()*1.5+.5;
      c.strokeStyle=rand()<.52?'#ffd2ae':'#3e0013';
      c.globalAlpha=rand()*.039;
      c.stroke();
    }
    c.restore();
    for(let i=0;i<600;i++) {
      const a=rand()*TAU;
      const d=R*.666, x=q*d*cos(a), y=d*sin(a);
      line(c,rand()>.52?'#ffc8a3':'#430216',rand()*.72+.48,x,y);
      c.lineTo(x+rand()*32,y*.89);
      c.globalAlpha=.063*rand();
      c.stroke();
    }
    c.restore();
    glow(c,-28,-86,35,17,'#ffdfbb',.43);
    glow(c,-22,62,22,13,'#ffbc94',.38);
    glow(c,14,-94,36,7,'#fff3df',.41);
  }

  function makeTube(seed,k) {
    const rand=random(seed);
    const c=plate(width,baseY*2,k);
    c.translate(margin,baseY);
    surface(c,rand,k);
    weave(c,random(seed+184));
    section(c,random(seed+592));
    return c.canvas;
  }

  window.arteries=function(canvas) {
    let ctx=canvas.getContext('2d',{alpha:false}), last=-1;
    const k=canvas.clientWidth*(window.devicePixelRatio||1)>1100?1.375:1;
    const tubes=[makeTube(307,k),makeTube(801,k)];
    function paint(img,cy,p,dur,amplitude) {
      const t=min(1,p/dur), location=10+755*t;
      const fade=min(1,.14+p*12,Math.max(0,(1-p)/.08));
      const lift=x=>amplitude*bell((x-location)/90)*fade;
      ctx.save();
      ctx.translate(136,cy);
      ctx.rotate(-.105);
      glow(ctx,424,0,557,153,'#883528',.47);
      // Uniform dilation of the exposed ring, then axial propagation.
      const ringLift=lift(0);
      const left=max(67,Math.floor(location/4)*4-188), right=min(width-margin,Math.ceil(location/4)*4+188);
      let x=-margin;
      function strip(end,swell){
        if(end<=x)return;
        const h=baseY*(1+swell);
        ctx.drawImage(img,(x+margin)*k,0,(end-x)*k,img.height,x,-h,end-x+.52,2*h);
        x=end;
      }
      strip(67,ringLift);
      strip(left,0);
      while(x<right){
        const u=min(1,(x-67)/58);
        const b=u*u*(3-2*u);
        const d=abs(x-location)<130?(amplitude>.15?2:4):8;
        strip(min(right,x+d),ringLift*(1-b)+lift(x+d/2)*b);
      }
      strip(width-margin,0);
      // The illuminated ridge marks local wall displacement, not blood flow.
      const rr=r(location)*(1+lift(location));
      ctx.translate(location,0);
      ctx.globalCompositeOperation='lighter';
      const a=.71*fade;
      glow(ctx,rr*.42,-rr*.36,124,rr*1.43,'#be4420',a*.53);
      glow(ctx,rr*.28,-rr*.82,86,rr*.49,'#cd692c',a*.73);
      glow(ctx,rr*.19,rr*.83,90,rr*.43,'#b4401c',a*.71);
      ctx.lineCap='round';
      for(const [lw,op] of [[44,.038],[34,.052],[24,.071],[15,.13],[7,.18],[2.5,.54]]){
        ctx.beginPath();
        const start=PI/2-.017*lw;
        for(let j=0;j<=54;j++){
          const phi=(2*j/54-1)*start, z=q*rr*cos(phi);
          const h=r(location+z)*(1+lift(location+z));
          ctx.lineTo(z,h*sin(phi)*.994);
        }
        ctx.lineWidth=lw;
        ctx.strokeStyle='rgba(249,178,121,'+a*op+')';
        ctx.stroke();
      }
      ctx.restore();
    }
    function draw(p=0) {
      if(!ctx) return;
      p=min(1,max(0,Number(p)||0));
      const target=min(1792,Math.round((canvas.clientWidth||W)*min(2,window.devicePixelRatio||1)));
      if(last<0||target!==canvas.width||canvas.height!==Math.round(target/1.32)) {
        canvas.width=target;
        canvas.height=Math.round(target/1.32);
        ctx.setTransform(target/W,0,0,target/W,0,0);
      } else if (last===p)return;
      last=p;
      ctx.fillStyle='#190d10';ctx.fillRect(0,0,W,H+1);
      paint(tubes[0],250,p,.90,.216);
      paint(tubes[1],568,p,.58,.073);
      const fog=ctx.createLinearGradient(0,0,W,0);
      for(const [t,c] of [[0,'#190d10'],[.069,'#190d1000'],[.56,'#190d1000'],[.81,'#190d102b'],[.91,'#190d1055'],[.99,'#190d10f8'],[1,'#190d10']])fog.addColorStop(t,c);
      ctx.fillStyle=fog;
      ctx.fillRect(0,0,W,H+1);
    }
    return {
      draw,
      destroy(){
        tubes.forEach(img=>{img.width=img.height=1;});
        tubes.length=0;
        ctx=null;
      }
    };
  };
})();
