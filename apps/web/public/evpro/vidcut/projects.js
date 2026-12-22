'use strict';
// The catalog is separate from edits and originals. Home never reads media blobs.
const atHome=()=>$('workspace').hidden;
function showScreen(home){
 // Detach the inactive screen from layout and keyboard navigation, even with stale CSS.
 const active=$(home?'home':'workspace'),inactive=$(home?'workspace':'home');
 inactive.inert=true;inactive.hidden=true;
 document.body.classList.toggle('atHome',home);
 active.hidden=false;active.inert=false;
 $('message').classList.remove('on');
 window.scrollTo(0,0);
 $(home?'newProj':'homeBtn').focus({preventScroll:true})
}
function returnToSite(){
 if(loading||exporting)return;
 const url=location.protocol==='file:'?'https://bnergiv.com/admin':'/admin';
 void beforeSwitch(()=>{releaseProject();location.assign(url)})
}
$('backEditor').onclick=$('backSite').onclick=returnToSite;
const stores=['cards','edits','originals'];
const database=new Promise(resolve=>{
 let request;
 try{request=indexedDB.open('evpro-vidcut-projects',1)}catch{return resolve(null)}
 request.onupgradeneeded=()=>{for(const key of stores)request.result.createObjectStore(key)};
 request.onerror=request.onblocked=()=>resolve(null);
 request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db)}
});
async function projectTx(names,mode,apply){
 const db=await database;if(!db)throw Error('Almacenamiento local no disponible.');
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(names,mode);
  const bucket=name=>tx.objectStore(name);
  let result,reason;
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(reason||tx.error||Error('No se pudo guardar.'));
  function abort(error){reason=error;tx.abort()}
  function read(request,callback){
   request.onsuccess=()=>{try{callback(request.result)}catch(e){abort(e)}}
  }
  try{apply(bucket,read,value=>{result=value},abort)}catch(e){abort(e)}
 })
}
const originalsOf=id=>IDBKeyRange.bound([id],[id,[]],false,true);
const conflict='El proyecto cambió en otra pestaña. Descarga una copia antes de continuar.';
// The card version protects both the fast path and the full transaction.
function persistEdit(card,version,doc){
 return projectTx(doc?['cards','edits']:['cards'],'readwrite',(bucket,read,done,abort)=>{
  read(bucket('cards').get(card.id),previous=>{
   if(!previous||previous.version!==version)return abort(Error(conflict));
   if(doc)bucket('edits').put(doc,card.id);
   bucket('cards').put({...previous,...card},card.id)
  })
 })
}
function persist(snapshot,includeFiles){
 const {card,doc,files,version}=snapshot;
 return projectTx(stores,'readwrite',(bucket,read,done,abort)=>{
  read(bucket('cards').get(card.id),previous=>{
   if((previous?.version??0)!==version)return abort(Error(conflict));
   const media=bucket('originals'),used=new Set(doc.refs.map(r=>r.id));
   read(media.getAllKeys(originalsOf(card.id)),keys=>{
    const saved=new Set();
    for(const key of keys){
     if(used.has(key[1]))saved.add(key[1]);else media.delete(key)
    }
    if(includeFiles)for(const [id,file] of files){
     if(saved.has(id)||!file)continue;
     media.put(file,[card.id,id]);saved.add(id)
    }
    card.needsFiles=saved.size!==used.size;
    bucket('edits').put(doc,card.id);bucket('cards').put(card,card.id);done(saved)
   })
  })
 })
}
function projectPreview(){
 if(!state.clips.length)return '';
 const shot=document.createElement('canvas'),scale=Math.min(460/canvas.width,270/canvas.height);
 shot.width=Math.round(canvas.width*scale);shot.height=Math.round(canvas.height*scale);
 const c=shot.getContext('2d');c.drawImage(canvas,0,0,shot.width,shot.height);
 return shot.toDataURL('image/jpeg',.76)
}
let session=null,saveTimer,projectCards=[],catalogRun=0;
function saveStatus(message,warn=false){
 for(const el of [$('saveStatus'),$('localState')])if(el){el.textContent=message;el.classList.toggle('warn',warn)}
 $('homeBtn').title='Inicio · '+message;
 $('file').title=message
}
function rememberPosition(){
 if(session?.version&&!exporting&&!atHome()&&Math.abs(session.time-t)>.001)projectChanged(true)
}
function projectChanged(positionOnly=false){
 if(!session||atHome())return;
 if(!positionOnly){
  session.edits++;
  if(session.cloud){session.cloud.pending=true;cloudStatus(session,'Cambios pendientes')}
 }
 session.change++;dirty=true;
 if($('saveStatus').textContent!=='Sin guardar')saveStatus('Sin guardar');
 clearTimeout(saveTimer);saveTimer=setTimeout(()=>void saveActive(),450)
}
async function saveActive(explicit=false){
 const current=session;if(!current||atHome())return true;
 clearTimeout(saveTimer);
 while(current.saving){
  await current.saving;
  if(current!==session)return false;
  if(!dirty)return true
 }
 if(!dirty&&!explicit)return true;
 if(exporting){saveTimer=setTimeout(()=>void saveActive(),800);return false}
 if(!explicit&&(playing||scrub||drag||loading)){saveTimer=setTimeout(()=>void saveActive(),600);return false}
 const change=current.change,edits=current.edits;
 saveStatus('Guardando…');
 const write=async()=>{
  try{
   const {id,version}=current;
   const card={id,version:version+1,cloud:current.cloud,time:t,needsFiles:!!current.needsFiles};
   if(version&&edits===current.persisted&&!explicit){
    await persistEdit(card,version)
   }else{
   const doc=projectDocument(),mediaKey=JSON.stringify(doc.refs.map(r=>r.id));
   Object.assign(card,{updated:Date.now(),name:state.name,description:state.description,
    ratio:state.ratio,resolution:state.resolution,fps:state.fps,duration:length(),time:t,
    hasAudio:!!state.narration.length});
   if(!version||!current.previewAt||Date.now()-current.previewAt>5000||current.mediaKey!==mediaKey){
    card.preview=projectPreview();current.previewAt=Date.now()
   }
   if(version&&!current.needsFiles&&current.mediaKey===mediaKey)await persistEdit(card,version,doc);
   else{
   const files=doc.refs.map(({id})=>{const a=mediaAsset(id);return [id,a.original||a.file]});
   const snapshot={doc,card,files,version};
   try{await persist(snapshot,true)}
   catch(error){
    if(!files.length||error.message===conflict)throw error;
    // If a browser cannot store a blob, retain edit decisions and existing media.
    await persist(snapshot,false)
   }
   }
   current.persisted=edits;current.mediaKey=mediaKey;current.needsFiles=card.needsFiles
   }
   current.version=card.version;current.time=card.time;
   if(current===session&&change===current.change){
    dirty=false;
    saveStatus(card.needsFiles?'Guardado sin todos los medios':'Guardado',card.needsFiles);
    if(card.needsFiles&&!current.warned)notify('Falta espacio para algunos medios. Conserva los originales para volver a vincularlos.');
    current.warned=card.needsFiles
   }
   current.failed=false;
   if(current.cloud){cloudStatus(current,current.cloudText);queueCloud(current)}
   return true
  }catch(e){
   if(current===session){
    dirty=true;saveStatus('No guardado',true);
    if(explicit||!current.failed)notify(e.message===conflict?conflict:'No se pudo guardar aquí. Descarga una copia .vidcut y conserva los originales.');
    current.failed=true;queueCloud(current)
   }
   return false
  }
 };
 current.saving=write();
 const ok=await current.saving;current.saving=null;
 return ok
}
function replace(s,card=null,example=false){
 forgetEdges();
 pause();clearTimeout(saveTimer);$('popup').close();
 undo=[];redo=[];state=s;selected=state.words[0]?.id||state.clips[0]?.id;
 session={id:card?.id||crypto.randomUUID?.()||uid()+'_'+crypto.getRandomValues(new Uint32Array(2)).join('-'),version:card?.version||0,change:0,edits:0,persisted:0,needsFiles:!!card?.needsFiles,mediaKey:card?JSON.stringify(libraryIDs(s)):null,time:card?.time||0};
 session.cloud=card?.cloud||null;
 if(session.cloud&&card.needsFiles){session.cloud.media=[];session.cloud.pending=true}
 t=example?2.1:clamp(session.time,0,length());tab='media';dirty=false;drag=scrub=null;
 lastVolume=state.volume||85;drawShape=false;drawPoints=[];resetVoiceSettings();
 $('zoom').value=1;$('scroller').scrollLeft=0;$('pane').scrollTop=0;
 showImportNote([]);pruneAssets();
 showScreen(false);effectClipId='';refresh();void seek(t);
 if(card?.version&&!card.needsFiles)saveStatus('Guardado');
 else if(example)saveStatus('Ejemplo');
 else{projectChanged(!!card?.cloud);void saveActive()}
 cloudStatus(session,session.cloud?(session.cloud.pending?'Cambios pendientes':'Guardado en Bonaire'):'');
 queueCloud(session)
}
function releaseProject(){
 forgetEdges();
 clearTimeout(session?.cloudTimer);session?.cloudAbort?.abort();
 clearTimeout(saveTimer);pause();session=null;dirty=false;active=null;seekJob++;state=fresh();undo=[];redo=[];pruneAssets();
 $('popup').close();showScreen(true);$('projectSearch').value='';
 void loadCards()
}
async function beforeSwitch(next){
 if(!session)return next();
 if(loading||exporting)return;
 pause();
 if(!dirty)rememberPosition();
 const prev=session;
 modal('Guardando proyecto','<p>Guardando los cambios en este navegador…</p>');
 $('popup').oncancel=e=>e.preventDefault();
 const saved=await saveActive();
 $('popup').oncancel=cancelPopup;
 if(prev!==session)return;
 if(saved&&!dirty&&prev.cloud?.pending){
  modal('Copia en Bonaire pendiente','<p>Tu edición se guardó en este navegador. Si sales ahora, vuelve a abrir la copia local para reanudar la sincronización.</p><button data-close id="staySync" class="wide primary">Seguir en el editor</button><button id="exitSync" class="wide">Salir con copia local</button>');
  $('exitSync').onclick=()=>{prev.cloudAbort?.abort();clearTimeout(prev.cloudTimer);$('popup').close();next()};
  return
 }
 if(saved&&!dirty){$('popup').close();return next()}
 modal('Hay cambios sin guardar','<p>La última edición no se pudo guardar en este navegador. Descarga una copia y conserva los originales antes de salir.</p><button class="primary wide" id="backupNow">Descargar .vidcut</button><button class="wide" data-close>Volver al editor</button><button class="wide danger" id="leaveAnyway">Salir sin guardar los cambios</button>');
 $('backupNow').onclick=saveProject;
 $('leaveAnyway').onclick=()=>{$('popup').close();next()}
}
function projectTile(card){
 const tile=document.createElement('div');tile.className='projectTile';
 const open=document.createElement('button');open.className='openSaved';open.dataset.project=card.id;
 open.setAttribute('aria-label','Continuar '+card.name);
 const date=new Date(card.updated).toLocaleString('es',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 open.innerHTML='<span class="projectCover">'+icon(card.hasAudio?'sound':'film')+'<small>'+stamp(card.duration).slice(0,-3)+'</small></span>'+
  '<span class="projectText"><b>'+esc(card.name)+'</b><small class="projectMeta">'+presets[card.ratio][0]+' · '+card.resolution+'p · '+card.fps+' FPS</small>'+
  (card.description?'<small>'+esc(card.description)+'</small>':'')+(card.needsFiles?'<small class="warn">Vincular originales</small>':'')+
  '<small class="when">'+(card.cloud?(card.cloud.pending?'Nube pendiente · ':'Bonaire · '):'')+esc(date)+'</small></span>';
 if(card.preview){const img=new Image();img.alt='';img.loading='lazy';img.src=card.preview;open.firstChild.prepend(img);open.querySelector('svg').remove()}
 open.onclick=()=>openSaved(card);
 const remove=document.createElement('button');remove.className='ico removeSaved';remove.innerHTML=icon('trash');remove.setAttribute('aria-label','Eliminar '+card.name);
 remove.onclick=()=>ask('Eliminar proyecto','Se eliminarán «'+card.name+'» y sus copias locales de medios en este navegador. Los archivos originales se conservarán. Esta acción no se puede deshacer.',async()=>{
  try{
   await projectTx(stores,'readwrite',(bucket,read,done,abort)=>{
    read(bucket('cards').get(card.id),latest=>{
     if(latest?.version!==card.version)return abort(Error('El proyecto ha cambiado. Vuelve a intentarlo.'));
     bucket('cards').delete(card.id);bucket('edits').delete(card.id);bucket('originals').delete(originalsOf(card.id))
    })
   })
  }catch(e){notify(e.message)}
  await loadCards()
 });
 tile.append(open,remove);return tile
}
function renderProjects(){
 const term=$('projectSearch').value.trim().toLocaleLowerCase();
 const list=projectCards.filter(c=>(c.name+' '+c.description).toLocaleLowerCase().includes(term));
 $('projectCount').textContent=String(projectCards.length);
 $('projects').replaceChildren(...list.map(projectTile));
 if(!list.length)$('projects').innerHTML='<div class="emptyProjects">'+icon('folder')+(term?'<h3>No hay coincidencias</h3><p>Prueba con otro nombre o descripción.</p>':'<h3>Aquí aparecerán tus proyectos</h3><p>Crea uno nuevo o abre un archivo .vidcut para empezar.</p>')+'</div>'
}
async function loadCards(){
 const run=++catalogRun;
 try{
  const list=await projectTx(['cards'],'readonly',(bucket,read,done)=>read(bucket('cards').getAll(),done));
  if(run!==catalogRun)return;
  projectCards=list.sort((a,b)=>b.updated-a.updated)
 }catch{
  $('storageNote').classList.add('warn');
  $('storageNote').textContent='Guardado local no disponible. Descarga una copia .vidcut desde Proyecto y conserva los originales.'
 }
 renderProjects()
}
async function openSaved(card){
 const popup=modal('Abriendo proyecto','<p id="openProgress">Leyendo los medios locales…</p>');
 const progress=$('openProgress');
 try{
  const data=await projectTx(stores,'readonly',(bucket,read,done,abort)=>{
   read(bucket('cards').get(card.id),latest=>{
    if(!latest)return abort(Error('El proyecto ya no está disponible.'));
    const cached=new Map();
    read(bucket('edits').get(card.id),doc=>{
     validate(doc.state,doc.refs);
     for(const ref of doc.refs)read(bucket('originals').get([card.id,ref.id]),file=>{if(file)cached.set(ref.id,file)});
     done({doc,latest,cached})
    })
   })
  });
  if(!popup.open||!progress.isConnected)return;
  await openDocument(data.doc,data.latest,data.cached)
 }catch(e){if(progress.isConnected){popup.close();notify(e.message);void loadCards()}}
}
function configureProject(edit=false){
 const project=edit?state:{...fresh(),resolution:1080,name:''};
 modal(edit?'Ajustes del proyecto':'Crear proyecto nuevo',`<form id="projectForm">
  <label>Nombre del proyecto<input id="projectName" required maxlength="90" placeholder="Ej. Instalación de paneles" autofocus></label>
  <label>Descripción (opcional)<textarea id="description" maxlength="600" rows="2" placeholder="Tema, ideas o notas para la edición"></textarea></label>
  <label>Formato del lienzo<select id="projectRatio">${presets.map(([ratio,hint],i)=>'<option value="'+i+'">'+ratio+' · '+hint+'</option>').join('')}</select></label>
  <div class="pair"><label>Resolución<select id="projectResolution"><option value="720">720p</option><option value="1080">1080p</option><option value="1440">1440p</option></select></label>
  <label>Fotogramas por segundo<select id="projectFPS"><option value="30">30 FPS</option><option value="60">60 FPS</option><option value="144">144 FPS</option></select></label></div>
  <label class="fitLine">Ajuste del contenido<select id="projectFit"><option value="cover">Llenar y recortar</option><option value="contain">Mostrar completo</option></select></label>
  <small id="projectSummary"></small>
  <div class="actions"><button type="button" data-close>Cancelar</button><button class="primary" id="submitProject" type="submit">${edit?'Guardar cambios':'Crear proyecto'}</button></div>
 </form>`);
 const form=$('projectForm'),name=$('projectName');
 name.value=project.name;$('description').value=project.description;
 for(const [id,key] of [['projectRatio','ratio'],['projectResolution','resolution'],['projectFPS','fps'],['projectFit','fit']])$(id).value=String(project[key]);
 const update=()=>{
  const [,,x,y]=presets[+$('projectRatio').value],res=+$('projectResolution').value;
  const size=n=>Math.round(n*res/Math.min(x,y)/2)*2;
  $('projectSummary').textContent=size(x)+' × '+size(y)+' px · '+$('projectFPS').value+' FPS. Puedes cambiar estos ajustes después.'
 };
 form.onchange=update;update();
 name.oninput=()=>name.setCustomValidity('');
 form.onsubmit=e=>{
  e.preventDefault();
  if(!name.value.trim()){name.setCustomValidity('Escribe un nombre para tu proyecto.');name.reportValidity();return}
  const data={name:name.value.trim(),description:$('description').value.trim(),ratio:+$('projectRatio').value,resolution:+$('projectResolution').value,fps:+$('projectFPS').value,fit:$('projectFit').value};
  if(edit){checkpoint();Object.assign(state,data);$('popup').close();refresh();void saveActive()}
  else replace({...fresh(),...data})
 };
 name.focus()
}
function projectMenu(){
 pause();
 modal('Proyecto',`<h3>${esc(state.name)}</h3><p>${layout()[0]} · ${state.resolution}p · ${state.fps} FPS</p>
 <p id="localState"></p>
 <button class="primary wide" id="saveLocal">Guardar en este equipo</button>
 <div id="cloudControls"></div>
 <div class="menuGrid"><button id="settings">Ajustes del proyecto</button><button id="allProjects">Mis proyectos</button>
 <button id="createAnother">Nuevo proyecto</button><button id="loadProj">Abrir .vidcut</button></div>
 <button class="wide" id="siteMenu">← Volver a administración</button>
 <button class="wide" id="saveProj">Descargar copia .vidcut</button>
 <p>La copia incluye tus ediciones. Conserva los archivos originales para abrirla en otro equipo.</p>
 <details><summary>Atajos de teclado</summary><p>Espacio · reproducir o pausar<br>Flechas · un fotograma<br>S · dividir<br>Supr · eliminar selección<br>Ctrl Z / Ctrl Y · deshacer / rehacer<br>Ctrl S · guardar en este navegador</p></details>
 <button data-close class="wide">Volver al editor</button>
 <small style="text-align:center;margin-top:12px">EV Pro VidCut · ${document.querySelector('meta[name=version]').content}</small>`);
 saveStatus($('saveStatus').textContent,$('saveStatus').classList.contains('warn'));
 cloudControls();
 $('siteMenu').onclick=returnToSite;
 $('settings').onclick=()=>configureProject(true);
 $('saveLocal').onclick=async()=>{if(await saveActive(true)){$('popup').close();notify($('saveStatus').textContent)}};
 $('saveProj').onclick=()=>{saveProject();$('popup').close()};
 $('loadProj').onclick=()=>$('project').click();
 $('allProjects').onclick=()=>beforeSwitch(releaseProject);
 $('createAnother').onclick=()=>beforeSwitch(()=>{releaseProject();configureProject()})
}
$('homeBrand').innerHTML=document.querySelector('header .logo').innerHTML;
$('wave').setAttribute('d',Array.from({length:78},(_,i)=>{
 const h=Math.round(1+7*Math.abs(Math.cos(i*.71)*Math.sin(i*.27)));return 'M'+(72+4*i)+' '+(195-h)+'v'+2*h
}).join(''));
$('homeBtn').onclick=()=>beforeSwitch(releaseProject);
$('newProj').onclick=()=>configureProject();
$('openFile').onclick=()=>$('project').click();
$('example').onclick=()=>replace(sample(),null,true);
$('projectSearch').oninput=renderProjects;
$('file').onclick=projectMenu;
document.addEventListener('input',e=>{
 if(!['quality','zoom'].includes(e.target.id)&&e.target.closest('header,main')&&!e.target.closest('#voiceTools'))projectChanged()
});

document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&!atHome()&&!exporting&&session){
  if(!dirty)rememberPosition();
  if(dirty)void saveActive()
 }else if(!document.hidden&&atHome())void loadCards()
});
window.addEventListener('pageshow',e=>{if(e.persisted&&atHome())void loadCards()});
void loadCards();
