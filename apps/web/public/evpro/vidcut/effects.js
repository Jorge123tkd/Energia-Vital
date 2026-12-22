'use strict';
// One rendering path for the effect previews, timeline playback and export.
// Keep the original IDs and their rendering for existing projects.
const transitions=[['cut','Corte'],['black','Fundido negro'],['white','Fundido blanco'],['wipe','Cortina'],['slide','Desplazar'],['zoom','Zoom suave']].map(row=>[...row,'Clásicas']).concat(Motion.joins);
const blended=new Set(Motion.joins.map(row=>row[0])),lookKeys=new Set(Motion.looks.map(row=>row[0]));
const transitionKeys=new Set(transitions.map(([k])=>k));
const defaultKey=()=>({enabled:false,color:'#00ff00',threshold:28,softness:12});
function validateClipEffects(c,bad){
 if(c.transition!==undefined&&(!c.transition||!transitionKeys.has(c.transition.kind)||!Number.isFinite(c.transition.seconds)||c.transition.seconds<.15||c.transition.seconds>3))bad();
 if(c.look!==undefined&&(!c.look||!lookKeys.has(c.look.kind)||!Number.isFinite(c.look.amount)||c.look.amount<0||c.look.amount>100))bad();
 if(c.key!==undefined&&(!c.key||typeof c.key.enabled!=='boolean'||!/^#[\da-f]{6}$/i.test(c.key.color)||![c.key.threshold,c.key.softness].every(n=>Number.isFinite(n)&&n>=0&&n<=100)))bad();
}
const transitionBuffer=document.createElement('canvas');
function applyTransition(c,kind,amount,incoming){
 const a=clamp(amount,0,1),w=c.canvas.width,h=c.canvas.height;if(kind==='cut'||a<=0)return;
 c.save();
 if(kind==='black'||kind==='white'){
  c.fillStyle=kind==='white'?'white':'black';c.globalAlpha=a;c.fillRect(0,0,w,h)
 }else if(kind==='wipe'){
  c.fillStyle='#080b10';c.fillRect(incoming?0:w*(1-a),0,w*a,h)
 }else{
  if(transitionBuffer.width!==w||transitionBuffer.height!==h){transitionBuffer.width=w;transitionBuffer.height=h}
  const b=transitionBuffer.getContext('2d');b.clearRect(0,0,w,h);b.drawImage(c.canvas,0,0);
  c.fillStyle='#080b10';c.fillRect(0,0,w,h);
  if(kind==='slide')c.drawImage(transitionBuffer,(incoming?1:-1)*w*a,0);
  else{const z=1+a*.36;c.globalAlpha=1-a;c.drawImage(transitionBuffer,w*(1-z)/2,h*(1-z)/2,w*z,h*z)}
 }
 c.restore()
}
// Keep the project and its soundtrack at their original duration. The other side
// supplies its nearest boundary frame, never a seek on the playing video.
const edgeFrames=new Map(),layerCanvas=document.createElement('canvas');
function forgetEdges(){
 edgeFrames.clear();Motion.reset();
 transitionBuffer.width=layerCanvas.width=1;transitionBuffer.height=layerCanvas.height=1
}
function otherSide(clip,entering){
 const src=sources.get(clip.src),time=entering?Math.max(clip.a,clip.b-.012):clip.a;
 const original=exporting&&src.image&&src.image.width!==src.width;
 const key=src.video||original?[clip.id,clip.src,time,canvas.width,canvas.height,exporting].join('/'):'';
 return {clip,src,time,key}
}
async function edgeImage(side,w,h){
 const {src,time}=side;
 let frame;
 try{
  if(src.image){
   frame=new Image();frame.src=URL.createObjectURL(src.file);await frame.decode()
  }else{
   frame=document.createElement('video');frame.playsInline=true;frame.muted=true;frame.preload='auto';
   const loaded=eventOnce(frame,'loadeddata');frame.src=src.url;await loaded;
   const to=Math.min(time,Math.max(0,src.duration-.012));
   if(Math.abs(frame.currentTime-to)>.001||frame.seeking){
    const ready=eventOnce(frame,'seeked');frame.currentTime=to;await ready
   }
  }
  const scale=Math.min(1,Math.max(w,h)/Math.max(src.width,src.height));
  const result=document.createElement('canvas');
  result.width=Math.max(1,Math.round(src.width*scale));result.height=Math.max(1,Math.round(src.height*scale));
  result.getContext('2d').drawImage(frame,0,0,result.width,result.height);
  return result
 }finally{
  if(src.image&&frame)URL.revokeObjectURL(frame.src);
  else if(frame){frame.removeAttribute('src');frame.load()}
 }
}
let edgeQueue=Promise.resolve();
function warmEdge(side){
 if(!side.key)return;
 let item=edgeFrames.get(side.key);
 if(item){edgeFrames.delete(side.key);edgeFrames.set(side.key,item);return item.pending}
 item={};edgeFrames.set(side.key,item);
 if(edgeFrames.size>2)edgeFrames.delete(edgeFrames.keys().next().value);
 const w=canvas.width,h=canvas.height;
 item.pending=edgeQueue.then(async()=>{
  if(edgeFrames.get(side.key)!==item)return;
  try{item.frame=await edgeImage(side,w,h)}
  catch{
   if(edgeFrames.get(side.key)===item)edgeFrames.delete(side.key);
   throw Error('No se pudo leer el extremo de '+side.src.name+'. Comprueba el original o elige un fundido.')
  }
 });
 edgeQueue=item.pending.catch(()=>{});
 return item.pending
}
function joinAt(pos,at){
 if(!pos)return;
 const i=state.clips.indexOf(pos.c),duration=pos.c.b-pos.c.a;
 const elapsed=at-pos.offset;
 for(const entering of [true,false]){
  const other=state.clips[i+(entering?-1:1)],tr=(entering?other:pos.c)?.transition;
  if(!other||!tr||tr.kind==='cut')continue;
  const half=Math.min(tr.seconds/2,duration/2,(other.b-other.a)/2),distance=entering?elapsed:duration-elapsed;
  if(distance<half){
   const u=clamp(distance/half,0,1);
   return {entering,tr,other,u,side:blended.has(tr.kind)?otherSide(other,entering):null}
  }
 }
}
function warmAt(at){
 const side=joinAt(locate(at),at)?.side;
 if(side?.key&&!edgeFrames.get(side.key)?.frame)return warmEdge(side)
}
function warmCut(pos){
 const next=state.clips[state.clips.indexOf(pos.c)+1];
 if(!next||!blended.has(pos.c.transition?.kind))return;
 // Keep the incoming edge until the first half has finished.
 return warmEdge(otherSide(next,false))
}
function drawClipTransition(c,pos,at){
 const join=joinAt(pos,at);if(!join)return;
 const {entering,tr,side,u}=join;
 if(!side){applyTransition(c,tr.kind,1-u*u*(3-2*u),entering);return}
 const image=side.key&&edgeFrames.get(side.key)?.frame;
 if(side.key&&!image)return;
 const w=c.canvas.width,h=c.canvas.height;
 for(const buf of [transitionBuffer,layerCanvas])if(buf.width!==w||buf.height!==h){buf.width=w;buf.height=h}
 const b=layerCanvas.getContext('2d'),q=side.clip;
 const src=image?{...side.src,frame:image}:side.src;
 const prior=bounds;bounds=[];
 try{paintClip(b,{src,c:q,local:side.time},at,layers().filter(x=>x.behind&&x.start<=at&&x.end>at),maskAt(at))}
 finally{bounds=prior}
 const phase=.5+(entering?1:-1)*u*.5,p=phase*phase*(3-2*phase);
 const current=transitionBuffer.getContext('2d');current.drawImage(c.canvas,0,0);
 Motion.mix(c,entering?layerCanvas:transitionBuffer,entering?transitionBuffer:layerCanvas,tr.kind,p,q.src===pos.c.src)
}
const chromaCanvas=document.createElement('canvas'),chromaContext=chromaCanvas.getContext('2d',{willReadFrequently:true});
function drawChroma(c,src,key){
 if(!src.frame&&!src.image&&src.video.readyState<2)return;
 const w=c.canvas.width,h=c.canvas.height,scale=Math.min(1,(exporting?960:540)/Math.max(w,h)),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
 if(chromaCanvas.width!==cw||chromaCanvas.height!==ch){chromaCanvas.width=cw;chromaCanvas.height=ch}
 const b=chromaContext,k=(state.fit==='cover'?Math.max:Math.min)(cw/src.width,ch/src.height);
 b.clearRect(0,0,cw,ch);b.drawImage(src.frame||src.image||src.video,(cw-src.width*k)*state.panX/100,(ch-src.height*k)*state.panY/100,src.width*k,src.height*k);
 const data=b.getImageData(0,0,cw,ch),p=data.data,target=key.color.slice(1).match(/../g).map(s=>parseInt(s,16)),limit=key.threshold*4.4167,fade=Math.max(.001,key.softness*4.4167);
 const low=limit*limit,high=(limit+fade)**2;
 for(let i=0;i<p.length;i+=4){
  if(!p[i+3])continue;
  const d=(p[i]-target[0])**2+(p[i+1]-target[1])**2+(p[i+2]-target[2])**2;
  if(d<=low)p[i+3]=0;
  else if(d<high)p[i+3]=Math.round(p[i+3]*(Math.sqrt(d)-limit)/fade)
 }
 b.putImageData(data,0,0);c.drawImage(chromaCanvas,0,0,w,h)
}
let effectClipId='',previewJob=0;
function sampleLandscape(night){
 const image=document.createElement('canvas');image.width=160;image.height=90;
 const c=image.getContext('2d'),sky=c.createLinearGradient(0,0,0,90);
 const colors=night?['#11204c','#8465ae','#ffa19d','#4f2e6c']:['#227d98','#8ac7ba','#ffde82','#1f6679'];
 colors.forEach((k,i)=>sky.addColorStop(i/3,k));c.fillStyle=sky;c.fillRect(0,0,160,90);
 c.fillStyle=night?'#fceef4':'#fff5b5';
 c.beginPath();c.arc(night?115:45,night?29:35,13,0,Math.PI*2);c.fill();
 if(night)for(let i=1;i<29;i++)c.fillRect(i*71%159,i*13%39,.9,.9);
 for(let n=0;n<3;n++){
  c.fillStyle=(night?['#7b4d86','#432f6a','#211a3d']:['#48868e','#236579','#0a384e'])[n];
  c.beginPath();c.moveTo(0,90);
  for(let x=0;x<=160;x+=2)c.lineTo(x,52+n*13+Math.sin(x*.047+4*n+(night?2:0))*12+Math.sin(x*.16+n)*3+Math.sin(x*2)*1.2);
  c.lineTo(160,90);c.fill()
 }
 return image
}
const posters=[sampleLandscape(false),sampleLandscape(true)];
function transitionPreview(c,kind,phase){
 const u=clamp((phase-.15)/.7,0,1),p=u*u*(3-2*u);
 if(blended.has(kind))Motion.mix(c,...posters,kind,p);
 else{
  c.drawImage(posters[+(p>=.5)],0,0);
  applyTransition(c,kind,1-Math.abs(p-.5)*2,p>=.5)
 }
}
function startEffectPreviews(){
 if(previewJob)return;
 const epoch=performance.now();let next=0;
 function tick(now){
  if(now<next||playing||exporting||drag||scrub||document.hidden){previewJob=requestAnimationFrame(tick);return}
  next=now+100;
  const nodes=all('canvas[data-demo-transition],canvas[data-demo-look],canvas[data-demo-text]').filter(n=>n.offsetParent!==null);
  if(!nodes.length){previewJob=0;return}
  const area=$('pane').getBoundingClientRect();
  for(const n of nodes){
   const rect=n.getBoundingClientRect();if(rect.bottom<area.top||rect.top>area.bottom)continue;
   const c=n.getContext('2d'),phase=((now-epoch)/2150)%1;
   if(n.dataset.demoTransition)transitionPreview(c,n.dataset.demoTransition,phase);
   else if(n.dataset.demoLook){
    c.drawImage(posters[0],0,0);Motion.look(c,n.dataset.demoLook,1,phase*2,phase)
   }else{
    c.fillStyle='#24363e';c.fillRect(0,0,n.width,n.height);
    const saved=bounds;bounds=[];
    paint(c,{...defaultStyle,text:'Texto',size:35,fx:+n.dataset.demoText,start:0,end:2,speed:.7,x:.5,y:.5},phase*2);
    bounds=saved
   }
  }
  previewJob=requestAnimationFrame(tick)
 }previewJob=requestAnimationFrame(tick)
}
function mountTextPreviews(q){
 const host=$('textPreviews');if(!host)return;
 host.innerHTML=effects.map((effect,i)=>'<button type="button" data-style="'+i+'" class="'+(q.fx===i?'active':'')+'"><canvas width="128" height="72" data-demo-text="'+i+'"></canvas>'+esc(effect)+'</button>').join('');
 host.parentElement.ontoggle=()=>{if(host.parentElement.open)startEffectPreviews()};
 all('[data-style]').forEach(b=>b.onclick=()=>{checkpoint();q.fx=+b.dataset.style;$('fx').value=q.fx;all('[data-style]').forEach(a=>a.classList.toggle('active',a===b));seek(q.start).then(()=>render())});
}
function gallery(video,kind){
 const data=video?Motion.looks:[...Motion.joins,...transitions.filter(x=>!blended.has(x[0]))],attr=video?'look':'transition';
 const groups=['Todas',...new Set(data.map(x=>x[2]))];
 return '<div class="fxGroups">'+groups.map((label,i)=>'<button type="button" data-group="'+label+'" aria-pressed="'+(!i)+'">'+label+'</button>').join('')+'</div>'+
 '<div class="previewGrid fxGallery">'+data.map(([key,label,group])=>'<button type="button" data-'+attr+'="'+key+'" data-family="'+group+'" aria-pressed="'+(key===kind)+'"><canvas width="160" height="90" data-demo-'+attr+'="'+key+'"></canvas>'+label+'</button>').join('')+'</div>'
}
function bindGallery(attr,choose){
 const tiles=all('.fxGallery button');
 for(const b of all('.fxGroups button'))b.onclick=()=>{
  for(const f of all('.fxGroups button'))f.setAttribute('aria-pressed',String(b===f));
  for(const tile of tiles)tile.hidden=b.dataset.group!=='Todas'&&tile.dataset.family!==b.dataset.group;
  startEffectPreviews()
 };
 function mark(key){
  for(const tile of tiles)tile.setAttribute('aria-pressed',String(tile.dataset[attr]===key))
 }
 for(const tile of tiles)tile.onclick=()=>{if(choose(tile.dataset[attr])!==false)mark(tile.dataset[attr])};
 return mark
}
function transitionPanel(ui,clip){
 const list=state.clips,single=list.length===1,i=single?0:Math.min(list.indexOf(clip),list.length-2);
 const left=list[i],right=list[i+1],join=offsetOf(left)+left.b-left.a;
 let kind=right&&left.transition?.kind||'cut';
 const title=()=>transitions.find(row=>row[0]===kind)[1];
 const options=list.slice(0,-1).map((q,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+esc((j+1)+' → '+(j+2)+' · '+sources.get(q.src).name+' → '+sources.get(list[j+1].src).name)+'</option>').join('');
 ui.innerHTML=(single?'<p class="fxHelp">Elige un estilo y divide el clip o añade otro medio para unirlos.</p><div class="fxActions"><button id="splitForTransition" class="primary">Dividir clip</button><button id="nextForTransition">Añadir medio</button></div>':
 '<select aria-label="Entre clips" id="transitionPair">'+options+'</select>')+
 '<div class="fxValues"><strong id="joinName">'+title()+'</strong><input aria-label="Duración en segundos" type="number" id="transitionTime" min=".15" max="3" step=".05" value="'+(right&&left.transition?.seconds||.6)+'"> s</div>'+
 (single?'':'<div class="fxActions"><button id="previewTransition">▶ Ver unión</button><button id="removeTransition">Quitar</button></div>')+gallery(false,kind);
 const time=$('transitionTime');
 function duration(){
  const seconds=Number(time.value);
  if(!Number.isFinite(seconds)||seconds<.15||seconds>3){time.value=left.transition?.seconds??.6;notify('Elige entre 0,15 y 3 segundos.');return}
  return seconds
 }
 function apply(key){
  const seconds=duration();if(!seconds)return false;
  kind=key;$('joinName').textContent=title();
  if(single){$('splitForTransition').textContent=key==='cut'?'Dividir clip':'Dividir y aplicar';return}
  pause();checkpoint();left.transition={kind,seconds};tracks();
  void seek(join);
  $('removeTransition').disabled=key==='cut';
  notify(title()+' · '+(i+1)+' → '+(i+2))
 }
 const mark=bindGallery('transition',apply);
 time.onchange=()=>apply(kind);
 if(single){
  $('nextForTransition').onclick=()=>$('pick').click();
  $('splitForTransition').onclick=async()=>{
   const seconds=duration();if(!seconds)return;
   if(left.b-left.a<=.102)return notify('El clip es demasiado corto para dividirlo.');
   pause();selected=left.id;
   if(t<=.05||t>=length()-.05)await seek(length()/2);
   if(state.clips[0]!==left||atHome()||state.clips.length!==1)return;
   split();if(state.clips.length!==2)return;
   if(kind!=='cut')left.transition={kind,seconds};
   selected=left.id;selectTab('effects');void seek(t)
  };
  return
 }
 $('transitionPair').onchange=e=>{
  const q=list[+e.target.value];effectClipId=selected=q.id;pause();panelEffects();tracks();void seek(offsetOf(q)+q.b-q.a)
 };
 $('removeTransition').disabled=kind==='cut';
 $('removeTransition').onclick=()=>{if(apply('cut')!==false)mark('cut')};
 $('previewTransition').onclick=async()=>{
  pause();
  const pad=Math.min((left.transition?.seconds||.6)/2,(left.b-left.a)/2,(right.b-right.a)/2)+.45;
  await seek(Math.max(offsetOf(left),join-pad));
  if(!atHome()&&state.clips[i]===left&&tab==='effects')void play(null,Math.min(join+pad,join+right.b-right.a))
 }
}
function videoPanel(ui,c){
 const src=sources.get(c.src),key=c.key??defaultKey();
 let kind=c.look?.kind||'none';
 const title=()=>Motion.looks.find(row=>row[0]===kind)[1];
 ui.innerHTML='<select aria-label="Clip de video o imagen" id="effectClip">'+state.clips.map((q,n)=>'<option value="'+q.id+'" '+(q===c?'selected':'')+'>'+esc((n+1)+' · '+sources.get(q.src).name)+'</option>').join('')+'</select>'+
 '<div class="fxValues"><strong id="lookTitle">'+title()+'</strong><button id="resetLook">Quitar</button></div>'+
 '<label class="fxRange">Intensidad<input type="range" id="lookAmount" min="0" max="100" value="'+(c.look?.amount??80)+'"><output id="lookValue"></output></label>'+
 (src.video||src.image?'<details id="chromaTools"><summary>Eliminar fondo por color · Croma</summary><label><input type="checkbox" id="chromaEnabled" '+(key.enabled?'checked':'')+'> Activar croma</label><label>Color que desaparece<input type="color" id="chromaColor" value="'+key.color+'"></label><label>Tolerancia<input type="range" id="chromaThreshold" min="0" max="100" value="'+key.threshold+'"></label><label>Suavidad del borde<input type="range" id="chromaSoftness" min="0" max="100" value="'+key.softness+'"></label><p>Usa un fondo uniforme. Se verá el color del lienzo y los textos marcados Detrás.</p></details>':'')+gallery(true,kind);
 $('effectClip').onchange=e=>{effectClipId=selected=e.target.value;const q=state.clips.find(q=>q.id===effectClipId);pause();void seek(offsetOf(q)+(q.b-q.a)/2);panelEffects();tracks()};
 const amount=$('lookAmount');
 function update(){
  $('lookTitle').textContent=title();$('lookValue').textContent=amount.value+'%';
  $('resetLook').disabled=amount.disabled=kind==='none'
 }
 function choose(key){
  pause();checkpoint();kind=key;
  if(kind==='none')delete c.look;
  else{if(+amount.value===0)amount.value=80;c.look={kind,amount:+amount.value}}
  const start=offsetOf(c),duration=c.b-c.a;
  if(t<=start+.01||t>=start+duration-.01||locate()?.c!==c||joinAt(locate(),t))void seek(start+duration*.5);
  else render();
  update();tracks()
 }
 const mark=bindGallery('look',choose);
 $('resetLook').onclick=()=>{choose('none');mark('none')};
 let moving=false;
 amount.oninput=()=>{
  if(!moving){pause();checkpoint();moving=true}
  c.look={kind,amount:+amount.value};update();render()
 };
 amount.onchange=amount.onblur=()=>{moving=false};
 update();
 if(src.video||src.image){
  const edit=(k,value)=>{c.key={...defaultKey(),...c.key,[k]:value};render()};
  $('chromaEnabled').onchange=e=>{pause();checkpoint();edit('enabled',e.target.checked)};
  for(const [id,k] of [['chromaColor','color'],['chromaThreshold','threshold'],['chromaSoftness','softness']]){
   const input=$(id);input.addEventListener('pointerdown',()=>{pause();checkpoint()});input.addEventListener('keydown',e=>{if(!e.repeat){pause();checkpoint()}});
   input.oninput=e=>edit(k,k==='color'?e.target.value:Number(e.target.value))
  }
 }
}
function panelEffects(){
 const ui=$('effectsUI'),video=tab==='videoFx';
 ui.previousElementSibling.textContent=video?'Efectos de video':'Transiciones';
 const c=state.clips.find(q=>q.id===effectClipId)||state.clips.find(q=>q.id===selected)||locate()?.c;
 if(!c){ui.innerHTML='<p>Importa una imagen o un video primero.</p><button class="primary wide" id="effectImport">Importar multimedia</button>';$('effectImport').onclick=()=>$('pick').click();return}
 effectClipId=c.id;
 if(video)videoPanel(ui,c);else transitionPanel(ui,c);
 startEffectPreviews()
}
