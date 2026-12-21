'use strict';
// File pickers are hints. The local decoder must actually open every original.
const mediaKinds={
 image:{title:'Imágenes',accept:'image/*,.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.heif,.heic,.tif,.tiff,.jfif,.ico,.svg,.jxl'},
 video:{title:'Videos',accept:'video/*,.mp4,.m4v,.mov,.webm,.mkv,.avi,.mpg,.mpeg,.m2ts,.mts,.ts,.3gp,.ogv,.wmv,.flv'},
 audio:{title:'Audio',accept:'audio/*,.mp3,.mp2,.wav,.m4a,.m4b,.aac,.ogg,.oga,.opus,.flac,.weba,.aif,.aiff,.caf,.wma,.amr,.ac3'}
};
const mediaAccept=Object.values(mediaKinds).map(k=>k.accept).join(',');
const mediaAsset=id=>sources.get(id)||narrationSources.get(id);
const libraryIDs=s=>[...new Set([...(s.library||[]),...s.clips.map(c=>c.src),...s.narration.map(q=>q.audio)])].filter(id=>id!=='scene');
function releaseAsset(asset){
 if(asset.video){asset.video.pause();asset.node?.disconnect();asset.video.removeAttribute('src');asset.video.load()}
 if(asset.image)asset.image.close?.();
 if(asset.url)URL.revokeObjectURL(asset.url)
}
// Keep originals reachable through Undo/Redo. Reclaim dropped history on the next edit.
function pruneAssets(){
 const live=new Set(libraryIDs(state));
 for(const item of [...undo,...redo])for(const id of item.ids)live.add(id);
 for(const bucket of [sources,narrationSources])for(const [id,a] of bucket)if(id!=='scene'&&!live.has(id)){releaseAsset(a);bucket.delete(id)}
}
function mediaKind(file){
 const mime=file.type.toLowerCase().split('/')[0],ext=file.name.toLowerCase().match(/\.[a-z\d]+$/)?.[0];
 const suffix=ext&&Object.keys(mediaKinds).find(k=>mediaKinds[k].accept.split(',').includes(ext));
 if(suffix==='audio'&&mime==='video')return 'audio';
 return Object.hasOwn(mediaKinds,mime)?mime:suffix
}
async function readPhoto(file){
 const url=URL.createObjectURL(file);
 try{
  const photo=new Image();photo.src=url;await photo.decode();
  const width=photo.naturalWidth,height=photo.naturalHeight;
  if(!width||!height)throw Error('Dimensiones no válidas.');
  // Snapshot the first frame of animated still formats, including the fallback on older browsers.
  const image=document.createElement('canvas'),scale=Math.min(1,(compactDevice()?800:1280)/Math.max(width,height));
  image.width=Math.max(1,Math.round(width*scale));image.height=Math.max(1,Math.round(height*scale));
  const brush=image.getContext('2d');brush.drawImage(photo,0,0,image.width,image.height);
  const asset={kind:'image',file,name:file.name,size:file.size,width,height,image,duration:5};
  thumb(asset);return asset
 }catch{throw Error('No se pudo abrir la imagen. Prueba con PNG, JPG o WebP.')}
 finally{URL.revokeObjectURL(url)}
}
// Decode one full still at a time. Both export engines use this frame instead of the proxy.
let fullStill=null;
function releaseStill(){
 if(fullStill){delete fullStill.frame;fullStill=null}
}
async function originalStill(src){
 if(fullStill===src)return;
 releaseStill();
 if(!src?.image||(src.image.width===src.width&&src.image.height===src.height))return;
 const photo=new Image(),url=URL.createObjectURL(src.file);
 try{
  photo.src=url;await photo.decode();
  if(!exporting)return;
  const frame=document.createElement('canvas');frame.width=src.width;frame.height=src.height;
  frame.getContext('2d').drawImage(photo,0,0);
  src.frame=frame;fullStill=src
 }finally{URL.revokeObjectURL(url)}
}
// Some containers cannot be played by the media element even if the device
// can decode their tracks. Try a local remux/transcode, keeping all primary tracks.
async function convertLocal(file,audioOnly){
 const M=window.Mediabunny;
 if(!M)throw Error('Motor de formatos no disponible.');
 const formats=[M.MP4,M.QTFF,M.WEBM,M.MATROSKA,M.MPEG_TS,M.ADTS,M.OGG,M.WAVE,M.MP3,M.FLAC];
 const input=new M.Input({source:new M.BlobSource(file),formats});
 try{
  const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();
  if(audioOnly?!a:!v)throw Error('Falta la pista solicitada.');
  const duration=await input.computeDuration(audioOnly?[a]:[v]);
  if(!Number.isFinite(duration)||duration<=.04||duration>(audioOnly?600:14400))throw Error('Duración no compatible.');
  const target=new M.BufferTarget(),format=audioOnly?new M.WavOutputFormat():new M.WebMOutputFormat();
  const output=new M.Output({target,format});
  const task=await M.Conversion.init({input,output,tracks:'primary',showWarnings:false,
   video:audioOnly?{discard:true}:{codec:'vp8'},
   audio:audioOnly?{codec:'pcm-s16',sampleRate:48000,numberOfChannels:2}:{codec:'opus'}});
  if(!task.isValid||(!audioOnly&&!task.utilizedTracks.includes(v))||(a&&!task.utilizedTracks.includes(a)))throw Error('No se pueden recuperar todas las pistas.');
  task.onProgress=p=>{if(loading)$('importNote').textContent='Convirtiendo '+file.name+' · '+Math.floor(100*p)+' %'};
  await task.execute();
  return new File([target.buffer],file.name,{type:format.mimeType})
 }finally{input.dispose()}
}

async function readLocal(file,kind=mediaKind(file),strict=false){
 if(!file.size)throw Error('El archivo está vacío.');
 if(kind==='image')return readPhoto(file);
 if(kind==='audio')return readNarration(file);
 if(kind==='video'||!kind){
  if(!kind){try{return await readPhoto(file)}catch{}}
  try{return await source(file)}catch(error){
   try{
    const converted=await convertLocal(file,false);
    const asset=await source(converted);
    return {...asset,original:file,name:file.name,size:file.size,converted:true}
   }catch{}
   // An audio-only MP4/WebM may be labelled video by the file picker.
   // Never turn an undecodable visual stream into a music clip.
   if(!strict&&window.Mediabunny){
    const M=window.Mediabunny;
    const inspect=new M.Input({source:new M.BlobSource(file),formats:[M.MP4,M.QTFF,M.WEBM,M.MATROSKA,M.OGG,M.MP3,M.ADTS,M.WAVE,M.FLAC]});
    try{
     if(!await inspect.getPrimaryVideoTrack()&&await inspect.getPrimaryAudioTrack())return await readNarration(file)
    }catch{}finally{inspect.dispose()}
   }
   throw error
  }
 }
 throw Error('Formato no reconocido.')
}
function registerAsset(asset){
 const id=uid();(asset.kind==='audio'?narrationSources:sources).set(id,asset);return id
}
function addFromLibrary(ids,at){
 const visuals=[],tracks=[];
 for(const id of ids){
  const asset=mediaAsset(id);
  if(asset.kind==='audio')tracks.push(id);
  else visuals.push(clip(id,0,asset.duration))
 }
 const offset=state.clips.length?length():0,priorDuration=length();
 if(visuals.length){
  state.clips.push(...visuals);tidy()
 }
 const added=[];
 let start=visuals.length?offset:(state.clips.length&&at>=length()-.05?0:rnd(at));
 for(const id of tracks){
  const src=mediaAsset(id),end=rnd(Math.min(start+src.buffer.duration,state.clips.length?length():Infinity));
  if(end-start<.01)continue;
  const q={id:uid(),audio:id,start,end,offset:0,gain:1};
  state.narration.push(q);added.push(q);start=end
 }
 selected=visuals[0]?.id||added[0]?.id||selected;
 return {at:visuals.length?offset:added[0]?.start??at,queued:tracks.length-added.length,
  shortened:(priorDuration>length()+.001)||added.some(q=>q.end-q.start+.001<mediaAsset(q.audio).buffer.duration)}
}
function showImportNote(messages){
 const note=$('importNote');
 note.replaceChildren(...messages.map(text=>{const p=document.createElement('div');p.className='warning';p.textContent=text;return p}))
}
function setLoading(flag){
 loading=flag;
 for(const id of ['addFiles','addImages','addVideos','addAudio','homeBtn','backEditor','file','export','addNarration']){
  if($(id))$(id).disabled=flag||(id==='export'&&!length())
 }
 $('addFiles').setAttribute('aria-busy',String(flag))
}
async function importFiles(files,fromAudio=false){
 const list=Array.from(files);
 if(atHome()||!list.length||loading||exporting||$('popup').open)return;
 pause();setLoading(true);
 const before=state,at=t,assets=[],issues=[];
 try{
  for(const file of list){
   $('importNote').textContent='Abriendo '+file.name+'…';
   try{assets.push(await readLocal(file))}
   catch(e){issues.push(file.name+' · '+(e.name==='EncodingError'?'Códec no compatible. Prueba con WAV o MP3.':e.message))}
  }
  if(!assets.length||before!==state||exporting){
   assets.forEach(releaseAsset);
   if(before===state){showImportNote(issues);notify(issues[0]||'No se pudo abrir la selección.')}
   return
  }
  pause();checkpoint();
  const freshStart=isDemo(),empty=!state.clips.length&&!state.narration.length;
  if(freshStart){const ratio=state.ratio;state=fresh();state.ratio=ratio;t=0}
  if(freshStart){
   const first=assets.find(a=>a.kind!=='audio')||assets[0];
   if(!state.ratio&&first.height>first.width)state.ratio=1;
   if(freshStart||state.name==='Mi proyecto')state.name=first.name.replace(/\.[a-z0-9]+$/i,'').slice(0,90)||'Mi proyecto'
  }
  const ids=assets.map(registerAsset);
  state.library.push(...ids);
  const result=addFromLibrary(ids,freshStart||empty?0:at);
  if(result.queued)issues.push(result.queued+' pista(s) quedaron en Audio. Usa + para colocarlas en el cabezal.');
  if(result.shortened)issues.push('El audio se recortó al final del montaje. El original sigue en Medios.');
  tab=fromAudio&&!assets.some(a=>a.kind!=='audio')?'audioPane':'media';
  $('pane').scrollTop=0;refresh();await seek(result.at);
  showImportNote(issues);
  notify(assets.length+' de '+list.length+' archivos importados.'+(issues.length?' '+issues[0]:''))
 }catch(e){notify(e.message)}
 finally{setLoading(false)}
}
for(const [btn,input,kind] of [['addFiles','pick'],['addImages','imagePick','image'],['addVideos','videoPick','video'],['addAudio','audioPick','audio']]){
 $(input).accept=kind?mediaKinds[kind].accept:mediaAccept;
 $(btn).onclick=()=>$(input).click();
 $(input).onchange=e=>{const files=Array.from(e.target.files);e.target.value='';void importFiles(files,tab==='audioPane'&&kind==='audio')}
}
window.ondragover=e=>{e.preventDefault();if(!atHome()&&!exporting&&!loading&&!$('popup').open)document.body.classList.add('drop')};
window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drop')};
window.ondrop=e=>{e.preventDefault();document.body.classList.remove('drop');void importFiles(e.dataTransfer.files)};
function showBins(){
 const ids=libraryIDs(state),root=$('clips');
 const folded=new Set([...root.querySelectorAll('details:not([open])')].map(d=>d.dataset.kind));
 root.replaceChildren();
 if(!ids.length){
  const p=document.createElement('p');p.className='emptyDrop';
  p.textContent='Arrastra aquí fotos, videos o música.'+(isDemo()?' La primera importación sustituye el ejemplo.':'');root.append(p);return
 }
 for(const [kind,info] of Object.entries(mediaKinds)){
  const group=ids.filter(id=>mediaAsset(id)?.kind===kind);if(!group.length)continue;
  const box=document.createElement('details');box.dataset.kind=kind;box.open=!folded.has(kind);
  box.innerHTML='<summary>'+info.title+'<span>'+group.length+'</span></summary>';
  for(const id of group){
   const asset=mediaAsset(id),isSound=kind==='audio';
   const matches=(isSound?state.narration:state.clips).filter(q=>(q.src||q.audio)===id);
   const active=matches.some(q=>q.id===selected);
   const row=document.createElement('div');row.className='asset';
   const desc=isSound?stamp(asset.buffer.duration):[kind==='image'?'':stamp(asset.duration),asset.width+' × '+asset.height].filter(Boolean).join(' · ');
   row.innerHTML='<button class="item'+(active?' active':'')+'">'+(isSound?icon('sound'):'<img alt="" src="'+asset.thumb+'">')+'<span><b>'+esc(asset.name)+'</b><small>'+desc+'</small></span></button><button class="ico" aria-label="Añadir '+esc(asset.name)+' al montaje">'+icon('plus')+'</button>';
   const reuse=()=>{
    if(loading||exporting)return;
    pause();checkpoint();const result=addFromLibrary([id],t);
    tab=isSound?'audioPane':'media';refresh();void seek(result.at);
    if(result.shortened)notify('El audio se recortó al final del montaje.')
   };
   row.firstChild.title=asset.name+(asset.converted?' · Convertido en este equipo':'');
   row.firstChild.onclick=matches.length?()=>pick((matches.find(q=>q.id===selected)||matches[0]).id):reuse;
   row.lastChild.onclick=reuse;
   row.lastChild.title=isSound?'Añadir en el cabezal':'Añadir al final';
   box.append(row)
  }
  root.append(box)
 }
}
