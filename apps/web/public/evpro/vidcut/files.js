'use strict';
function saveFile(blob,ext){
 const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=(state.name.replace(/[^\p{L}\p{N} _-]/gu,'_')||'VidCut')+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000)
}
const srtStamp=n=>{let ms=Math.round(n*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0')};
function parseSrt(s){
 const time=v=>{let match=v.trim().match(/^(?:(\d+):)?([0-5]?\d):([0-5]?\d)[.,](\d{1,3})$/);if(!match)return NaN;return (+match[1]||0)*3600+ +match[2]*60+ +match[3]+Number('0.'+match[4])};
 let list=[],skipped=0;
 for(let part of s.replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n[ \t]*\n+/)){
  let rows=part.split('\n'),i=rows.findIndex(r=>r.includes('-->'));
  if(i<0){if(!part.startsWith('WEBVTT'))skipped++;continue}
  let [a,b]=rows[i].split('-->'),start=time(a),end=Math.min(length(),time(b.trim().split(/\s/)[0]));
  const text=rows.slice(i+1).join('\n').trim();if(!(end>start)||!text||text.length>1000){skipped++;continue}
  list.push(word(text,start,end,capStyle));if(list.length>2500)throw Error('El límite de esta versión es de 2500 subtítulos.')
 }
 if(!list.length)throw Error('No se encontraron subtítulos válidos dentro de la duración del video.');
 return {list:list.sort((a,b)=>a.start-b.start),skipped}
}
$('inSrt').onclick=()=>$('srt').click();
$('srt').onchange=async e=>{
 let f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(f.size>3000000)throw Error('El archivo de subtítulos supera 3 MB.');
  const {list,skipped}=parseSrt(await f.text());
  const apply=()=>{checkpoint();state.captions=list;pick(list[0].id);notify(list.length+' subtítulos incorporados · '+skipped+' omitidos.')};
  if(state.captions.length)ask('Importar subtítulos','¿Sustituir la pista actual por '+list.length+' subtítulos? Puedes deshacer el cambio.',apply);else apply()
 }catch(e){notify(e.message)}
};
$('outSrt').onclick=()=>{
 const rows=state.captions.filter(q=>q.text.trim()).sort((a,b)=>a.start-b.start);if(!rows.length)return notify('Primero añade subtítulos.');
 saveFile(new Blob([rows.map((q,i)=>[i+1,srtStamp(q.start)+' --> '+srtStamp(q.end),q.text.trim()].join('\r\n')).join('\r\n\r\n')+'\r\n'],{type:'text/plain;charset=utf-8'}),'.srt')
};
function saveProject(){
 const refs=libraryIDs(state).map(id=>{
  const {name,size,kind}=mediaAsset(id);return {id,name,size,kind}
 });
 saveFile(new Blob([JSON.stringify({type:'EV-VidCut-1',state,refs})],{type:'application/json'}),'.vidcut');dirty=false
}
function replace(s){
 pause();checkpoint(true);state=s;showImportNote([]);selected=state.words[0]?.id||state.clips[0]?.id;t=0;tab=state.words.length?'words':'media';refresh();seek(0)
}
$('file').onclick=()=>{
 pause();
 modal('Proyecto',`<label>Nombre<input id="rename" maxlength="90" value="${esc(state.name)}"></label><p>Tus archivos se procesan en este equipo. Guarda el proyecto y conserva los originales para continuar en otro momento.</p>
 <button class="wide primary" id="saveProj">Guardar proyecto .vidcut</button><button class="wide" id="loadProj">Abrir proyecto</button>
 <button class="wide" id="newProj">Nuevo proyecto</button><button class="wide" id="demo">Abrir ejemplo animado</button>
 <p>Espacio · reproducir o pausar<br>Flechas · un fotograma<br>S · dividir en el cabezal<br>Supr · eliminar selección<br>Ctrl Z / Ctrl Y · deshacer / rehacer</p>
 <button data-close class="wide">Volver al editor</button>`);
 $('rename').onchange=e=>{state.name=e.target.value.trim()||'Mi proyecto';$('title').value=state.name};
 $('saveProj').onclick=()=>{saveProject();$('popup').close()};
 $('loadProj').onclick=()=>$('project').click();
 for(const [id,f] of [['newProj',fresh],['demo',sample]])$(id).onclick=()=>ask('Cambiar proyecto','El trabajo actual se puede recuperar con Deshacer mientras mantengas abierta la pestaña.',()=>replace(f()))
};
function validate(s,refs){
 const bad=()=>{throw Error('Proyecto incompleto o incompatible.')};
 if(!Array.isArray(refs)||!s||typeof s.name!=='string'||!Number.isInteger(s.ratio)||!presets[s.ratio]||!['contain','cover'].includes(s.fit)||!/^#[\da-f]{6}$/i.test(s.bg)||![s.volume,s.panX,s.panY].every(n=>Number.isFinite(n)&&n>=0&&n<=100))bad();
 s.narration??=[];
 if(refs.length>5000||refs.some(f=>!f||typeof f.name!=='string'||!Number.isSafeInteger(f.size)||f.size<0||typeof f.id!=='string'||!f.id||f.id==='scene'||(f.kind!==undefined&&!Object.hasOwn(mediaKinds,f.kind))))bad();
 if(new Set(refs.map(f=>f.id)).size!==refs.length)bad();
 // Older projects have no library and store video references without a kind.
 s.library=refs.map(f=>f.id);
 if(![s.narration,s.words,s.captions,s.clips,s.mask?.keys,s.mask?.points].every(a=>Array.isArray(a)&&a.length<5000)||!['ellipse','polygon'].includes(s.mask.shape))bad();
 for(let q of [...s.words,...s.captions]){
  if(typeof q.text!=='string'||q.text.length>1000||!fonts.includes(q.font)||!Number.isInteger(q.fx)||!effects[q.fx]||!/^#[\da-f]{6}$/i.test(q.color)||![q.x,q.y,q.start,q.end,q.speed,q.size,q.opacity].every(Number.isFinite)||q.start<0||q.end<=q.start||q.size<=0||q.size>42||q.speed<.1||q.speed>4||q.src)bad();
  q.id=uid()
 }
 for(let c of s.clips){validateClipEffects(c,bad);if(!Number.isFinite(c.a)||!Number.isFinite(c.b)||c.a<0||c.b<=c.a||typeof c.src!=='string'||(c.src==='scene'?c.b>12:!refs.some(r=>r.id===c.src&&r.kind!=='audio')))bad();c.id=uid()}
 for(let p of [...s.mask.points,...s.mask.keys])if(!Number.isFinite(p.x)||!Number.isFinite(p.y))bad();
 let last=-1;
 for(let k of s.mask.keys){
  if(![k.t,k.w,k.h].every(Number.isFinite)||k.w<=0||k.h<=0||k.t<0||k.t<=last)bad();
  if(k.points!==undefined&&(!Array.isArray(k.points)||k.points.length!==s.mask.points.length||!k.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))))bad();
  last=k.t
 }
 for(let q of s.narration){if(typeof q.audio!=='string'||!refs.some(r=>r.id===q.audio&&r.kind==='audio')||![q.start,q.end,q.offset,q.gain].every(Number.isFinite)||q.start<0||q.end<=q.start||q.offset<0||q.gain<0||q.gain>2||q.end>durationOf(s)+.001)bad();q.id=uid()}

}
$('project').onchange=async e=>{
 let f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(f.size>12000000)throw Error('Proyecto demasiado grande.');
  const doc=JSON.parse(await f.text());if(doc.type!=='EV-VidCut-1')throw Error('Formato desconocido.');
  let {state:s,refs}=doc;validate(s,refs);
  if(!refs.length){$('popup').close();replace(s);return}
  modal('Vincular archivos originales','<p>Selecciona las imágenes, los videos y los audios originales de la biblioteca.</p><ul>'+refs.map(f=>'<li>'+esc(f.name)+'</li>').join('')+'</ul><input id="relink" type="file" accept="'+mediaAccept+'" multiple><p id="trouble"></p><button data-close>Cancelar</button>');
  $('relink').onchange=async e=>{
   const input=e.target,list=Array.from(input.files),pending=new Map();
   input.value='';input.disabled=true;
   try{
    for(const ref of refs){
     const matches=list.filter(f=>f.name===ref.name&&f.size===ref.size);
     if(!matches.length)throw Error('Falta '+ref.name);
     if(matches.length>1)throw Error('Selecciona solo un original para '+ref.name);
     const asset=await readLocal(matches[0],ref.kind||'video',true);
     pending.set(ref.id,asset);
     if(!input.isConnected||!$('popup').open)return
    }
    for(const c of s.clips){
     const asset=c.src==='scene'?sources.get('scene'):pending.get(c.src);
     if(c.b>(asset.image?14400:asset.duration)+.01)throw Error('Ha cambiado la duración de '+asset.name)
    }
    for(const q of s.narration)if(q.offset+q.end-q.start>pending.get(q.audio).buffer.duration+.001)throw Error('La duración de un audio ha cambiado.');
    const map=new Map([...pending].map(([id,asset])=>[id,registerAsset(asset)]));pending.clear();
    for(const c of s.clips)if(c.src!=='scene')c.src=map.get(c.src);
    for(const q of s.narration)q.audio=map.get(q.audio);
    s.library=s.library.map(id=>map.get(id));
    $('popup').close();replace(s)
   }catch(e){if(input.isConnected&&$('trouble'))$('trouble').textContent=e.message}
   finally{input.disabled=false;pending.forEach(releaseAsset)}
  }
 }catch(e){$('popup').close();notify(e.message)}
};
function exportMenu(){
 pause();if(!length())return;
 const types=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].filter(v=>window.MediaRecorder?.isTypeSupported(v));
 if(!types.length||!canvas.captureStream)return notify('La exportación requiere un navegador compatible con MediaRecorder y captura del lienzo.');
 let formats=[types.find(m=>m.includes('mp4')),types.find(m=>m.includes('webm'))].filter(Boolean);
 modal('Exportar video',`<p>${esc(state.name)} · ${layout()[0]} · ${stamp(length())}</p>
 <label>Resolución<select id="resolution">${[720,1080,1440].map(r=>`<option value="${r}">${r}p · ${dims(r).join(' × ')}${r===1440?' · alta carga':''}</option>`).join('')}</select></label>
 <label>Formato<select id="container">${formats.map((s,i)=>`<option value="${i}">${s.includes('mp4')?'MP4':'WebM'}</option>`).join('')}</select></label>
 <p>Se graba a velocidad normal con el volumen elegido y los subtítulos visibles. Mantén la pestaña activa. El navegador decide los códecs disponibles.</p>
 <div class="line"><button data-close>Cancelar</button><button id="encode" class="primary">Crear video</button></div>`);
 $('encode').onclick=()=>encode(+$('resolution').value,formats[+$('container').value])
}
$('export').onclick=exportMenu;
let stopExport=null;
async function encode(res,type){
 const back=t;let recorder,stream,pieces=[],aborted=false,finished=false,problem='';
 if(exporting)return;
 exporting=true;
 modal('Exportando','<p id="percent">0 %</p><progress id="pct" max="1" value="0"></progress><p>Mantén esta pestaña visible hasta terminar.</p><button id="stopExport">Cancelar exportación</button>');
 function restore(){
  if(finished)return;finished=true;pause();stream?.getTracks().forEach(v=>v.stop());stopExport=null;exporting=false;
  refresh();seek(back);
  if(aborted||!pieces.length){$('popup').close();notify(problem||'Exportación cancelada.');return}
  const ext=type.includes('mp4')?'.mp4':'.webm',blob=new Blob(pieces,{type:type.split(';')[0]});
  modal('Video listo','<p>'+dims(res).join(' × ')+' · '+ext.slice(1).toUpperCase()+' · '+(blob.size/1048576).toFixed(1)+' MB</p><button class="wide primary" id="getVideo">Descargar video</button><button class="wide" data-close>Volver al editor</button>');
  $('getVideo').onclick=()=>saveFile(blob,ext)
 }
 function stop(e){
  if(e){aborted=true;problem=typeof e==='string'?e:'Falló la grabación. Prueba otra resolución o formato.'}
  pause();if(recorder&&recorder.state!=='inactive')recorder.stop();else restore()
 }
 stopExport=()=>stop('Exportación cancelada.');$('stopExport').onclick=stopExport;
 try{
  enableAudio();const [w,h]=dims(res);canvas.width=w;canvas.height=h;await seek(0);if(aborted)return;
  stream=canvas.captureStream(30);
  if(state.clips.some(q=>q.src!=='scene')||state.narration.length)for(const a of out.stream.getAudioTracks())stream.addTrack(a.clone());
  recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:res===720?5000000:res===1080?9000000:15000000,audioBitsPerSecond:160000});
  recorder.ondataavailable=e=>{if(e.data.size)pieces.push(e.data)};recorder.onstop=restore;recorder.onerror=()=>stop('El navegador no admite esta combinación de formato y resolución.');
  recorder.start(1000);render();await play(stop)
 }catch(e){stop(e)}
}
$('popup').oncancel=e=>{if(exporting){e.preventDefault();stopExport?.()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&exporting)stopExport?.()});
window.addEventListener('beforeunload',e=>{if(dirty||exporting){e.preventDefault();e.returnValue=''}});
refresh();
