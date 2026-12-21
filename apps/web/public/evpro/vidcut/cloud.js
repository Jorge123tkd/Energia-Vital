'use strict';
// Only the integrated editor can access Bonaire. Never put credentials in
// portable projects, object URLs, cloud documents or IndexedDB.
const cloudSite=['https://bnergiv.com','https://www.bnergiv.com'].includes(location.origin);
const cloudBlock=8*1024*1024,cloudLogin='Inicia sesión en Bonaire con una cuenta del equipo y vuelve a VidCut.';
const cloudKey='energia_vital_admin_session';
const cloudMB=n=>(n/1048576).toLocaleString('es',{maximumFractionDigits:1})+' MiB';
const cloudSignedOut=()=>localStorage.getItem('energia_vital_admin_signed_out')==='1';
async function cloudRefresh(old,signal){
 async function renew(){
  if(cloudSignedOut())throw Error(cloudLogin);
  const current=sessionStorage.getItem(cloudKey);
  if(current&&current!==old)return current;
  const r=await fetch('/api/admin-session/refresh',{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:'{}',redirect:'error',signal});
  if(!r.ok)throw Error(r.status===401||r.status===403?cloudLogin:'No se pudo renovar la sesión. Reintenta.');
  const token=(await r.json()).access_token;
  if(!token||cloudSignedOut()||sessionStorage.getItem(cloudKey)!==current)throw Error(cloudLogin);
  sessionStorage.setItem(cloudKey,token);sessionStorage.setItem('energia_vital_admin_browser','1');return token
 }
 return navigator.locks?navigator.locks.request('bonaire-admin-session',{signal},renew):renew()
}
async function cloudRequest(link,method='GET',action='',data,signal){
 if(!cloudSite)throw Error('El guardado en línea está disponible al abrir VidCut desde Bonaire.');
 if(cloudSignedOut())throw Error(cloudLogin);
 const controller=new AbortController(),stop=()=>controller.abort();
 if(signal?.aborted)stop();
 signal?.addEventListener('abort',stop,{once:true});
 const timer=setTimeout(stop,180000);
 try{
  const headers={},binary=data instanceof Blob;
  let url='/api/vidcut/projects';
  if(link){
   if(!/^[0-9]$/.test(link.slot)||!/^([a-f0-9]{64}|prepare)?$/.test(action))throw Error('Referencia no válida.');
   url='/api/vidcut/'+link.slot+(action?'/'+action:'');
   Object.assign(headers,{'X-VidCut-Owner':link.owner,'X-VidCut-Id':link.id,'X-VidCut-Version':link.version})
  }
  if(data)headers['Content-Type']=binary?'application/octet-stream':'application/json';
  let token=sessionStorage.getItem(cloudKey),refresh=!!token;
  if(!token)token=await cloudRefresh(null,controller.signal);
  const send=()=>fetch(url,{method,redirect:'error',cache:'no-store',credentials:'same-origin',signal:controller.signal,
   headers:{...headers,Authorization:'Bearer '+token},body:binary?data:JSON.stringify(data)});
  let response=await send();
  if(response.status===401&&refresh){token=await cloudRefresh(token,controller.signal);response=await send()}
  if(!response.ok){
   const issue=await response.json().catch(()=>null);
   throw Object.assign(Error(response.status===401?cloudLogin:issue?.error||'Bonaire no pudo completar la operación.'),{status:response.status})
  }
  if(method==='GET'&&action)return await response.blob();
  return await response.json()
 }catch(e){
  if(e.name==='AbortError')throw Error(signal?.aborted?'Transferencia detenida.':'La transferencia tardó demasiado. Reintenta.');
  if(e instanceof TypeError||e instanceof SyntaxError)throw Error('Sin conexión con VidCut en Bonaire. Vuelve a intentarlo.');
  throw e
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
async function cloudDigest(blob){
 const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function cloudStatus(s,text){
 if(session!==s)return;
 s.cloudText=text;
 if($('cloudState'))$('cloudState').textContent=text;
 $('file').dataset.cloud=s.cloudBusy?'busy':s.cloud?.pending?'pending':s.cloud?'saved':'';
 $('file').title=text||'Proyecto';
 if(s.cloud&&!dirty&&!s.failed){
  $('saveStatus').textContent=s.cloudBusy?text:s.cloud.pending?'Local · nube pendiente':'Local + Bonaire';
  $('saveStatus').classList.toggle('warn',!!s.cloud.pending&&!s.cloudBusy)
 }
}
// Only touch the link and only at the version owned by this tab.
async function persistLink(s){
 while(s.saving)await s.saving;
 if(s!==session||!s.version)return;
 const version=s.version;
 await projectTx(['cards'],'readwrite',(bucket,read,done,abort)=>{
  read(bucket('cards').get(s.id),card=>{
   if(card?.version!==version)return abort(Error(conflict));
   card.cloud=s.cloud;bucket('cards').put(card,s.id)
  })
 })
}
function queueCloud(s){
 clearTimeout(s.cloudTimer);
 if(!cloudSite||!s.cloud?.pending||s.blocked||s.cloudBusy||s!==session)return;
 s.cloudTimer=setTimeout(()=>{
  if(s!==session)return;
  if(playing||exporting||loading||drag||scrub||s.saving||dirty&&!s.failed)queueCloud(s);
  else void syncCloud(s)
 },2200)
}
async function syncCloud(s){
 if(s!==session||s.cloudBusy||!s.cloud||!cloudSite)return;
 clearTimeout(s.cloudTimer);
 const abort=s.cloudAbort=new AbortController(),signal=abort.signal;
 s.cloudBusy=true;s.blocked=false;
 const link=s.cloud;
 const progress=text=>cloudStatus(s,text);
 const check=()=>{if(s!==session||signal.aborted||link!==s.cloud)throw Error('Transferencia detenida.')};
 const call=(method,action,data)=>{check();return cloudRequest(link,method,action,data,signal)};
 let again=false;
 try{
  progress('Preparando copia…');
  if(dirty)await saveActive(true);
  check();
  const revision=s.edits,doc=projectDocument(),parts=new Map();
  doc.time=t;
  const files=doc.refs.map(r=>{const a=mediaAsset(r.id);return a.original||a.file});
  if(doc.refs.reduce((n,r)=>n+r.size,0)>1024*1024*1024||doc.refs.length>512)throw Error('El proyecto supera el límite de 1 GiB o 512 medios.');
  const known=new Map(link.media||[]);
  for(const [i,ref] of doc.refs.entries()){
   const file=files[i];ref.mime=file.type;
   if(known.has(ref.id)){ref.blocks=known.get(ref.id);continue}
   ref.blocks=[];
   for(let start=0;start<file.size;start+=cloudBlock){
    check();progress('Leyendo '+(i+1)+' de '+files.length+' · '+Math.floor(start/file.size*100)+' %');
    const blob=file.slice(start,start+cloudBlock),hash=await cloudDigest(blob);
    ref.blocks.push(hash);parts.set(hash,blob)
   }
  }
  if(parts.size||link.version==='new'){
   progress('Comprobando medios…');
   const {missing}=await call('POST','prepare',{name:doc.state.name,parts:[...parts].map(([hash,b])=>[hash,b.size])});
   const total=missing.reduce((n,h)=>n+parts.get(h).size,0);let sent=0;
   for(const hash of missing){
    progress('Subiendo · '+Math.floor(100*sent/total)+' %');
    await call('PUT',hash,parts.get(hash));sent+=parts.get(hash).size
   }
  }
  progress('Guardando edición…');
  const saved=await call('POST','',doc);
  check();link.version=saved.version;link.media=doc.refs.map(r=>[r.id,r.blocks]);
  link.pending=revision!==s.edits;again=link.pending;
  await persistLink(s);
  s.cloudText=again?'Cambios pendientes':'Guardado en Bonaire';
 }catch(e){
  if(session!==s)return;
  link.pending=true;s.blocked=true;s.cloudText=e.message;
  if(e.status===422)link.media=[];
  notify(e.message)
 }finally{
  s.cloudBusy=false;cloudStatus(s,s.cloudText);
  if(again)queueCloud(s)
 }
}
function showCloudError(e){
 modal('Bonaire','<p>'+esc(e.message)+'</p><button data-close class="wide">Cerrar</button>')
}
async function connectCloud(){
 const s=session,dialog=modal('Guardar en Bonaire','<p id="cloudChecking">Comprobando tu cuenta…</p><button data-close>Cancelar</button>');
 const check=$('cloudChecking');
 try{
  const catalog=await cloudRequest(null);
  if(s!==session||!dialog.open||!check.isConnected)return;
  const slot=Array.from({length:catalog.slots},(_,i)=>String(i)).find(i=>!catalog.projects.some(p=>i===p.slot));
  if(slot===undefined)throw Error('Ya hay 10 proyectos en tu nube. Elimina una copia desde Inicio para liberar espacio.');
  const total=libraryIDs(state).reduce((n,id)=>n+mediaAsset(id).size,0);
  if(total>catalog.limit)throw Error('Tus medios superan 1 GiB. La edición local sigue disponible.');
  ask('Guardar en Bonaire','Se guardarán las ediciones y todos los medios de «'+state.name+'» ('+cloudMB(total)+') en tu cuenta privada. Hasta 1 GiB por proyecto. Los cambios se sincronizarán automáticamente. Mantén VidCut abierto durante la subida.',async()=>{
   if(s!==session)return;
   s.cloud={owner:catalog.owner,id:crypto.randomUUID(),slot,version:'new',pending:true};
   try{await persistLink(s)}catch(e){if(e.message===conflict){s.cloud=null;notify(conflict);return}}
   void syncCloud(s)
  })
 }catch(e){if(dialog.open&&check.isConnected)showCloudError(e)}
}
function cloudControls(){
 const s=session;
 if(!cloudSite){$('cloudControls').hidden=true;return}
 const linked=!!s.cloud;
 $('cloudControls').innerHTML='<button class="wide" id="saveCloud">'+(s.cloudBusy?'Detener subida':linked?'Sincronizar ahora':'Guardar en Bonaire')+'</button><small id="cloudState"></small>'+
 (linked&&!s.cloudBusy?'<div class="menuGrid"><button id="forkCloud">Guardar como nuevo</button><button id="unlinkCloud">Desvincular</button></div>':'');
 $('cloudState').textContent=s.cloudText||(linked?(s.cloud.pending?'Cambios pendientes':'Guardado en Bonaire'):'Incluye fotos, videos y audio. Solo para tu cuenta del equipo.');
 $('saveCloud').onclick=()=>{
  if(!linked)return connectCloud();
  $('popup').close();if(s.cloudBusy)s.cloudAbort.abort();else void syncCloud(s)
 };
 if($('forkCloud'))$('forkCloud').onclick=connectCloud;
 if($('unlinkCloud'))$('unlinkCloud').onclick=()=>ask('Desvincular proyecto','Se detendrá la sincronización. La última copia guardada en Bonaire se conservará.',async()=>{
  clearTimeout(s.cloudTimer);s.cloud=null;cloudStatus(s,'');
  try{await persistLink(s);saveStatus(s.needsFiles?'Faltan medios locales':'Guardado local',s.needsFiles)}catch(e){notify(e.message)}
 })
}
async function openOnline(link){
 const popup=modal('Abrir desde Bonaire','<p id="openProgress">Buscando la edición…</p><button data-close>Cancelar</button>');
 const progress=$('openProgress'),controller=new AbortController();
 const stop=()=>controller.abort();
 popup.addEventListener('close',stop,{once:true});
 try{
  const {doc}=await cloudRequest(link,'GET','',undefined,controller.signal);
  if(doc?.type!=='EV-VidCut-1')throw Error('Documento incompatible.');
  validate(doc.state,doc.refs);
  const cached=new Map();
  for(const [index,ref] of doc.refs.entries()){
   const blocks=[];
   for(const hash of ref.blocks){
    if(!popup.open||!progress.isConnected)return;
    progress.textContent='Descargando '+(index+1)+' de '+doc.refs.length+' · '+ref.name+' · '+(blocks.length+1)+'/'+ref.blocks.length;
    const part=await cloudRequest(link,'GET',hash,undefined,controller.signal);
    if(await cloudDigest(part)!==hash)throw Error('Se interrumpió la descarga. Reintenta.');
    blocks.push(part)
   }
   const file=new File(blocks,ref.name,{type:ref.mime||''});
   if(file.size!==ref.size)throw Error('El archivo llegó incompleto.');
   cached.set(ref.id,file)
  }
  if(!popup.open||!progress.isConnected)return;
  link.media=doc.refs.map(r=>[r.id,r.blocks]);link.pending=false;
  await openDocument(doc,{version:0,time:Number.isFinite(doc.time)?doc.time:0,cloud:link},cached)
 }catch(e){if(popup.open&&progress.isConnected)showCloudError(e)}
 finally{popup.removeEventListener('close',stop)}
}
async function cloudHome(){
 const popup=modal('Mis proyectos en Bonaire','<p id="cloudChecking">Buscando proyectos…</p><button data-close>Volver</button>'),check=$('cloudChecking');
 try{
  const {owner,projects}=await cloudRequest(null);
  if(!popup.open||!check.isConnected)return;
  check.textContent=projects.length?'Elige una edición. Solo se descargan los medios del proyecto que abras.':'Aún no tienes proyectos aquí. En el editor, abre Proyecto y elige Guardar en Bonaire.';
  for(const p of projects.sort((a,b)=>b.updated-a.updated)){
   const link={owner,slot:p.slot,id:p.id,version:p.version};
   const row=document.createElement('div');row.className='cloudRow';
   const open=document.createElement('button'),remove=document.createElement('button');
   open.className='openCloud';open.disabled=p.version==='new'||p.removing;
   open.innerHTML='<b>'+esc(p.name)+'</b><small>'+(p.removing?'Eliminación pendiente':open.disabled?'Subida pendiente · reanuda desde tu copia local':new Date(p.updated).toLocaleString('es'))+' · '+cloudMB(p.bytes)+'</small>';
   open.onclick=()=>{
    const local=projectCards.find(c=>c.cloud?.owner===owner&&c.cloud.id===link.id&&!c.cloud.pending&&!c.needsFiles&&c.cloud.version===p.version);
    if(local)void openSaved(local);else void openOnline(link)
   };
   remove.innerHTML=icon('trash');remove.setAttribute('aria-label','Eliminar de Bonaire '+p.name);
   remove.onclick=()=>ask('Eliminar de Bonaire','Se eliminarán «'+p.name+'» y todos sus medios en la nube. Tus copias locales se conservan. Esta acción no se puede deshacer.',async()=>{
    try{await cloudRequest(link,'DELETE');await cloudHome()}catch(e){showCloudError(e)}
   });
   row.append(open,remove);popup.insertBefore(row,popup.lastChild)
  }
 }catch(e){if(popup.open&&check.isConnected)showCloudError(e)}
}
$('cloudHome').hidden=!cloudSite;
$('cloudHome').onclick=cloudHome;
if(cloudSite)$('storageNote').textContent='Estos proyectos se guardan en este navegador. Activa Guardar en Bonaire desde el menú Proyecto para seguir en otro equipo.';
window.addEventListener('online',()=>{if(session?.cloud?.pending){session.blocked=false;queueCloud(session)}});
