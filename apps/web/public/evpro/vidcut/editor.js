function thumb(src,at=1){
 const b=document.createElement('canvas');b.width=160;b.height=90;const c=b.getContext('2d');
 if(src.image)c.drawImage(src.image,0,0,160,90);
 else if(src.video){if(src.video.readyState<2)return;c.drawImage(src.video,0,0,160,90)}
 else{c.scale(1/12,1/12);Scene(c,at,false);Scene(c,at,true)}
 src.thumb=b.toDataURL('image/jpeg',.69)
}
thumb(sources.get('scene'));
const eventOnce=(v,k,timeout=10000)=>new Promise((resolve,reject)=>{
 const done=()=>{clearTimeout(timer);v.removeEventListener('emptied',fail);v.removeEventListener(k,ok);v.removeEventListener('error',fail)},ok=()=>{done();resolve()},fail=()=>{done();reject(Error('El navegador no pudo leer este video. Prueba con MP4 o WebM.'))},timer=setTimeout(fail,timeout);
 v.addEventListener(k,ok);v.addEventListener('error',fail);if(v.readyState>0)v.addEventListener('emptied',fail)
});
// Keep only the two most recently used video elements attached to media.
// Object URLs stay valid for undo, frame extraction and export.
const warmVideos=new Set();
function parkVideo(v){
 warmVideos.delete(v);
 warming.delete(v);v.pause();v.removeAttribute('src');v.load()
}
function keepVideo(v){
 warmVideos.delete(v);warmVideos.add(v);
 while(warmVideos.size>2){
  const cold=[...warmVideos].find(x=>x!==v&&x!==active?.video);
  parkVideo(cold)
 }
}
const warming=new WeakMap();
function prepareVideo(src){
 const v=src.video;
 keepVideo(v);
 if(warming.has(v))return warming.get(v);
 if(v.hasAttribute('src'))return null;
 const pending=eventOnce(v,'loadeddata').finally(()=>{if(warming.get(v)===pending)warming.delete(v)});
 warming.set(v,pending);v.preload='auto';
 if(!v.hasAttribute('src'))v.src=src.url;
 return pending
}
async function source(file){
 const v=document.createElement('video');v.playsInline=true;v.preload='auto';v.disablePictureInPicture=true;v.muted=true;
 const url=URL.createObjectURL(file);
 try{
  const loaded=eventOnce(v,'loadedmetadata');v.src=url;await loaded;
  if(!Number.isFinite(v.duration)){v.currentTime=1e8;await eventOnce(v,'seeked');v.currentTime=0;await eventOnce(v,'seeked')}
  if(!(v.duration>.04&&v.duration<=14400&&v.videoWidth&&v.videoHeight))throw Error('Duración o dimensiones incompatibles.');
  if(v.readyState<2)await eventOnce(v,'loadeddata');
  const src={kind:'video',file,video:v,url,name:file.name,size:file.size,width:v.videoWidth,height:v.videoHeight,duration:v.duration};
  thumb(src);v.preload='metadata';keepVideo(v);return src
 }catch(e){v.removeAttribute('src');v.load();URL.revokeObjectURL(url);throw e}
}
function enableAudio(src){
 if(!audio){
  audio=new AudioContext();master=audio.createGain();out=audio.createMediaStreamDestination();
  master.connect(audio.destination);master.connect(out);master.gain.value=state.volume/100
 }
 if(audio.state==='suspended')audio.resume();
 if(src?.video&&!src.node){
  src.node=audio.createMediaElementSource(src.video);src.node.connect(master);src.video.muted=false
 }
}
let loading=false;
function playIcon(){$('play').innerHTML=icon(playing?'pause':'play');$('play').setAttribute('aria-label',playing?'Pausar':'Reproducir')}
function pause(){if(playing)rememberPosition();playing=false;run++;if(active?.video)active.video.pause();stopNarration();stopVoice();playIcon()}
// One in-flight decode per video. While dragging, skip intermediate targets.
const seekingVideo=new WeakMap();
async function seek(time){
 const id=++seekJob;if(playing)pause();t=clamp(time,0,length());rememberPosition();
 const current=locate();active=current?.src;const v=active?.video;
 if(v){
  try{
   const loadingVideo=prepareVideo(active);
   if(loadingVideo)await loadingVideo;
   if(id!==seekJob||playing)return
  }catch(e){if(id===seekJob)notify(e.message);return}
  const target=Math.min(current.local,Math.max(0,active.duration-.012));
  if(Math.abs(v.currentTime-target)>.003||v.seeking){
   try{
    const busy=seekingVideo.get(v);
    if(busy){await busy;if(id!==seekJob||playing)return}
    if(Math.abs(v.currentTime-target)>.003||v.seeking){
     const wait=eventOnce(v,'seeked');seekingVideo.set(v,wait);
     try{v.currentTime=target;await wait}finally{seekingVideo.delete(v)}
    }
   }catch(e){if(id===seekJob)notify(e.message)}
  }
 }
 if(id!==seekJob)return;
 const load=warmAt(t);
 if(load)try{await load}catch(error){if(exporting)throw error;if(id===seekJob)notify(error.message)}
 if(id===seekJob)render()
}
async function play(done=null,until=Infinity){
 if(!length()||playing)return;
 try{enableAudio()}catch{notify('El navegador no permite mezclar el audio.')}
 if(t>=length()-.01)await seek(0);
 seekJob++;const id=++run;playing=true;playIcon();
 async function part(){
  if(!playing||id!==run)return;
  const pos=locate()||{src:{},offset:0,c:{a:0,b:length()}},v=pos.src.video;
  active=pos.src;
  if(exporting){await originalStill(pos.src);if(id!==run)return}
  const needed=warmAt(t);if(needed)await needed;
  if(id!==run)return;
  const warm=warmCut(pos);
  if(warm){if(exporting)await warm;else warm.catch(e=>{if(id===run)notify(e.message)})}
  if(id!==run)return;
  if(v){
   const loadingVideo=prepareVideo(pos.src);
   if(loadingVideo)await loadingVideo;
   if(id!==run)return;
   if(audio)enableAudio(pos.src);
   if(Math.abs(v.currentTime-pos.local)>.02||v.seeking){
    const wait=eventOnce(v,'seeked');v.currentTime=pos.local;await wait
   }
   if(id!==run)return;
   await v.play();if(id!==run)return
  }
  const after=sources.get(state.clips[state.clips.indexOf(pos.c)+1]?.src);
  if(after?.video&&after!==pos.src)prepareVideo(after)?.catch(()=>{});
  const start=performance.now(),initial=t;startNarration(initial,Math.max(0,pos.offset+pos.c.b-pos.c.a-initial));
  let lastPaint=-Infinity,slowFrames=0;
  let edgeDue=blended.has(pos.c.transition?.kind)&&!!after;
  function tick(){
   if(!playing||id!==run)return;
   let local=v?v.currentTime:pos.c.a+initial-pos.offset+(performance.now()-start)/1000;
   let end=rnd(pos.offset+pos.c.b-pos.c.a);
   if(edgeDue&&local>=(pos.c.a+pos.c.b)/2){
    edgeDue=false;
    const frame=warmEdge(otherSide(pos.c,true));
    frame?.catch(e=>{if(id===run){if(exporting)fail(e);else notify(e.message)}})
   }
   if(until<=end&&pos.offset+local-pos.c.a>=until-.002){pause();void seek(until);return}
   if(local>=pos.c.b-.002||v?.ended){
    v?.pause();stopNarration();t=end;
    if(end>=length()-.001){t=length();pause();render();if(done)done();return}
    part().catch(fail);return
   }
   const next=clamp(pos.offset+local-pos.c.a,pos.offset,end-.0001);
   const now=performance.now(),gap=now-lastPaint;
   if(!exporting&&Number.isFinite(lastPaint)){
    if(gap<1000/Math.min(30,state.fps)-2||next===t){requestAnimationFrame(tick);return}
    slowFrames=gap>55?slowFrames+1:Math.max(0,slowFrames-1);
    if(slowFrames>=5&&!$('quality').value&&Math.min(canvas.width,canvas.height)>360){
     autoResolution=360;sizePreview();slowFrames=0
    }
   }
   t=next;lastPaint=now;render();
   if(exporting&&$('pct')){$('pct').value=t/length();$('percent').textContent=Math.round(t/length()*100)+' %'}
   requestAnimationFrame(tick)
  }tick()
 }
 function fail(e){if(id!==run)return;pause();if(done)done(e);else notify('No se pudo reproducir este formato.')}
 try{await part()}catch(e){fail(e)}
}
function togglePlay(){if(playing)pause();else void play()}
$('play').onclick=togglePlay;$('next').onclick=()=>seek(t+1/state.fps);$('prev').onclick=()=>seek(t-1/state.fps);$('start').onclick=()=>seek(0);
$('max').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen()}catch{notify('Pantalla completa no disponible en este navegador.')}};
function volume(n){state.volume=n;$('volume').value=n;if(master)master.gain.value=n/100;$('sound').innerHTML=icon(n?'sound':'mute');$('sound').setAttribute('aria-label',n?'Silenciar':'Activar sonido')}
$('volume').oninput=e=>volume(+e.target.value);
$('sound').onclick=()=>{if(state.volume)lastVolume=state.volume;volume(state.volume?0:lastVolume);projectChanged()};
function selectTab(k){
 if(k==='effects'||k==='videoFx')effectClipId=(state.clips.find(q=>q.id===selected)||locate()?.c)?.id||'';
 if(k==='matte'&&!layers().includes(sel())){const q=layers().find(a=>a.start<=t&&a.end>t)||layers()[0];if(q)selected=q.id}
 if(k==='words'||k==='captions'){const list=state[k];if(!list.includes(sel()))selected=(list.find(a=>a.start<=t&&a.end>t)||list[0])?.id}
 if(k==='media'&&!sel()?.src)selected=locate()?.c.id;
 stopVoice();drawShape=false;drawPoints=[];tab=k;$('pane').scrollTop=0;refresh()
}
all('[data-tab]').forEach(b=>b.onclick=()=>selectTab(b.dataset.tab));$('ratio').onclick=()=>selectTab('layout');
function offsetOf(c){let v=0;for(let a of state.clips){if(a===c)return rnd(v);v+=a.b-a.a}return 0}
function pick(id,jump=true){
 const q=find(id);if(!q)return;
 selected=id;pause();tab=q.audio?'audioPane':q.src?'media':state.words.includes(q)?'words':'captions';
 if(jump)seek(q.src?offsetOf(q):q.start+Math.min(.45,(q.end-q.start)/2));refresh()
}
function erase(){
 let q=sel();if(!q)return notify('Selecciona primero un clip o texto.');
 if(q.src&&state.clips.length===1){checkpoint();pause();state.clips=[];selected=null;tidy();refresh();seek(0);return}
 checkpoint();pause();
 if(q.audio){state.narration.splice(state.narration.indexOf(q),1)}else if(q.src){
  const begin=offsetOf(q),end=begin+q.b-q.a;state.clips.splice(state.clips.indexOf(q),1);
  const compressed=n=>n<begin?n:Math.max(begin,n-(end-begin));
  for(const a of [...layers(),...(state.narration||[])]){a.start=compressed(a.start);a.end=compressed(a.end)}
  state.mask.keys=state.mask.keys.filter(k=>k.t<begin||k.t>=end).map(k=>({...k,t:compressed(k.t)}));t=compressed(t);
 }else{let list=state.words.includes(q)?state.words:state.captions;list.splice(list.indexOf(q),1)}
 selected=null;tidy();refresh();seek(t)
}
function tidy(){for(const key of ['words','captions','narration'])state[key]=state[key].filter(a=>a.start<length()&&a.end>a.start+.015).map(a=>({...a,end:Math.min(a.end,length())}));state.captions.sort((a,b)=>a.start-b.start);state.mask.keys=state.mask.keys.filter(a=>a.t<=length());t=clamp(t,0,length())}
function split(){
 pause();const pos=locate();let q=sel();
 if(q?.audio)return notify('Ajusta el intervalo de audio en sus propiedades.');
 if(q&&!q.src&&q.start+.05<t&&q.end-.05>t){
  checkpoint();let list=state.words.includes(q)?state.words:state.captions,copy={...q,id:uid(),start:rnd(t)};q.end=copy.start;list.splice(list.indexOf(q)+1,0,copy);selected=copy.id
 }else if(pos&&pos.c.a+.05<pos.local&&pos.local<pos.c.b-.05){
  const {c,local}=pos;checkpoint();const next={...clip(c.src,local,c.b),...(c.look?{look:{...c.look}}:{}),...(c.key?{key:{...c.key}}:{}),...(c.transition?{transition:{...c.transition}}:{})};delete c.transition;c.b=local;state.clips.splice(state.clips.indexOf(c)+1,0,next);selected=next.id;tab='media'
 }else return notify('Coloca el cabezal dentro del clip.');
 refresh()
}
$('del').onclick=erase;$('split').onclick=split;
function add(kind){
 if(!length())return notify('Importa una imagen, un video o una pista de audio.');
 pause();checkpoint();
 const at=t>=length()-.1?0:rnd(t),cap=kind==='captions',q=word(cap?'Nuevo subtítulo':'Tu texto',at,Math.min(at+(cap?2.5:4),length()),cap?capStyle:{fx:0});
 state[kind].push(q);state.captions.sort((a,b)=>a.start-b.start);pick(q.id,false);seek(at);const el=$('copy');el.focus();el.select()
}
$('addText').onclick=()=>add('words');$('addCue').onclick=()=>add('captions');
function positions(a,b){return `<div class="line"><label>Inicio · s<input type="number" id="begin" step=".01" min="0" value="${rnd(a)}"></label><label>Fin · s<input type="number" id="end" step=".01" min=".01" value="${rnd(b)}"></label></div>`}
function panelMedia(){
 showBins();
 const c=sel(),src=c?.src&&sources.get(c.src);
 $('cutTools').replaceChildren();
 if(!src||isDemo())return;
 const i=state.clips.indexOf(c);
 $('cutTools').innerHTML=(src.image?
  '<label>Duración de la imagen · s<input id="photoSeconds" type="number" min="0.05" max="14400" step="0.01" value="'+rnd(c.b-c.a)+'"></label>':
  '<h3>Recorte del original</h3>'+positions(c.a,c.b))+
  '<div class="line"><button id="left">← Antes</button><button id="right">Después →</button></div>';
 if(src.image){
  $('photoSeconds').onchange=e=>{
   const seconds=Number(e.target.value);
   if(!Number.isFinite(seconds)||seconds<.05||seconds>14400){notify('Elige entre 0,05 y 14 400 segundos.');panelMedia();return}
   checkpoint();c.a=0;c.b=rnd(seconds);tidy();pick(c.id)
  }
 }else{
  $('begin').onchange=$('end').onchange=()=>{
   const a=+$('begin').value,b=+$('end').value;
   if(!Number.isFinite(a+b)||a<0||a+.04>b||b>src.duration+.002){notify('El recorte queda fuera del clip.');panelMedia();return}
   checkpoint();c.a=a;c.b=Math.min(b,src.duration);tidy();pick(c.id)
  }
 }
 for(const [id,index] of [['left',i-1],['right',i+1]]){
  $(id).disabled=!state.clips[index];
  $(id).onclick=()=>{checkpoint();state.clips.splice(i,1);state.clips.splice(index,0,c);pick(c.id)}
 }
}
