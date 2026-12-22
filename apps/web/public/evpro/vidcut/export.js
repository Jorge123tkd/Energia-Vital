'use strict';
// Encode explicit presentation timestamps, independently of screen refresh or playback speed.
const MB=window.Mediabunny;
const videoOutputs=[
 {ext:'mp4',label:'MP4 · H.264',format:'Mp4OutputFormat',video:['avc'],audio:['aac']},
 {ext:'webm',label:'WebM',format:'WebMOutputFormat',video:['vp8','vp9'],audio:['opus']},
 {ext:'mp4',value:'mp4-vp9',label:'MP4 · VP9 + Opus',format:'Mp4OutputFormat',video:['vp9'],audio:['opus']},
 {ext:'mov',label:'MOV',format:'MovOutputFormat',video:['avc'],audio:['aac','pcm-s16']},
 {ext:'mkv',label:'MKV',format:'MkvOutputFormat',video:['vp8','vp9','avc'],audio:['opus','pcm-s16']}
];
const audioOutputs=[
 {ext:'wav',label:'WAV · PCM 16 bits',format:'WavOutputFormat',audio:['pcm-s16']},
 {ext:'ogg',label:'OGG · Opus',format:'OggOutputFormat',audio:['opus']},
 {ext:'m4a',label:'M4A · AAC',format:'Mp4OutputFormat',audio:['aac'],mime:'audio/mp4'}
];
const photoOutputs=[{ext:'png',label:'PNG',mime:'image/png'},{ext:'jpg',label:'JPEG',mime:'image/jpeg'},{ext:'webp',label:'WebP',mime:'image/webp'}];
const exportOptions={video:videoOutputs,audio:audioOutputs,photo:photoOutputs};
const sampleHz=48000;
function compatibleTypes(){
 if(!canvas.captureStream||!window.MediaRecorder)return [];
 const types=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
 return ['mp4','webm'].map(ext=>({ext,label:ext==='mp4'?'MP4':'WebM',mime:types.find(s=>s.includes(ext)&&MediaRecorder.isTypeSupported(s))})).filter(f=>f.mime)
}
function exportMenu(){
 pause();if(!length()||loading||exporting)return;
 const compatible=compatibleTypes(),native=!!(MB&&window.VideoEncoder&&window.VideoFrame);
 const hasAudio=state.narration.length||state.clips.some(c=>sources.get(c.src).video);
 const initial=state.clips.length?'video':'audio';
 modal('Exportar',`<p>${esc(state.name)} · ${layout()[0]} · ${stamp(length())}</p>
 <div id="outputTypes" class="line" role="group" aria-label="Qué exportar">
 <button data-output="video">Video</button><button data-output="audio" ${hasAudio?'':'disabled'}>Audio</button><button data-output="photo">Fotograma</button></div>
 <label>Formato<select id="container"></select></label>
 <label id="sizeLabel">Resolución<select id="resolution">${[720,1080,1440].map(r=>`<option value="${r}">${r}p · ${dims(r).join(' × ')}</option>`).join('')}</select></label>
 <label id="fpsLabel">Fotogramas por segundo<select id="fps">${[30,60,144].map(f=>`<option value="${f}">${f} FPS</option>`).join('')}</select></label>
 <label id="legacyLabel"><input id="legacyCapture" type="checkbox"> Captura en tiempo real · hasta 30 FPS</label>
 <p id="outputHint"></p><p id="exportError" role="alert"></p>
 <div class="line"><button data-close>Cancelar</button><button id="encode" class="primary"></button></div>`);
 $('resolution').value=String(state.resolution);$('fps').value=String(state.fps);
 let type=initial,formats;
 const legacy=$('legacyCapture');
 legacy.checked=!native;legacy.disabled=!native;
 function hint(){
  $('outputHint').textContent=type==='photo'?'Guarda el fotograma actual con textos y efectos.':
   type==='audio'?'Mezcla las pistas y el sonido original a 48 kHz en estéreo.':
   legacy.checked?'La velocidad real depende del equipo. Mantén la pestaña visible.':
   (+$('fps').value===144?'144 FPS requiere más tiempo y memoria. ':'')+'Los FPS adicionales repiten cuadros del original y suavizan las animaciones del editor.';
  if(type==='video'&&$('container').value==='mp4-vp9')$('outputHint').textContent+=' Algunos reproductores no admiten VP9 en MP4.';
  $('exportError').textContent=''
 }
 function choose(kind){
  type=kind;const video=kind==='video',old=video&&legacy.checked;
  all('[data-output]').forEach(b=>{b.classList.toggle('active',b.dataset.output===kind);b.setAttribute('aria-pressed',String(b.dataset.output===kind))});
  $('sizeLabel').hidden=kind==='audio';$('fpsLabel').hidden=!video||old;
  $('legacyLabel').hidden=!video||!compatible.length;
  formats=old?compatible:exportOptions[kind];
  $('container').replaceChildren(...formats.map(f=>new Option(f.label,f.value||f.ext)));
  if(video&&!old){
   // Preselect a playable default on systems without a native H.264/AAC encoder.
   const menu=$('container');
   let touched=false;menu.onpointerdown=menu.onkeydown=()=>{touched=true};
   Promise.all([MB.canEncodeVideo('avc'),hasAudio?MB.canEncodeAudio('aac'):true]).then(ok=>{
    if(!ok.every(Boolean)&&menu.isConnected&&type==='video'&&!legacy.checked&&!touched&&menu.value==='mp4'){
     menu.value='webm';hint()
    }
   }).catch(()=>{})
  }
  $('encode').textContent=video?'Crear video':kind==='audio'?'Crear audio':'Crear imagen';
  $('encode').disabled=!formats.length||(!MB&&!old&&kind!=='photo');
  hint();
  if($('encode').disabled)$('exportError').textContent='Este navegador no admite esta salida.'
 }
 all('[data-output]').forEach(b=>b.onclick=()=>choose(b.dataset.output));
 legacy.onchange=()=>choose('video');
 for(const id of ['fps','resolution','container'])$(id).onchange=hint;
 choose(initial);
 $('encode').onclick=()=>{
  const res=+$('resolution').value,fmt=formats.find(f=>(f.value||f.ext)===$('container').value);
  if(type==='video'&&legacy.checked)return recordCompatible(res,fmt.mime);
  void exportPrecise(type,fmt,res,+$('fps').value)
 }
}
$('export').onclick=exportMenu;

async function selectCodec(choices,check){
 for(const codec of choices)if(await check(codec).catch(()=>false))return codec;
 return null
}
async function openTimeline(inputs,video,check){
 const timeline=[];let offset=0;
 for(const clip of state.clips){
  check();
  const src=sources.get(clip.src);
  let info=inputs.get(src);
  if(src.video&&!info){
   // Accept only local single-file containers. Never follow remote playlists.
   const input=new MB.Input({source:new MB.BlobSource(src.file),formats:[MB.MP4,MB.QTFF,MB.WEBM,MB.MATROSKA,MB.MPEG_TS]});
   info={input};inputs.set(src,info);
   const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();
   if(video&&(!v||!await v.canDecode()))throw Error('No se puede leer el video de '+src.name+'. Usa la captura en tiempo real.');
   if(a&&!await a.canDecode())throw Error('No se puede leer la pista original de '+src.name+'. Prueba con la captura en tiempo real.');
   info.zero=Math.max(0,await input.getFirstTimestamp([v,a].filter(Boolean)));
   if(video){
    info.sink=new MB.CanvasSink(v,{poolSize:2,alpha:true});
    info.first=await v.getFirstTimestamp()
   }
   if(a)info.sound=new MB.AudioBufferSink(a)
  }
  timeline.push({clip,src,info,offset,end:offset+clip.b-clip.a});offset+=clip.b-clip.a
 }
 return timeline
}
// Render stereo blocks so the decoded soundtrack of a long video need not be held in RAM.
async function mixBlock(timeline,from,to,check){
 const start=from/sampleHz,end=to/sampleHz,ac=new OfflineAudioContext(2,to-from,sampleHz);
 const volume=ac.createGain();volume.gain.value=state.volume/100;volume.connect(ac.destination);
 function schedule(buffer,when,until,offset,gain=1){
  const duration=Math.min(until-when,buffer.duration-offset);
  if(duration<=0)return;
  const node=ac.createBufferSource();node.buffer=buffer;
  const level=ac.createGain();level.gain.value=gain;node.connect(level);level.connect(volume);
  node.start(Math.max(0,when-start),Math.max(0,offset),duration)
 }
 for(const {clip,info,offset,end:stop} of timeline){
  if(!info?.sound||stop<=start||offset>=end)continue;
  const shift=offset-clip.a-info.zero,lo=Math.max(start,offset),hi=Math.min(end,stop);
  for await(const part of info.sound.buffers(lo-shift,hi-shift)){
   check();const begin=part.timestamp+shift,when=Math.max(lo,begin);
   schedule(part.buffer,when,Math.min(hi,begin+part.duration),when-begin)
  }
 }
 for(const q of state.narration){
  const when=Math.max(start,q.start),until=Math.min(end,q.end);
  if(until>when)schedule(narrationSources.get(q.audio).buffer,when,until,q.offset+when-q.start,q.gain)
 }
 return ac.startRendering()
}
async function* frameSequence(timeline,fps,count,check){
 let n=0;
 for(const {clip,src,info,offset,end} of timeline){
  const stop=Math.min(count,Math.ceil(rnd(end)*fps-1e-7));
  await originalStill(src);check();
  if(!info?.sink){while(n<stop)yield n++;continue}
  const first=n;
  function* times(){
   for(let i=first;i<stop;i++)yield Math.max(info.first,info.zero+clip.a+i/fps-offset)
  }
  try{
   for await(const frame of info.sink.canvasesAtTimestamps(times())){
    check();
    if(!frame)throw Error('Falta un fotograma de '+src.name+'. Prueba la captura en tiempo real.');
    src.frame=frame.canvas;
    yield n++
   }
  }finally{delete src.frame}
 }
 while(n<count)yield n++
}
function renderPhoto(mime){
 return new Promise((resolve,reject)=>canvas.toBlob(b=>{
  if(!b||b.type!==mime)reject(Error('No se puede guardar ese formato. Elige PNG o JPEG.'));
  else resolve(b)
 },mime,.95))
}
async function exportPrecise(type,fmt,res,fps){
 if(exporting||![30,60,144].includes(fps))return;
 const previous=t,inputs=new Map(),duration=length(),count=Math.ceil(duration*fps-1e-7),isVideo=type==='video';
 const [width,height]=dims(res);
 let output,aborted=false,blob,error,encoded=0;
 const check=()=>{if(aborted)throw Error('Exportación cancelada.')};
 const progress=ratio=>{$('pct').value=ratio;$('percent').textContent=Math.floor(100*ratio)+' %'};
 exporting=true;
 modal('Exportando','<p id="percent">Preparando archivos…</p><progress id="pct" max="1" value="0"></progress><button class="wide" id="stopExport">Cancelar exportación</button>');
 stopExport=()=>{aborted=true;$('stopExport').disabled=true;$('percent').textContent='Cancelando…'};
 $('stopExport').onclick=stopExport;
 try{
  if(type!=='audio'){canvas.width=width;canvas.height=height}
  if(type==='photo'){
   await originalStill(locate()?.src);check();await seek(previous);check();blob=await renderPhoto(fmt.mime)
  }else{
   const timeline=await openTimeline(inputs,isVideo,check),sound=state.narration.length>0||timeline.some(c=>c.info?.sound);
   if(!isVideo&&!sound)throw Error('El montaje no tiene pistas de audio.');
   const videoQuality=new MB.Quality({bitrate:Math.round((res===720?5e6:res===1080?9e6:15e6)*Math.sqrt(fps/30))});
   const audioQuality=new MB.Quality({bitrate:160000});
   const videoCodec=isVideo&&await selectCodec(fmt.video,c=>MB.canEncodeVideo(c,{width,height,frameRate:fps,quality:videoQuality}));
   const audioCodec=sound&&await selectCodec(fmt.audio,c=>MB.canEncodeAudio(c,{numberOfChannels:2,sampleRate:sampleHz,...(c.startsWith('pcm')?{}:{quality:audioQuality})}));
   if(isVideo&&!videoCodec)throw Error('El equipo no admite '+fmt.label+' a '+fps+' FPS en esta resolución. Prueba WebM o baja la resolución.');
   if(sound&&!audioCodec)throw Error('El dispositivo no puede codificar el audio en '+fmt.label+'. Elige '+(isVideo?'WebM o MKV.':'WAV.'));
   const format=new MB[fmt.format](),target=new MB.BufferTarget();
   output=new MB.Output({format,target});
   const video=isVideo&&new MB.CanvasSource(canvas,{codec:videoCodec,quality:videoQuality});
   const track=sound&&new MB.AudioBufferSource({codec:audioCodec,...(audioCodec.startsWith('pcm')?{}:{quality:audioQuality})});
   if(video)output.addVideoTrack(video,{frameRate:fps});
   if(track)output.addAudioTrack(track);
   check();await output.start();
   const samples=Math.round(duration*sampleHz);let audioAt=0;
   async function audioBlock(){
    const until=Math.min(samples,audioAt+sampleHz);
    const mix=await mixBlock(timeline,audioAt,until,check);check();await track.add(mix);audioAt=until
   }
   if(video){
    for await(const index of frameSequence(timeline,fps,count,check)){
     check();
     if(track&&audioAt<samples&&audioAt<=index*sampleHz/fps)await audioBlock();
     t=index/fps;const edge=warmAt(t);if(edge)await edge;check();render();await video.add(t,1/fps);encoded++;
     if(index%10===0){progress(encoded/count);await new Promise(resolve=>setTimeout(resolve,0))}
    }
    if(encoded!==count)throw Error('La exportación no produjo todos los fotogramas.');
    video.close()
   }
   while(track&&audioAt<samples){check();await audioBlock();if(!video)progress(audioAt/samples)}
   if(track)track.close();
   check();await output.finalize();
   blob=new Blob([target.buffer],{type:fmt.mime||format.mimeType})
  }
  check();if(!blob.size)throw Error('Archivo vacío.')
 }catch(e){
  if(output&&output.state!=='finalized')try{await output.cancel()}catch{}
  error=aborted?'Exportación cancelada.':e.message||'Elige otro formato o resolución.';
  if(!aborted)console.warn('VidCut',e)
 }finally{
  for(const {input} of inputs.values())input.dispose();
  releaseStill();forgetEdges();stopExport=null;exporting=false;refresh();await seek(previous)
 }
 if(error){
  if(aborted){$('popup').close();notify(error);return}
  modal('No se pudo exportar','<p role="alert">'+esc(error)+'</p><button id="retryExport" class="primary wide">Cambiar ajustes</button><button data-close class="wide">Volver al editor</button>');
  $('retryExport').onclick=exportMenu;return
 }
 const details=[fmt.value==='mp4-vp9'?fmt.label:fmt.ext.toUpperCase(),type!=='audio'&&width+' × '+height,isVideo&&fps+' FPS',isVideo&&encoded+' fotogramas',(blob.size/1048576).toFixed(2)+' MB'].filter(Boolean).join(' · ');
 const noun=isVideo?'video':type==='photo'?'imagen':'audio';
 modal('Exportación lista','<p>'+details+'</p><button class="wide primary" id="getVideo">Descargar '+noun+'</button><button class="wide" data-close>Volver al editor</button>');
 $('getVideo').onclick=()=>saveFile(blob,'.'+fmt.ext)
}
