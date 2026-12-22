'use strict';
// Normalized masks and repeatable textures shared by thumbnails, playback and exports.
const Motion=(()=>{
 const joins=[
  ['chalk','Tiza','Dibujo'],['chalkRing','Tiza circular','Dibujo'],['paper','Papel rasgado','Dibujo'],['ink','Mancha de tinta','Dibujo'],
  ['star','Estrella','Formas'],['heart','Corazón','Formas'],['iris','Círculo','Formas'],['diamond','Rombo','Formas'],['blinds','Persianas','Formas'],['tiles','Mosaico','Formas'],
  ['dissolve','Mezcla','Cámara'],['push','Empuje','Cámara'],['rise','Ascenso','Cámara'],['rush','Zoom rápido','Cámara'],['burn','Fuga de luz','Cámara'],['signal','Glitch','Cámara']
 ];
 const looks=[
  ['none','Original','Color'],['film','Cine cálido','Color'],['arctic','Noche azul','Color'],['mono','Plata','Color'],['sunset','Atardecer','Color'],
  ['vhs','VHS','Retro'],['flick','Película 8 mm','Retro'],['glitch','Glitch','Retro'],['pixel','Pixelado','Retro'],
  ['prism','Prisma','Luz'],['leak','Luz de cine','Luz'],['spark','Destellos','Luz'],['vignette','Viñeta','Luz'],
  ['drift','Zoom lento','Cámara'],['beat','Pulso','Cámara'],['shake','Cámara en mano','Cámara']
 ];
 const random=i=>{const n=Math.sin(i*84.13+1.344)*43758.5453;return n-Math.floor(n)};
 const tau=2*Math.PI;
 function glow(c,x,y,r,colors){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 function zoom(c,src,z,x=0,y=0){
  const w=c.canvas.width,h=c.canvas.height;
  c.drawImage(src,(1-z)*w/2+x,(1-z)*h/2+y,w*z,h*z)
 }
 function noise(c,src,t,amount){
  const w=c.canvas.width,h=c.canvas.height,seed=Math.floor(t*12)*24;
  for(let i=0;i<13;i++){
   const y=Math.floor(random(seed+i)*h),dy=Math.ceil(h*(.004+.071*random(seed+i+100))),d=Math.round((random(seed+i+33)-.5)*amount*w*.28);
   c.drawImage(src,0,y,w,dy,d,y,w,dy);
   if(i%3===1){c.fillStyle=i%2?'#25ffff5c':'#ff238549';c.fillRect(0,y,w,dy)}
  }
 }
 const scratch=document.createElement('canvas');
 function look(c,kind,amount,time,progress){
  if(!amount||!kind||kind==='none')return;
  const w=c.canvas.width,h=c.canvas.height,r=Math.hypot(w,h),small=Math.min(w,h);
  const a=amount,t=time;
  c.save();c.globalAlpha=a;
  if(kind==='film'||kind==='arctic'||kind==='mono'||kind==='sunset'||kind==='flick'){
   c.globalCompositeOperation=kind==='mono'||kind==='flick'?'saturation':'soft-light';
   const g=c.createLinearGradient(0,0,w*.25,h);
   const colors=kind==='film'?['#fcca8b','#185062']:kind==='arctic'?['#408aff','#10274d']:['#ffc544','#da3668'];
   g.addColorStop(0,colors[0]);g.addColorStop(1,colors[1]);
   c.fillStyle=kind==='mono'||kind==='flick'?'#888':g;c.fillRect(0,0,w,h);
   if(kind==='film'||kind==='flick'||kind==='arctic'){
    c.globalCompositeOperation='source-over';c.globalAlpha=a*(kind==='flick'?.12+.05*random(Math.floor(t*12)):.16);
    c.fillStyle=kind==='flick'?'#ffb85e':kind==='arctic'?'#071647':'#14474a';c.fillRect(0,0,w,h)
   }
  }
  if(kind==='vignette'||kind==='flick'||kind==='film'){
   c.globalCompositeOperation='source-over';c.globalAlpha=a*(kind==='film'?.55:1);
   glow(c,w/2,h/2,r*.52,['#05071700','#05071714','#030510de'])
  }
  if(kind==='flick'){
   const f=Math.floor(t*16);
   c.fillStyle='#fff8df';c.globalAlpha=a*.58;
   for(let i=0;i<42;i++){
    const k=f*42+i;
    c.fillRect(random(k)*w,random(k+74)*h,small*(.001+random(k+4)*.004),small*.003)
   }
   c.globalAlpha=a*.3;c.fillRect(w*(.18+.006*Math.sin(t*8)),0,Math.max(1,w*.001),h)
  }
  if(kind==='leak'||kind==='prism'){
   c.globalCompositeOperation='screen';
   const x=w*(.24+.26*Math.sin(t*1.7));
   if(kind==='leak')glow(c,x-w*.12,h*.83,r*.64,['#fff4ba','#f56b24b9','#cc224400']);
   else{
    glow(c,x,0,r*.51,['#5df3ff','#334ffe6b','#334ffe00']);
    glow(c,w-x,h,r*.51,['#ff84cc','#d630b571','#d630b500'])
   }
  }
  if(kind==='spark'){
   c.globalCompositeOperation='screen';
   for(let i=0;i<19;i++){
    const x=w*random(i),y=h*((100+random(i+50)-t*(.026+.032*random(i+70)))%1);
    const k=(.5+.5*Math.sin(3*t+i*2.4))**3,d=small*(.006+.022*k);
    c.globalAlpha=a*(.1+.9*k);
    glow(c,x,y,d*2.2,['#fff9de','#ffd57250','#ffdb9400']);
    c.fillStyle='#fffbe4';c.beginPath();
    for(let j=0;j<8;j++){const u=d*(j%2?.17:1);c.lineTo(x+u*Math.cos(j*tau/8),y+u*1.25*Math.sin(j*tau/8))}
    c.closePath();c.fill()
   }
  }
  if(kind==='vhs'||kind==='glitch'||kind==='pixel'||kind==='drift'||kind==='beat'||kind==='shake'){
   const pixel=kind==='pixel',scale=pixel?Math.min(1,54/small):1;
   const sw=Math.ceil(w*scale),sh=Math.ceil(h*scale);
   if(scratch.width!==sw||scratch.height!==sh){scratch.width=sw;scratch.height=sh}
   scratch.getContext('2d').drawImage(c.canvas,0,0,sw,sh);
   if(pixel){c.imageSmoothingEnabled=false;c.drawImage(scratch,0,0,w,h)}
   if(kind==='glitch')noise(c,scratch,t,a);
   if(kind==='vhs'){
    c.globalCompositeOperation='screen';c.globalAlpha=.22*a;c.drawImage(scratch,w*.008,0);
    c.globalCompositeOperation='source-over';c.fillStyle='#091741';c.globalAlpha=a*.46;
    const step=Math.max(3,h/145);for(let y=0;y<h;y+=step)c.fillRect(0,y,w,step*.38);
    c.fillStyle='#d4eeff';c.globalAlpha=a*.16;c.fillRect(0,h*((t*.32)%1),w,h*.048)
   }
   if(kind==='drift'||kind==='beat'||kind==='shake'){
    c.globalAlpha=1;
    if(kind==='drift')zoom(c,scratch,1+.32*a*progress);
    if(kind==='beat')zoom(c,scratch,1+.15*a*(.5-.5*Math.cos(t*4*Math.PI))**4);
    if(kind==='shake')zoom(c,scratch,1+.075*a,w*.025*a*Math.sin(t*13),h*.028*a*Math.sin(t*17+.4))
   }
  }
  c.restore()
 }
 function cutout(c,b,trace,accent=0){
  c.save();c.beginPath();trace();c.closePath();c.clip();zoom(c,b,1+.23*accent);c.restore();
  if(accent>0){
   c.save();c.globalAlpha=accent;
   const unit=Math.max(.7,Math.min(c.canvas.width,c.canvas.height)/260);
   c.lineJoin='round';c.strokeStyle='#14204066';c.lineWidth=unit*3;c.stroke();
   c.strokeStyle='#fffae5';c.lineWidth=unit*1.35;c.stroke();c.restore()
  }
 }
 function chalk(c,b,p,ring){
  const w=c.canvas.width,h=c.canvas.height,r=Math.hypot(w,h);
  const steps=w<200&&h<200?72:240,lines=7;
  // A dry, irregular leading edge. Fixed seeds prevent glitter when scrubbing.
  function point(i,jitter=0){
   const u=i/steps,theta=tau*u;
   const tooth=(random(i+247)-.5)*.039+(random(Math.floor(i/3))-.5)*.026;
   if(ring){
    const d=r*(p*.64-.052+tooth*.4+.013*Math.sin(theta*7)+jitter);
    return [w/2+Math.max(0,d)*Math.cos(theta),h/2+Math.max(0,d)*Math.sin(theta)]
   }
   const row=Math.min(lines-1,Math.floor(u*lines));
   return [w*((p*1.46-.23)+.145*Math.sin(u*lines*Math.PI)+tooth+jitter),u*h+Math.sin(row*3)*h*.002]
  }
  cutout(c,b,()=>{
   if(!ring)c.moveTo(0,0);
   for(let i=0;i<=steps;i++)c.lineTo(...point(i));
   if(!ring)c.lineTo(0,h)
  });
  c.lineJoin='round';c.lineCap='round';
  c.globalAlpha=Math.min(1,p*10,(1-p)*10);
  for(let k=0;k<5;k++){
   c.beginPath();
   for(let i=0;i<=steps;i++)c.lineTo(...point(i,(random(i*7+k)-.5)*.02));
   c.lineWidth=Math.max(.5,Math.min(w,h)*(.003+k*.0012));
   c.strokeStyle=k%2?'#fffce7b0':'#fbffff6e';c.stroke()
  }
  c.fillStyle='#fff8debe';
  for(let j=0;j<steps*2;j++){
   const [x,y]=point(j%steps,(random(j+60)-.44)*.096);
   const d=Math.max(.55,Math.min(w,h)*.006*random(j+346));
   c.fillRect(x,y,d*1.5,d)
  }
 }
 function mix(c,a,b,kind,p,sameSource=false){
  const w=c.canvas.width,h=c.canvas.height,r=Math.hypot(w,h);
  if(p<=0||p>=1){const src=p>=1?b:a;if(src!==c.canvas)c.drawImage(src,0,0);return}
  c.save();
  if(a!==c.canvas)c.drawImage(a,0,0);
  if(kind==='chalk'||kind==='chalkRing')chalk(c,b,p,kind==='chalkRing');
  else if(kind==='paper'){
   function edge(i){return w*(p*1.25-.12+.055*Math.sin(i/8)+.03*(random(i)-.5))}
   const trace=d=>{c.moveTo(0,0);for(let i=0;i<=92;i++)c.lineTo(edge(i)+d,i*h/92);c.lineTo(0,h)};
   c.beginPath();trace(.022*w);c.fillStyle='#f5e9d7';c.fill();
   cutout(c,b,()=>trace(0))
  }else if(kind==='iris'||kind==='ink'||kind==='heart'||kind==='star'||kind==='diamond'){
   cutout(c,b,()=>{
    const size=r*p*(kind==='heart'||kind==='star'?p:1);
    if(kind==='iris')c.arc(w/2,h/2,size*.51,0,tau);
    if(kind==='diamond'){c.moveTo(w/2,h/2-size*.72);c.lineTo(w/2+size*.72,h/2);c.lineTo(w/2,h/2+size*.72);c.lineTo(w/2-size*.72,h/2)}
    if(kind==='star')for(let i=0;i<10;i++){
     const angle=i*Math.PI/5-Math.PI/2+(p-.5)*.85,d=size*(i%2?.51:1.04);
     c.lineTo(w/2+d*Math.cos(angle),h/2+d*Math.sin(angle))
    }
    if(kind==='heart'){
     const x=w/2,y=h/2,d=size*1.06;
     c.moveTo(x,y+d*.94);
     c.bezierCurveTo(x-d*1.92,y-d*.42,x-d*.52,y-d*1.38,x,y-d*.56);
     c.bezierCurveTo(x+d*.52,y-d*1.38,x+d*1.92,y-d*.42,x,y+d*.94)
    }
    if(kind==='ink')for(let i=0;i<100;i++){
     const th=i*tau/100,d=size*(.696+.094*Math.sin(th*7)+.053*Math.cos(th*11)+.06*random(i));
     c.lineTo(w/2+d*Math.cos(th),h/2+d*Math.sin(th))
    }
   },sameSource?Math.sin(Math.PI*p):0)
  }else if(kind==='tiles'||kind==='blinds'){
   const nx=kind==='blinds'?9:Math.ceil(8*w/Math.max(w,h)),ny=kind==='blinds'?1:Math.ceil(8*h/Math.max(w,h));
   cutout(c,b,()=>{for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const u=clamp(p*1.64-.64*(ny===1?i/nx:random(i*10+j)),0,1);
    if(u)c.rect(i*w/nx,j*h/ny,u*w/nx+1,(ny===1?1:u)*h/ny+1)
   }},sameSource?Math.sin(Math.PI*p):0)
  }else if(kind==='push'||kind==='rise'){
   const dx=kind==='push'?Math.round(p*w):0,dy=kind==='rise'?Math.round(p*h):0;
   c.drawImage(a,-dx,-dy);c.drawImage(b,kind==='push'?w-dx:0,kind==='rise'?h-dy:0)
  }else{
   if(kind==='rush')zoom(c,a,1+.75*p);
   c.globalAlpha=p;zoom(c,b,kind==='rush'?1+.75*(1-p):1);c.globalAlpha=1;
   if(kind==='burn'){c.globalCompositeOperation='screen';c.globalAlpha=Math.sin(Math.PI*p);glow(c,w*p,h*.3,r*.88,['#fffef1','#ffac43e6','#e9211400'])}
   if(kind==='signal')noise(c,p>.5?b:a,p,Math.sin(Math.PI*p))
  }
  c.restore()
 }
 return {joins,looks,mix,look,reset(){scratch.width=scratch.height=1}}
})();
