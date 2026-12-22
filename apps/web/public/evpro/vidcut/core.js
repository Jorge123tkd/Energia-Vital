'use strict';
const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s)),clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),rnd=v=>Math.round(v*1000)/1000;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const paths={sparkle:'M10 3l2.3 6.7L19 12l-6.7 2.3L10 21l-2.3-6.7L1 12l6.7-2.3z M19 2v6m-3-3h6 M19 16v5m-2.5-2.5h5',join:'M3 5h7l7 14h4V5h-4l-7 14H3z',home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',image:'M3 4h18v16H3z M3 17l6-6 5 5 3-3 4 4 M16 8a1.5 1.5 0 1 0 0 .1',undo:'M9 5 3 10l6 5 M3 10h11a6 6 0 0 1 6 6v3',redo:'M15 5l6 5-6 5 M21 10H10a6 6 0 0 0-6 6v3',film:'M3 4h18v16H3zM8 4v16M16 4v16M3 9h5m8 0h5M3 15h5m8 0h5',text:'M4 8V4h16v4M12 4v16M8 20h8',cc:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M10 10a3 3 0 1 0 0 4M18 10a3 3 0 1 0 0 4',layers:'M2 7 12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',frame:'M3 5h18v14H3zM7 5v14M17 5v14',plus:'M12 5v14M5 12h14',minus:'M5 12h14',play:'M7 4 20 12 7 20Z',pause:'M8 5v14m8 0V5',prev:'M5 5v14M19 5 8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',start:'M5 5v14M19 5 8 12l11 7z',max:'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5',sound:'M3 9h4l6-5v16l-6-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',mute:'M3 9h4l6-5v16l-6-5H3zM17 10l5 5m0-5-5 5',download:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',folder:'M3 6V4h7l2 3h9v13H3zM3 10h18',scissors:'M9 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 8l12 12M9 16 21 4',trash:'M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7'};
function icon(k){return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="${k==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="${k==='pause'?3.5:1.75}" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`}
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
let serial=0,uid=()=>'i'+(++serial)+'_'+Date.now().toString(36);
const presets=[['16:9','YouTube · horizontal',16,9],['9:16','Shorts · Reels · Historias',9,16],['4:5','Instagram · Facebook',4,5],['1:1','Publicación cuadrada',1,1],['4:3','Horizontal clásico',4,3],['2:1','Panorámico',2,1]],effects=['Sin efecto','Fundido','Subir','Escritura','Rebote','Barrido','Deslizar','Pulso'],fonts=['Arial','Georgia','Impact','Verdana','Courier New','Trebuchet MS'];
const defaultStyle={color:'#ffffff',font:'Arial',size:12,x:.5,y:.42,bold:true,italic:false,outline:false,box:false,fx:1,speed:.5,opacity:100,behind:false,follow:false},capStyle={...defaultStyle,size:4.8,y:.84,box:true,fx:0};
const word=(text,start,end,style={})=>({id:uid(),text,start,end,...defaultStyle,...style}),clip=(src,a,b)=>({id:uid(),src,a,b});
const fresh=()=>({name:'Mi proyecto',description:'',resolution:720,fps:30,ratio:0,fit:'cover',panX:50,panY:50,bg:'#10151c',volume:85,library:[],clips:[],words:[],captions:[],narration:[],mask:{shape:'ellipse',points:[],keys:[]}});
const sample=()=>({...fresh(),name:'Horizontes',clips:[clip('scene',0,12)],words:[word('LIBRE',0,6,{size:28,color:'#fff5d8',behind:true,fx:2,speed:.7}),word('EXPLORA',6,12,{size:18,behind:true,fx:5})],captions:[word('Hay lugares que nos cambian.',.7,4.9,capStyle),word('Y caminos que empiezan hoy.',5.1,9.6,capStyle)]});
let state=fresh(),t=0,selected=null,tab='media',undo=[],redo=[],playing=false,exporting=false,active=null,drag=null,seekJob=0,toastTimeout,audio,master,out,run=0,bounds=[],lastVolume=85,drawShape=false,drawPoints=[],dirty=false;
const sources=new Map([['scene',{name:'Horizontes · Demo',duration:12,width:1920,height:1080}]]),canvas=$('screen'),ctx=canvas.getContext('2d',{alpha:false});
const layout=()=>presets[state.ratio],length=()=>durationOf(state),layers=()=>[...state.words,...state.captions],find=id=>[...state.clips,...layers(),...(state.narration||[])].find(q=>q.id===id),sel=()=>find(selected),isDemo=()=>state.clips.length&&state.clips.every(c=>c.src==='scene');
function durationOf(project){
 return rnd(project.clips.length?project.clips.reduce((n,c)=>n+c.b-c.a,0):project.narration.reduce((n,q)=>Math.max(n,q.end),0))
}
function locate(at=t){let offset=0;for(const c of state.clips){if(at<rnd(offset+c.b-c.a)||c===state.clips.at(-1))return {c,src:sources.get(c.src),offset,local:clamp(c.a+at-offset,c.a,c.b)};offset+=c.b-c.a}}
const stamp=v=>[Math.floor(v/60),Math.floor(v%60)].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(Math.floor((v+.00001)*100)%100).padStart(2,'0');
function notify(text){clearTimeout(toastTimeout);$('message').textContent=text;$('message').classList.add('on');toastTimeout=setTimeout(()=>$('message').classList.remove('on'),4300)}
function modal(title,body){const p=$('popup');p.innerHTML='<h2>'+esc(title)+'</h2>'+body;if(!p.open)p.showModal();return p}
$('popup').addEventListener('click',e=>{if(e.target.closest('[data-close]'))$('popup').close()});
function ask(title,body,action){modal(title,'<p>'+esc(body)+'</p><div class="line"><button data-close>Cancelar</button><button class="primary" id="confirm">Continuar</button></div>');$('confirm').onclick=()=>{$('popup').close();action()}}
function historyBtns(){$('undo').disabled=!undo.length;$('redo').disabled=!redo.length}
function snapshotHistory(){return {data:JSON.stringify(state),ids:libraryIDs(state)}}
function checkpoint(keepPending=false){undo.push(snapshotHistory());if(undo.length>60)undo.shift();redo=[];projectChanged();historyBtns();if(keepPending!==true&&undo.length===60)pruneAssets()}
function back(from,to){if(!from.length||exporting)return;pause();to.push(snapshotHistory());state=JSON.parse(from.pop().data);projectChanged();selected=sel()?.id||layers()[0]?.id||state.clips[0]?.id;refresh();seek(t)}
$('undo').onclick=()=>back(undo,redo);$('redo').onclick=()=>back(redo,undo);
function dims(res=720){let [,,x,y]=layout();return x>=y?[Math.round(res*x/y/2)*2,res]:[res,Math.round(res*y/x/2)*2]}
const compactDevice=()=>matchMedia('(max-width: 800px)').matches||navigator.deviceMemory<=4;
let autoResolution=0;
function sizePreview(){
 const res=+$('quality').value||autoResolution||(compactDevice()?360:720);
 const [w,h]=dims(res);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 $('quality').title='Vista previa de '+res+'p. La exportación mantiene su resolución y FPS.'
}
$('quality').onchange=()=>{if(!exporting){autoResolution=0;sizePreview();render()}};
function fitCanvas(){
 const [w,h]=dims(),box=$('surface'),f=Math.min((box.clientWidth-28)/w,box.clientHeight/h);
 canvas.style.width=Math.max(1,w*f)+'px';canvas.style.height=Math.max(1,h*f)+'px'
}
new ResizeObserver(fitCanvas).observe($('surface'));
function base(c,src,time,front=false){
 const w=c.canvas.width,h=c.canvas.height;c.save();
 if(!front){c.fillStyle=state.bg;c.fillRect(0,0,w,h)}
 if(src){
  const k=(state.fit==='cover'?Math.max:Math.min)(w/src.width,h/src.height);
  c.translate((w-src.width*k)*state.panX/100,(h-src.height*k)*state.panY/100);c.scale(k,k);
  if(src.frame||src.image)c.drawImage(src.frame||src.image,0,0,src.width,src.height);
  else if(src.video){if(src.video.readyState>=2)c.drawImage(src.video,0,0,src.width,src.height)}else Scene(c,time,front)
 }c.restore()
}
function maskAt(time){
 let k=state.mask.keys;if(!k.length)return {x:.5,y:.51,w:.24,h:.7};
 const i=k.findIndex(a=>a.t>=time);if(i<=0)return {...(i===0?k[0]:k.at(-1))};
 let a=k[i-1],b=k[i],r=(time-a.t)/(b.t-a.t);
 const m=Object.fromEntries(['x','y','w','h'].map(p=>[p,a[p]*(1-r)+b[p]*r]));
 if(state.mask.shape==='polygon'&&(a.points||b.points)){
  const start=a.points??state.mask.points,end=b.points??state.mask.points;
  m.points=start.map((p,j)=>({x:p.x*(1-r)+end[j].x*r,y:p.y*(1-r)+end[j].y*r}))
 }
 return m
}
function putKey(m){state.mask.keys=state.mask.keys.filter(k=>Math.abs(k.t-t)>.016);state.mask.keys.push({...m,t:rnd(t)});state.mask.keys.sort((a,b)=>a.t-b.t)}
function contour(c,m){
 const w=c.canvas.width,h=c.canvas.height;c.beginPath();
 if(state.mask.shape==='polygon'&&state.mask.points.length>=3){(m.points??state.mask.points).forEach(p=>c.lineTo((m.x+p.x*m.w)*w,(m.y+p.y*m.h)*h));c.closePath()}
 else c.ellipse(m.x*w,m.y*h,m.w*w/2,m.h*h/2,0,0,Math.PI*2)
}
function handles(m){
 const points=state.mask.shape==='polygon'?(m.points??state.mask.points).map(p=>({x:m.x+p.x*m.w,y:m.y+p.y*m.h})):[{x:m.x+m.w/2,y:m.y},{x:m.x,y:m.y+m.h/2}];
 return [{x:m.x,y:m.y},...points]
}
function origin(q,time){let x=q.x,y=q.y;if(q.follow){let m=maskAt(time),a=maskAt(q.start);x+=m.x-a.x;y+=m.y-a.y}return {x,y}}
function paint(c,q,time){
 const w=c.canvas.width,h=c.canvas.height,a=origin(q,time),size=Math.min(w,h)*q.size/100;
 const z=clamp((time-q.start)/Math.min(q.speed,Math.max(.04,q.end-q.start)),0,1),ease=1-(1-z)**3;
 let alpha=q.opacity/100,x=w*a.x,y=h*a.y,scale=1,str=q.text;
 switch(q.fx){
 case 1:alpha*=Math.min(ease,clamp((q.end-time)/Math.min(q.speed,.45),0,1));break;
 case 2:y+=(1-ease)*size*.9;alpha*=ease;break;
 case 3:str=Array.from(str).slice(0,Math.ceil(z*Array.from(str).length)).join('');break;
 case 4:scale=1+.35*Math.sin(z*9-1.57)*(1-z);break;
 case 6:x-=(1-ease)*w*.6;alpha*=ease;break;
 case 7:scale=1+.044*Math.sin((time-q.start)*6/q.speed);break;
 }
 c.save();c.globalAlpha=alpha;c.textAlign='center';c.textBaseline='middle';
 c.font=(q.italic?'italic ':'')+(q.bold?'900 ':'500 ')+size+'px "'+q.font+'",Arial,sans-serif';
 function wrap(s){
  let lines=[];
  for(const row of s.split('\n')){
   let str='';for(let part of row.split(' ')){let next=str?str+' '+part:part;if(str&&c.measureText(next).width>w*.92){lines.push(str);str=part}else str=next}lines.push(str)
  }return lines;
 }
 const full=wrap(q.text),lines=str===q.text?full:wrap(str);
 scale*=Math.min(1,w*.93/Math.max(1,...full.map(line=>c.measureText(line).width)),h*.95/(size*1.16*full.length));
 const tw=Math.max(size,...full.map(line=>c.measureText(line).width)),th=full.length*size*1.14;
 bounds.push({id:q.id,x,y,w:tw*scale,h:th*scale});
 c.translate(x,y);c.scale(scale,scale);
 if(q.fx===5){c.beginPath();c.rect(-tw*.62,-th*.7,tw*1.24*ease,th*1.4);c.clip()}
 c.lineJoin='round';
 lines.forEach((line,i)=>{
  const yy=(i-(lines.length-1)/2)*size*1.14,bw=c.measureText(line).width;
  if(q.box){c.fillStyle='rgba(5,12,18,.74)';c.beginPath();c.roundRect(-bw/2-size*.57,yy-size*.57,bw+size*1.14,size*1.14,size*.21);c.fill()}
  c.shadowColor='#051b2550';c.shadowBlur=size*.06;c.shadowOffsetY=size*.035;
  if(q.outline){c.lineWidth=size*.104;c.strokeStyle='#0c1016';c.strokeText(line,0,yy)}
  c.fillStyle=q.color;c.fillText(line,0,yy)
 });c.restore()
}
function paintClip(brush,pos,at,visible,m){
 const w=brush.canvas.width,h=brush.canvas.height;
 const keyed=(pos?.src?.video||pos?.src?.image)&&pos.c.key?.enabled;
 if(keyed){brush.fillStyle=state.bg;brush.fillRect(0,0,w,h)}
 else base(brush,pos?.src,pos?.local);
 for(const q of visible)if(q.behind)paint(brush,q,at);
 if(keyed)drawChroma(brush,pos.src,pos.c.key);
 else if((pos?.src?.video||pos?.src?.image)&&visible.some(q=>q.behind)){
  brush.save();contour(brush,m);brush.clip();base(brush,pos.src,pos.local,true);brush.restore()
 }else if(pos&&pos.c.src==='scene')base(brush,pos.src,pos.local,true);
 const look=pos?.c.look;
 if(look)Motion.look(brush,look.kind,look.amount/100,pos.local-pos.c.a,(pos.local-pos.c.a)/(pos.c.b-pos.c.a))
}
function render(){
 const pos=locate(),w=canvas.width,h=canvas.height,m=maskAt(t),visible=layers().filter(q=>q.start<=t&&t<q.end);
 bounds=[];
 paintClip(ctx,pos,t,visible,m);
 if(pos)drawClipTransition(ctx,pos,t);
 for(const q of visible)if(!q.behind)paint(ctx,q,t);
 if(tab==='matte'&&!playing&&!exporting&&!isDemo()&&pos){
  ctx.save();ctx.strokeStyle='#74ffcb';ctx.lineWidth=Math.max(w/330,2);ctx.fillStyle='#46f4ae26';
  if(drawShape){ctx.beginPath();drawPoints.forEach(p=>ctx.lineTo(p.x*w,p.y*h))}
  else contour(ctx,m);ctx.fill();ctx.stroke();
  for(const p of drawShape?drawPoints:handles(m)){ctx.beginPath();ctx.arc(p.x*w,p.y*h,w/108,0,7);ctx.fillStyle='#fcfffd';ctx.fill();ctx.stroke()}ctx.restore()
 }
 $('now').textContent=stamp(t);$('cursor').style.left='calc('+100*t/(length()||1)+'% - 1px)';
 if(playing){let x=$('trackBody').offsetWidth*t/(length()||1),s=$('scroller');if(x>s.scrollLeft+s.clientWidth||x<s.scrollLeft)s.scrollLeft=Math.max(0,x-50)}
}
