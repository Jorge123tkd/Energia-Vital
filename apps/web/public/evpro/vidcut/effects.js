'use strict';
// One rendering path for the effect previews, timeline playback and export.
// Transitions are two-sided dips through a neutral color; no overlap or retiming.
const transitions=[['cut','Corte'],['black','Fundido negro'],['white','Fundido blanco'],['wipe','Cortina'],['slide','Desplazar'],['zoom','Zoom suave']];
const transitionKeys=new Set(transitions.map(([k])=>k));
const defaultKey=()=>({enabled:false,color:'#00ff00',threshold:28,softness:12});
function validateClipEffects(c,bad){
 if(c.transition!==undefined&&(!c.transition||!transitionKeys.has(c.transition.kind)||!Number.isFinite(c.transition.seconds)||c.transition.seconds<.15||c.transition.seconds>3))bad();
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
function drawClipTransition(c,pos,at){
 const i=state.clips.indexOf(pos.c),previous=state.clips[i-1],next=state.clips[i+1],duration=pos.c.b-pos.c.a;
 const elapsed=at-pos.offset,remaining=duration-elapsed;
 for(const [tr,other,distance,incoming] of [[previous?.transition,previous,elapsed,true],[pos.c.transition,next,remaining,false]]){
  if(!other||!tr||tr.kind==='cut')continue;
  const half=Math.min(tr.seconds/2,duration/2,(other.b-other.a)/2);
  if(distance<half){const a=1-clamp(distance/half,0,1);applyTransition(c,tr.kind,a*a*(3-2*a),incoming)}
 }
}
const chromaCanvas=document.createElement('canvas'),chromaContext=chromaCanvas.getContext('2d',{willReadFrequently:true});
function drawChroma(c,src,key){
 if(!src.frame&&!src.image&&src.video.readyState<2)return;
 const w=c.canvas.width,h=c.canvas.height,scale=Math.min(1,960/Math.max(w,h)),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
 if(chromaCanvas.width!==cw||chromaCanvas.height!==ch){chromaCanvas.width=cw;chromaCanvas.height=ch}
 const b=chromaContext,k=(state.fit==='cover'?Math.max:Math.min)(cw/src.width,ch/src.height);
 b.clearRect(0,0,cw,ch);b.drawImage(src.frame||src.image||src.video,(cw-src.width*k)*state.panX/100,(ch-src.height*k)*state.panY/100,src.width*k,src.height*k);
 const data=b.getImageData(0,0,cw,ch),p=data.data,target=key.color.slice(1).match(/../g).map(s=>parseInt(s,16)),limit=key.threshold*4.4167,fade=Math.max(.001,key.softness*4.4167);
 for(let i=0;i<p.length;i+=4){
  if(!p[i+3])continue;
  const d=Math.hypot(p[i]-target[0],p[i+1]-target[1],p[i+2]-target[2]);
  p[i+3]=Math.round(p[i+3]*clamp((d-limit)/fade,0,1))
 }
 b.putImageData(data,0,0);c.drawImage(chromaCanvas,0,0,w,h)
}
let effectClipId='';
function transitionPreview(c,kind,phase){
 const w=c.canvas.width,h=c.canvas.height,incoming=phase>=.5;
 c.fillStyle=incoming?'#154f48':'#3b315e';c.fillRect(0,0,w,h);
 c.fillStyle=incoming?'#a7ebc5':'#e6b98c';c.beginPath();c.arc(w*(incoming?.68:.32),h*.35,h*.16,0,Math.PI*2);c.fill();
 c.fillStyle=incoming?'#247c72':'#775795';c.beginPath();c.moveTo(0,h);c.lineTo(w*.35,h*.3);c.lineTo(w*.65,h*.77);c.lineTo(w*.88,h*.43);c.lineTo(w,h*.64);c.lineTo(w,h);c.fill();
 c.fillStyle='#fff';c.textAlign='center';c.font='bold 22px sans-serif';c.fillText(incoming?'B':'A',w/2,h*.84);
 applyTransition(c,kind,Math.max(0,1-Math.abs(phase-.5)*4),incoming)
}
let previewJob=0;
function startEffectPreviews(){
 if(previewJob)return;
 const epoch=performance.now();
 function tick(now){
  const nodes=all('canvas[data-demo-transition],canvas[data-demo-text]').filter(n=>n.offsetParent!==null);
  if(!nodes.length){previewJob=0;return}
  if(!playing&&!exporting)for(const n of nodes){
   const c=n.getContext('2d'),phase=((now-epoch)/2000)%1;
   if(n.dataset.demoTransition)transitionPreview(c,n.dataset.demoTransition,phase);
   else{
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
function panelEffects(){
 const ui=$('effectsUI');
 const c=state.clips.find(c=>c.id===effectClipId)||state.clips.find(c=>c.id===selected)||locate()?.c;
 if(!c){ui.innerHTML='<p>Importa una imagen o un video primero.</p>';return}
 effectClipId=c.id;const src=sources.get(c.src),i=state.clips.indexOf(c),next=state.clips[i+1],tr=c.transition??{kind:'cut',seconds:.6},key=c.key??defaultKey();
 ui.innerHTML='<label>Clip<select id="effectClip">'+state.clips.map((q,n)=>'<option value="'+q.id+'" '+(q===c?'selected':'')+'>'+esc((n+1)+' · '+sources.get(q.src).name)+'</option>').join('')+'</select></label>'+
 '<h3>Transición al clip siguiente</h3><div class="previewGrid">'+transitions.map(([k,n])=>'<button type="button" data-transition="'+k+'" class="'+(tr.kind===k?'active':'')+'" '+(!next?'disabled':'')+'><canvas width="128" height="72" data-demo-transition="'+k+'"></canvas>'+esc(n)+'</button>').join('')+'</div>'+
 (next?'<label>Duración · segundos<input type="number" id="transitionTime" min=".15" max="3" step=".05" value="'+tr.seconds+'"></label><button id="previewTransition" class="wide">▶ Ver transición en el montaje</button>':'<p>Añade o divide un clip para utilizar la transición.</p>')+
 '<h3>Eliminar fondo por color</h3>'+(src.video||src.image?'<label><input type="checkbox" id="chromaEnabled" '+(key.enabled?'checked':'')+'> Activar croma</label><label>Color que desaparece<input type="color" id="chromaColor" value="'+key.color+'"></label><label>Tolerancia<input type="range" id="chromaThreshold" min="0" max="100" value="'+key.threshold+'"></label><label>Suavidad del borde<input type="range" id="chromaSoftness" min="0" max="100" value="'+key.softness+'"></label><p>Utiliza un fondo uniforme. El color de Lienzo quedará detrás; los textos marcados Detrás se muestran entre el fondo y la persona. El croma no es segmentación por IA.</p>':'<p>Importa una imagen o un video para eliminar un fondo por color.</p>');
 $('effectClip').onchange=e=>{effectClipId=e.target.value;const q=state.clips.find(q=>q.id===effectClipId);pause();void seek(offsetOf(q));panelEffects()};
 all('[data-transition]').forEach(b=>b.onclick=()=>{pause();checkpoint();c.transition={...tr,kind:b.dataset.transition};panelEffects();render()});
 if(next){
  $('transitionTime').onchange=e=>{const seconds=Number(e.target.value);if(!Number.isFinite(seconds)||seconds<.15||seconds>3){e.target.value=tr.seconds;return}pause();checkpoint();c.transition={...tr,seconds};panelEffects()};
  $('previewTransition').onclick=async()=>{pause();await seek(Math.max(offsetOf(c),offsetOf(c)+c.b-c.a-Math.max(.5,tr.seconds/2)));void play()}
 }
 if(src.video||src.image){
  const edit=(k,value)=>{c.key={...defaultKey(),...c.key,[k]:value};render()};
  $('chromaEnabled').onchange=e=>{pause();checkpoint();edit('enabled',e.target.checked)};
  for(const [id,k] of [['chromaColor','color'],['chromaThreshold','threshold'],['chromaSoftness','softness']]){
   const input=$(id);input.addEventListener('pointerdown',()=>{pause();checkpoint()});input.addEventListener('keydown',e=>{if(!e.repeat){pause();checkpoint()}});
   input.oninput=e=>edit(k,k==='color'?e.target.value:Number(e.target.value))
  }
 }
 startEffectPreviews()
}
