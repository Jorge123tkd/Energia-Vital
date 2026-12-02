<script lang="ts">
 import {onMount,onDestroy} from 'svelte';
 import {apiRequest} from '../lib/api';
 import {listPath,detailPath,pageResult,detailResult,attachments,attachmentResult,projectEdit,editReceipt,siteEdit,technicalFields,companyEdit,archiveEdit,companyFields,assetEdit,prepareAsset,stageAsset,removableAssets,type ProjectEdit,type Kind,type Cursor,type Entry,type Detail,type Attachment} from '../lib/studio-v3-reader';
 let {token,account,onExit,onLogout}:{token:string;account:{email:string;role:string};onExit:()=>void;onLogout:()=>Promise<void>}=$props();
 let kind=$state<Kind>('companies'),rows=$state<Entry[]>([]),search=$state(''),appliedSearch=$state(''),parent=$state<Entry|null>(null),next=$state<Cursor|null>(null),cursors=$state<(Cursor|null)[]>([null]),index=$state(0),generation=$state(''),sourceRevision=$state(''),busy=$state(false),detailBusy=$state(false),error=$state(''),detail=$state<Detail|null>(null),fileBusy=$state(''),preview=$state<{url:string;name:string;type:string}|null>(null);
 const editEnabled=import.meta.env.VITE_STUDIO_V3_QA_WRITE==='true';
 const assetsEnabled=editEnabled&&import.meta.env.VITE_STUDIO_V3_QA_ASSETS==='true';
 let uploading=$state(false),uploadFile=$state.raw<File|null>(null),uploadSite=$state(''),uploadCaption=$state('');
 const lifecycleEnabled=editEnabled&&import.meta.env.VITE_STUDIO_V3_QA_LIFECYCLE==='true';
 let archiveFilter=$state<'all'|'active'|'archived'>('active'),companyDraft=$state<Record<string,string>>({}),archiveReason=$state('');
 const createEnabled=editEnabled&&import.meta.env.VITE_STUDIO_V3_QA_CREATE==='true';
 import StudioV3Create from './StudioV3Create.svelte';
 let creating=$state(false),createLocked=$state(false);
 function startCreate(){if(!generation||busy||!leaveAllowed())return;clearDetail();creating=true}
 function finishCreate(){creating=false;createLocked=false;search='';resetList()}

 let editName=$state(''),editObjective=$state(''),autoSave=$state(false),saving=$state(false),pending=$state.raw<ProjectEdit|null>(null),conflict=$state(false),saveStatus=$state('');
 let saveTimer:ReturnType<typeof setTimeout>|undefined;
 let pageInvalidated=$state(false);
 let siteId=$state(''),materialId=$state(''),fieldDraft=$state<Record<string,string>>({}),materialDraft=$state<Record<string,string>>({});
 let selectedSite=$derived(detail?.record.sites?.find((x:any)=>x.id===siteId));
 let siteCap=$derived(detail?.technical.find(x=>x.siteId===siteId));
 let selectedMaterial=$derived(selectedSite?.materials?.find((x:any)=>x.id===materialId));
 let technicalDirty=$derived(Object.keys(fieldDraft).length>0||Object.keys(materialDraft).length>0);
 function resetTechnical(){fieldDraft={};materialDraft={}}
 function chooseSite(id:string){if(technicalDirty||pending||saving)return;siteId=id;materialId='';resetTechnical()}
 function chooseMaterial(id:string){if(Object.keys(materialDraft).length||pending||saving)return;materialId=id;materialDraft={}}
 function editField(key:string,value:string){if(value===String(selectedSite?.[key]??''))delete fieldDraft[key];else fieldDraft[key]=value;scheduleSave()}
 function editMaterial(key:string,value:string){if(value===String(selectedMaterial?.[key]??''))delete materialDraft[key];else materialDraft[key]=value;scheduleSave()}
 let editingAllowed=$derived(editEnabled&&detail?.canEdit===true&&!detail.archived&&(kind==='projects'||lifecycleEnabled));
 let dirty=$derived(!!detail&&editingAllowed&&(editName.trim()!==detail.record.name||(kind==='projects'?(editObjective!==(detail.record.objective||'')||technicalDirty):Object.keys(companyDraft).length>0)));
 let locked=$derived(saving||!!pending||dirty||createLocked||uploading);
 function cancelTimer(){clearTimeout(saveTimer);saveTimer=undefined}
 function leaveAllowed(){if(uploading){error='Hay una subida en curso.';return false}if(creating){error='Cierra primero el formulario de alta.';return false}if(saving||pending){error='Hay un guardado sin confirmar. Reintenta la misma operación o conserva una copia antes de salir.';return false}if(dirty&&!window.confirm('¿Descartar los cambios sin guardar de este proyecto de prueba?'))return false;cancelTimer();return true}
 function exit(){if(leaveAllowed())onExit()}
 function logout(){if(leaveAllowed())void onLogout()}
 function beforeUnload(e:BeforeUnloadEvent){if(locked){e.preventDefault();e.returnValue=''}}
 let seq=0,detailSeq=0,fileSeq=0;let listAbort:AbortController|null=null,detailAbort:AbortController|null=null,fileAbort:AbortController|null=null;
 const auth=()=>({Authorization:'Bearer '+token});
 const request=(path:string,signal:AbortSignal)=>apiRequest(path,{headers:auth(),cache:'no-store',signal});
 let files=$derived(detail&&kind==='projects'?attachments(detail.record):[]);
 function closePreview(){if(preview)URL.revokeObjectURL(preview.url);preview=null}
 function clearDetail(){cancelTimer();uploadFile=null;uploadSite='';uploadCaption='';companyDraft={};archiveReason='';editName='';editObjective='';siteId='';materialId='';resetTechnical();pending=null;conflict=false;saveStatus='';detailSeq++;fileSeq++;detailAbort?.abort();fileAbort?.abort();detailBusy=false;fileBusy='';detail=null;closePreview()}
 async function fetchPage(target:number,after:Cursor|null,reset=false){
  const run=++seq;listAbort?.abort();listAbort=new AbortController();clearDetail();busy=true;error='';
  if(reset){rows=[];next=null;}
  try{
   const result=pageResult(await request(listPath(kind,appliedSearch,parent?.id||null,after,lifecycleEnabled?archiveFilter:'all'),listAbort.signal),generation||undefined);
   if(run!==seq)return;
   generation=result.generation;sourceRevision=result.sourceRevision;rows=result.records;next=result.next;index=target;pageInvalidated=false;cursors=[...cursors.slice(0,target),after];
  }catch(e){if(run===seq)error=(e as Error).message||'No se pudo consultar el listado.'}
  finally{if(run===seq)busy=false}
 }
 function resetList(refreshGeneration=false){if(!leaveAllowed())return;if(refreshGeneration)generation='';appliedSearch=search.trim();index=0;cursors=[null];void fetchPage(0,null,true)}
 function switchKind(value:Kind){if(!leaveAllowed())return;clearDetail();kind=value;parent=null;search='';resetList()}
 function openCompany(row:Entry){if(!leaveAllowed())return;clearDetail();parent=row;kind='projects';search='';resetList()}
 async function openDetail(row:Entry){
  if(!leaveAllowed())return;clearDetail();const run=++detailSeq;detailAbort=new AbortController();detailBusy=true;error='';
  try{const result=detailResult(await request(detailPath(kind,row.id),detailAbort.signal),kind,row.id,generation);if(run===detailSeq){if(result.revision!==row.revision)throw Error('La revisión cambió. Actualiza el listado.');detail=result;editName=result.record.name;editObjective=typeof result.record.objective==='string'?result.record.objective:'';siteId=result.technical[0]?.siteId||'';}}
  catch(e){if(run===detailSeq)error=(e as Error).message}
  finally{if(run===detailSeq)detailBusy=false}
 }
 async function openFile(file:Attachment,download=false){
  if(!detail||kind!=='projects'||fileBusy)return;
  closePreview();const run=++fileSeq,project=detail.record.id,expected=generation;fileAbort=new AbortController();fileBusy=file.hash;error='';
  try{
   const value=await request(detailPath('projects',project,file.hash),fileAbort.signal),blob=await attachmentResult(value,file.hash,expected);
   if(run!==fileSeq||detail?.record.id!==project)return;
   const url=URL.createObjectURL(blob);preview={url,name:file.name,type:blob.type};
   if(download||!blob.type.startsWith('image/')){const a=document.createElement('a');a.href=url;a.download=file.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,160)||'adjunto';a.click();}
  }catch(e){if(run===fileSeq)error=(e as Error).message}
  finally{if(run===fileSeq)fileBusy=''}
 }
 function scheduleSave(){cancelTimer();if(!saving&&!pending&&!conflict&&editingAllowed)saveTimer=setTimeout(()=>{if(autoSave&&dirty&&!saving&&!pending&&!conflict&&editingAllowed)void saveEdit()},1200)}
 async function saveEdit(){
  cancelTimer();if((!editingAllowed&&!pending?.changes.lifecycle)||!detail||saving||uploading||conflict)return;
  const id=detail.record.id;
  try{
   if(!pending){const patch=kind==='companies'?companyEdit(detail,editName,companyDraft,crypto.randomUUID()):projectEdit(detail,editName,editObjective,crypto.randomUUID(),siteEdit(detail,siteId,fieldDraft,materialId,materialDraft));if(!patch){companyDraft={};resetTechnical();editName=detail.record.name;editObjective=detail.record.objective||'';return;}pending=patch}
   const patch=pending;saving=true;error='';saveStatus='Guardando este proyecto…';
   const result=await apiRequest(detailPath(kind,id),{method:'PATCH',headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000),body:JSON.stringify(patch)});
   const revision=editReceipt(result,id,patch);
   // A replay may be older than the current server revision. Re-read only this project.
   const fresh=detailResult(await request(detailPath(kind,id),AbortSignal.timeout(30000)),kind,id,patch.generation);
   if(fresh.revision!==revision){pending=null;conflict=true;saveStatus='Guardado registrado; existe una revisión posterior. Conserva una copia y actualiza.';return}
   detail=fresh;editName=fresh.record.name;editObjective=fresh.record.objective||'';resetTechnical();companyDraft={};archiveReason='';pending=null;saveStatus='Guardado confirmado';
   rows=rows.map(row=>row.id===id?{...row,name:fresh.record.name,revision,archived:fresh.archived}:row);
   // Name ordering may have changed: invalidate page cursors until a fresh search.
   if(patch.changes.name||patch.changes.lifecycle){next=null;pageInvalidated=true;saveStatus+=' · Actualiza el listado para aplicar los nuevos filtros y el orden.'}
  }catch(e){
   const status=(e as Error&{status?:number}).status;
   if(status===409){conflict=true;pending=null;pageInvalidated=true;next=null;saveStatus='Conflicto de revisión. No se aplicó esta operación o el servidor requiere una nueva lectura.'}
   else if(status===400||status===403||status===405||status===413){pending=null;saveStatus='Guardado rechazado.'}
   else saveStatus='Guardado sin confirmar. Reintenta con la misma operación.';
   error=(e as Error).message;
  }finally{saving=false}
 }
 function changeCompany(k:string,v:string){if(v===String(detail?.record[k]??''))delete companyDraft[k];else companyDraft[k]=v;scheduleSave()}
 function changeFilter(v:'all'|'active'|'archived'){if(!leaveAllowed())return;clearDetail();archiveFilter=v;resetList()}
 function archiveCurrent(){if(!detail||!lifecycleEnabled||dirty||saving||uploading||pending||conflict)return;try{const patch=archiveEdit(detail,archiveReason,crypto.randomUUID());if(!window.confirm(detail.archived?'¿Reactivar este registro?':'¿Archivar este registro sin eliminar sus datos?'))return;pending=patch;void saveEdit()}catch(e){error=(e as Error).message}}
 async function addAttachment(){
  if(!detail||!detail.canManageAssets||!uploadFile||!uploadSite||dirty||pending||saving||uploading||conflict)return;
  cancelTimer();uploading=true;error='';saveStatus='Subiendo archivo…';
  try{
   const selected=detail,file=uploadFile,{data,hash}=await prepareAsset(file);
   const patch=assetEdit(selected,{action:'attach',siteId:uploadSite,kind:file.type.startsWith('image/')?'images':'files',assetId:crypto.randomUUID(),hash,name:file.name,caption:uploadCaption},crypto.randomUUID());
   await stageAsset(selected,token,data,hash);
   pending=patch;uploadFile=null;uploadCaption='';saveStatus='Archivo verificado; vinculando al proyecto…';
  }catch(e){error=(e as Error).message;saveStatus='Subida no confirmada; puedes reintentar.'}
  finally{uploading=false}
  if(pending?.changes.asset)void saveEdit()
 }
 function removeAttachment(file:{siteId:string;kind:'images'|'files';assetId:string;name:string}){
  if(!detail||dirty||pending||saving||uploading||conflict)return;
  if(!window.confirm('¿Retirar '+file.name+' del proyecto actual? Las revisiones anteriores conservarán el archivo.'))return;
  try{pending=assetEdit(detail,{action:'remove',siteId:file.siteId,kind:file.kind,assetId:file.assetId},crypto.randomUUID());void saveEdit()}catch(e){error=(e as Error).message}
 }
 function recoverEdit(){
  if(!detail)return;
  const value={format:'evpro-v3-qa-unsaved-edit',id:detail.record.id,generation,expectedRevision:detail.revision,name:editName,objective:editObjective,companyDraft,archiveReason,siteId,materialId,fieldDraft,materialDraft,pending};
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='EVPro-QA-cambios-'+detail.record.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function discardEdit(){if(saving||pending||!detail||!window.confirm('¿Descartar estos cambios locales?'))return;cancelTimer();editName=detail.record.name;editObjective=detail.record.objective||'';resetTechnical();companyDraft={};conflict=false;saveStatus='Cambios descartados. Actualiza el listado si hubo un conflicto.'}
 onMount(()=>{resetList();window.addEventListener('beforeunload',beforeUnload);return()=>window.removeEventListener('beforeunload',beforeUnload)});onDestroy(()=>{seq++;clearDetail();listAbort?.abort()});
</script>
<section class="min-h-screen bg-slate-50 text-slate-900" aria-label="Explorador de expedientes v3">
 <header class="bg-[#154d48] text-white p-5 flex flex-wrap items-center justify-between gap-3"><div><p class="text-xs tracking-widest uppercase text-teal-100">EV Pro Studio · Pruebas QA</p><h1 class="text-2xl font-extrabold">Espacio de ingeniería</h1></div><div class="flex items-center gap-3 flex-wrap"><span class="text-xs">{account.email}</span><button type="button" onclick={exit} class="border border-white/50 rounded-lg px-3 py-2 text-sm">Volver a Bonaire</button><button type="button" onclick={logout} class="border border-white/50 rounded-lg px-3 py-2 text-sm">Cerrar sesión</button></div></header>
 <main class="max-w-[1500px] mx-auto p-4 sm:p-6 space-y-4">
  <p class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{editEnabled?'Modo QA: edición de datos generales y parámetros técnicos seleccionados de proyectos autorizados.':'Modo de prueba de solo lectura.'} Los datos reales y el editor anterior no se modifican.</p>
  <div class="flex flex-wrap justify-between items-center gap-3"><nav class="flex gap-2" aria-label="Tipo de registro"><button type="button" class="rounded-xl px-4 py-2 font-semibold {kind==='companies'?'bg-teal-800 text-white':'border bg-white'}" onclick={()=>switchKind('companies')}>Expedientes</button><button type="button" class="rounded-xl px-4 py-2 font-semibold {kind==='projects'?'bg-teal-800 text-white':'border bg-white'}" onclick={()=>switchKind('projects')}>Proyectos</button></nav><div class="flex gap-2 flex-wrap">{#if createEnabled&&generation&&(kind==='companies'||(parent&&!parent.archived))}<button type="button" class="bg-teal-800 text-white rounded-xl px-4 py-2 font-semibold text-sm disabled:opacity-40" disabled={busy||creating} onclick={startCreate}>{kind==='companies'?'+ Nuevo expediente':'+ Nuevo proyecto'}</button>{/if}<button type="button" disabled={busy} class="rounded-xl border bg-white px-4 py-2 text-sm font-semibold" onclick={()=>resetList(true)}>Actualizar listado</button></div></div>
  {#if parent}<div class="flex items-center flex-wrap gap-2 text-sm"><button type="button" onclick={()=>switchKind('companies')} class="text-teal-800 underline">Expedientes</button><span>›</span><strong>{parent.name}</strong><span>· Proyectos asociados</span></div>{/if}
  <form class="flex gap-2 rounded-xl border bg-white p-3" onsubmit={e=>{e.preventDefault();resetList()}}><input class="flex-1 min-w-0 rounded-lg border p-3" aria-label="Buscar por nombre" placeholder="Buscar por el inicio del nombre…" maxlength="100" bind:value={search}/><button type="submit" class="bg-teal-800 text-white rounded-lg px-4 font-bold">Buscar</button></form>
  {#if lifecycleEnabled}<label class="flex items-center gap-2 text-sm">Estado<select class="border rounded-lg p-2" value={archiveFilter} onchange={e=>changeFilter(e.currentTarget.value as 'all'|'active'|'archived')}><option value="active">Activos</option><option value="archived">Archivados</option><option value="all">Todos</option></select></label>{/if}
  {#if busy||detailBusy||fileBusy||saving||uploading}<div class="h-1 rounded bg-teal-100 overflow-hidden" role="status" aria-label={busy?'Consultando listado':detailBusy?'Abriendo registro':saving?'Guardando proyecto':'Descargando archivo'}><div class="h-full w-1/3 bg-teal-600 animate-pulse"></div></div>{/if}
  {#if creating}<StudioV3Create {token} {kind} {generation} companyId={parent?.id||''} companyName={parent?.name||''} onClose={()=>{creating=false;createLocked=false}} onCreated={finishCreate} onLock={v=>createLocked=v}/>{/if}
  {#if error}<p role="alert" class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>{/if}
  <div class="grid xl:grid-cols-[minmax(300px,1fr)_minmax(0,1.4fr)] gap-4 items-start">
   <section class="rounded-2xl border bg-white overflow-hidden" aria-label="Listado paginado">
    <div class="p-4 border-b flex justify-between items-center gap-2"><h2 class="font-extrabold">{kind==='companies'?'Expedientes':'Proyectos'}</h2><span class="text-xs text-slate-500">Hasta 20 por página</span></div>
    {#each rows as row (row.id)}
     <article class="p-4 border-b flex flex-wrap justify-between gap-3 items-center"><div class="min-w-0 flex-1"><p class="font-bold break-words">{row.name}{#if row.archived} <span class="text-xs text-slate-500">· Archivado</span>{/if}</p><p class="text-xs text-slate-500">{kind==='companies'?'Expediente':'Proyecto de ingeniería'}</p></div><div class="flex gap-2"><button type="button" class="rounded-lg border px-3 py-2 text-sm font-semibold" onclick={()=>openDetail(row)}>Ver ficha</button>{#if kind==='companies'}<button type="button" class="rounded-lg bg-teal-800 text-white px-3 py-2 text-sm font-semibold" onclick={()=>openCompany(row)}>Proyectos →</button>{/if}</div></article>
    {:else}{#if !busy}<p class="p-5 text-sm text-slate-500">No hay registros en esta página.</p>{/if}{/each}
    <footer class="flex items-center justify-between p-4 gap-3 text-sm"><button type="button" disabled={busy||pageInvalidated||index===0} class="border rounded-lg px-3 py-2 disabled:opacity-40" onclick={()=>{if(leaveAllowed())void fetchPage(index-1,cursors[index-1])}}>Anterior</button><span>Página {index+1}</span><button type="button" disabled={busy||pageInvalidated||!next} class="border rounded-lg px-3 py-2 disabled:opacity-40" onclick={()=>{if(next&&leaveAllowed())void fetchPage(index+1,next)}}>Siguiente</button></footer>
   </section>
   <section class="rounded-2xl border bg-white p-5 space-y-4 min-w-0" aria-label="Ficha individual">
    {#if detail}
     <div class="flex justify-between gap-3 items-start"><div><p class="text-xs uppercase tracking-wide text-teal-700 font-bold">Ficha individual</p><h2 class="text-xl font-extrabold break-words mt-1">{detail.record.name}</h2></div><button type="button" onclick={()=>{if(leaveAllowed())clearDetail()}} class="rounded-lg border px-3 py-2 text-sm">Cerrar</button></div>
     {#if lifecycleEnabled&&(detail.canArchive||pending?.changes.lifecycle)}
      <section class="rounded-xl border p-3 space-y-2">
       <p class="font-semibold text-sm">{detail.archived?'Registro archivado':'Registro activo'}</p>
       <p class="text-xs text-slate-600">Archivar conserva todos los datos. Los proyectos asociados no se archivan automáticamente.</p>
       <label class="block text-sm">Motivo<input class="block w-full border rounded-lg p-2" maxlength="500" bind:value={archiveReason} disabled={uploading||saving||!!pending||conflict}/></label>
       <button type="button" class="rounded-lg border px-3 py-2 text-sm" disabled={uploading||saving||dirty||conflict||(!!pending&&!pending.changes.lifecycle)} onclick={()=>{if(pending?.changes.lifecycle)void saveEdit();else archiveCurrent()}}>{pending?.changes.lifecycle?'Reintentar operación':detail.archived?'Reactivar':'Archivar'}</button>
       {#if pending?.changes.lifecycle}<button type="button" class="text-sm underline ml-2" onclick={recoverEdit}>Descargar cambios</button>{/if}
       <p role="status" class="text-sm">{saveStatus}</p>
      </section>
     {/if}
     {#if kind==='companies'}<div class="grid sm:grid-cols-2 gap-3">{#each [['Tipo',detail.record.type],['Teléfono',detail.record.phone],['Correo',detail.record.email],['Municipio',detail.record.municipality],['Provincia',detail.record.province],['Dirección',detail.record.address]] as [label,value]}<div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">{label}</p><p class="text-sm font-semibold break-words">{typeof value==='string'&&value?value:'Por registrar'}</p></div>{/each}</div>
     {#if editingAllowed}
      <form class="rounded-xl border p-4 space-y-3" onsubmit={e=>{e.preventDefault();void saveEdit()}}>
       <h3 class="font-bold">Editar expediente</h3>
       <label class="block text-sm">Nombre<input required maxlength="200" class="block w-full border rounded-lg p-2" bind:value={editName} oninput={scheduleSave} disabled={uploading||saving||!!pending||conflict}/></label>
       {#each Object.entries(companyFields) as [k,label]}
        <label class="block text-sm">{label}{#if k==='notes'}<textarea rows="3" maxlength="4000" class="block w-full border rounded-lg p-2" value={companyDraft[k]??detail.record[k]??''} disabled={uploading||saving||!!pending||conflict} oninput={e=>changeCompany(k,e.currentTarget.value)}></textarea>{:else}<input maxlength="500" class="block w-full border rounded-lg p-2" value={companyDraft[k]??detail.record[k]??''} disabled={uploading||saving||!!pending||conflict} oninput={e=>changeCompany(k,e.currentTarget.value)}/>{/if}</label>
       {/each}
       <label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={autoSave} onchange={scheduleSave} disabled={uploading||saving||!!pending||conflict}/> Autoguardado</label>
       <div class="flex flex-wrap gap-2"><button type="submit" disabled={uploading||saving||conflict||(!dirty&&!pending)||!!pending?.changes.lifecycle} class="rounded-lg bg-teal-800 text-white px-3 py-2 disabled:opacity-40">{pending?'Reintentar guardado':'Guardar ahora'}</button><button type="button" onclick={discardEdit} disabled={uploading||saving||!!pending||(!dirty&&!conflict)} class="border rounded-lg px-3 py-2 disabled:opacity-40">Descartar cambios</button>{#if locked||conflict}<button type="button" class="border rounded-lg px-3 py-2" onclick={recoverEdit}>Descargar cambios</button>{/if}</div>
       <p role="status" class="text-sm">{saveStatus||(dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p>
      </form>
     {/if}
     {:else}
      <div class="grid sm:grid-cols-2 gap-3"><div class="rounded-xl bg-slate-50 p-3"><p class="text-xs text-slate-500">Estado</p><p class="font-semibold">{detail.record.status||'Por registrar'}</p></div><div class="rounded-xl bg-slate-50 p-3"><p class="text-xs text-slate-500">Instalaciones</p><p class="font-semibold">{detail.record.sites.length}</p></div></div>
      {#if editingAllowed}
       <form class="rounded-xl border border-teal-200 p-4 space-y-3" onsubmit={e=>{e.preventDefault();void saveEdit()}}>
        <div class="flex flex-wrap justify-between items-center gap-2"><h3 class="font-bold">Datos del proyecto</h3><label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={autoSave} onchange={scheduleSave} disabled={uploading||saving||!!pending||conflict}/> Autoguardado</label></div>
        <label class="block text-sm font-semibold">Nombre<input class="mt-1 block w-full rounded-lg border p-3" required maxlength="200" bind:value={editName} oninput={scheduleSave} disabled={uploading||saving||!!pending||conflict}/></label>
        <label class="block text-sm font-semibold">Objetivo<textarea class="mt-1 block w-full rounded-lg border p-3" rows="3" maxlength="4000" bind:value={editObjective} oninput={scheduleSave} disabled={uploading||saving||!!pending||conflict}></textarea></label>
        {#if detail.technical.length}
         <div class="border-t pt-3 space-y-3">
          <h3 class="font-bold">Instalación · parámetros preliminares</h3>
          <label class="block text-sm">Instalación activa<select class="block w-full border rounded-lg p-2 mt-1" value={siteId} disabled={technicalDirty||saving||!!pending||conflict} onchange={e=>chooseSite(e.currentTarget.value)}>{#each detail.technical as cap (cap.siteId)}<option value={cap.siteId}>{detail.record.sites.find((x:any)=>x.id===cap.siteId)?.name||cap.siteId}</option>{/each}</select></label>
          {#if siteCap&&selectedSite}
           <p class="text-xs text-slate-600">Los cambios se guardan solo en esta instalación. Esta ficha no ejecuta el simulador ni valida el diseño. Las configuraciones avanzadas requieren el editor completo.</p>
           <div class="grid sm:grid-cols-2 gap-3">
            {#each siteCap.fields as field (field)}
             {@const spec=technicalFields[field]}
             <label class="block text-sm">{spec.label}
              {#if spec.min!==undefined}
               <input class="block w-full border rounded-lg p-2 mt-1" type="number" min={spec.min} max={spec.max} step={spec.integer?1:'any'} value={fieldDraft[field]??selectedSite[field]??''} disabled={uploading||saving||!!pending||conflict} oninput={e=>editField(field,e.currentTarget.value)}/>
              {:else}
               <textarea class="block w-full border rounded-lg p-2 mt-1" rows="2" maxlength="4000" value={fieldDraft[field]??selectedSite[field]??''} disabled={uploading||saving||!!pending||conflict} oninput={e=>editField(field,e.currentTarget.value)}></textarea>
              {/if}
             </label>
            {/each}
           </div>
           {#if siteCap.material&&Array.isArray(selectedSite.materials)&&selectedSite.materials.length}
            <h4 class="font-semibold">Partida manual existente</h4>
            <label class="block text-sm">Material<select class="block w-full border rounded-lg p-2 mt-1" value={materialId} disabled={Object.keys(materialDraft).length>0||saving||!!pending||conflict} onchange={e=>chooseMaterial(e.currentTarget.value)}><option value="">Selecciona una partida</option>{#each selectedSite.materials.filter((m:any)=>typeof m.id==='string') as m}<option value={m.id}>{m.name||m.id}</option>{/each}</select></label>
            {#if selectedMaterial}
             <label class="block text-sm">Cantidad ({selectedMaterial.unit||'ud'})<input class="block w-full border rounded-lg p-2 mt-1" type="number" min="0" max="1000000" step="any" value={materialDraft.qty??selectedMaterial.qty??''} disabled={uploading||saving||!!pending||conflict||selectedMaterial.installed!=null||selectedMaterial.spare!=null||!!selectedMaterial.designCatalogId} oninput={e=>editMaterial('qty',e.currentTarget.value)}/></label>
             <label class="block text-sm">Criterio / nota<textarea class="block w-full border rounded-lg p-2 mt-1" rows="2" maxlength="2000" value={materialDraft.note??selectedMaterial.note??''} disabled={uploading||saving||!!pending||conflict} oninput={e=>editMaterial('note',e.currentTarget.value)}></textarea></label>
             <p class="text-xs text-slate-600">Revisa el presupuesto y las cotizaciones si cambian las cantidades.</p>
            {/if}
           {/if}
          {/if}
         </div>
        {/if}
        <div class="flex flex-wrap items-center gap-2"><button type="submit" class="rounded-lg bg-teal-800 text-white px-4 py-2 font-bold disabled:opacity-40" disabled={uploading||saving||conflict||(!dirty&&!pending)||!!pending?.changes.lifecycle}>{pending&&!saving?'Reintentar guardado':saving?'Guardando…':'Guardar ahora'}</button><button type="button" onclick={discardEdit} disabled={uploading||saving||!!pending||(!dirty&&!conflict)} class="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">Descartar cambios</button>{#if locked||conflict}<button type="button" onclick={recoverEdit} class="rounded-lg border px-3 py-2 text-sm">Descargar cambios</button>{/if}</div>
        <p role="status" class="text-sm text-slate-600">{saveStatus|| (dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p>
        {#if conflict}<p class="text-xs text-amber-900">Descarga los cambios antes de descartarlos y vuelve a consultar la revisión actual. No se sobrescribirá automáticamente.</p>{/if}
       </form>
      {:else}<p class="text-sm whitespace-pre-wrap break-words">{detail.record.objective||'Sin objetivo registrado'}</p>{/if}
      {#each detail.record.sites as site}<div class="rounded-xl border p-3"><p class="font-bold">{site.name||'Instalación'}</p><p class="text-sm text-slate-600 mt-1">{Array.isArray(site.materials)?site.materials.length:0} partidas · {Array.isArray(site.images)?site.images.length:0} imágenes · {Array.isArray(site.files)?site.files.length:0} documentos</p></div>{/each}
      {#if assetsEnabled&&(detail.canManageAssets||pending?.changes.asset)}
       <section class="rounded-xl border p-4 space-y-3">
        <h3 class="font-bold">Añadir fotografía o documento</h3>
        <p class="text-xs text-slate-600">Imágenes y PDF de hasta 15 MiB. El archivo se verifica y luego se vincula a esta instalación. No se publica automáticamente.</p>
        <fieldset disabled={uploading||saving||!!pending||dirty||conflict} class="space-y-2">
         <label class="block text-sm">Instalación<select class="block w-full border rounded-lg p-2" bind:value={uploadSite}><option value="">Selecciona instalación</option>{#each detail.record.sites as site}<option value={site.id}>{site.name}</option>{/each}</select></label>
         <label class="block text-sm">Archivo<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif,application/pdf" class="block w-full border rounded-lg p-2" onchange={e=>uploadFile=e.currentTarget.files?.[0]||null}/></label>
         <label class="block text-sm">Descripción<input maxlength="1000" class="block w-full border rounded-lg p-2" bind:value={uploadCaption}/></label>
        </fieldset>
        <button type="button" disabled={uploading||saving||dirty||conflict||(pending?!pending.changes.asset:!uploadFile||!uploadSite)} class="rounded-lg bg-teal-800 text-white px-4 py-2 disabled:opacity-40" onclick={()=>{if(pending?.changes.asset)void saveEdit();else void addAttachment()}}>{uploading?'Subiendo…':pending?.changes.asset?'Reintentar vinculación':'Subir y vincular'}</button>
        {#if pending?.changes.asset}<button type="button" class="text-sm underline ml-2" onclick={recoverEdit}>Descargar operación pendiente</button>{/if}
        <p role="status" class="text-sm text-slate-600">{saveStatus}</p>
        {#if detail.canManageAssets}
         <h4 class="font-semibold text-sm">Retirar referencias actuales</h4>
         {#each removableAssets(detail) as file}
          <div class="flex justify-between gap-2 items-center border-t py-2"><span class="text-sm break-all">{file.name}</span><button type="button" disabled={uploading||saving||!!pending||dirty||conflict} class="text-red-800 text-sm border rounded px-2 py-1 disabled:opacity-40" onclick={()=>removeAttachment(file)}>Retirar</button></div>
         {:else}<p class="text-xs text-slate-500">No hay referencias independientes disponibles para retirar.</p>{/each}
        {/if}
       </section>
      {/if}
      <h3 class="font-bold">Archivos del proyecto ({files.length})</h3><p class="text-xs text-slate-500">Se recuperan exclusivamente al abrirlos o descargarlos.</p>
      {#each files as file (file.hash)}<div class="rounded-lg border p-3 flex flex-wrap justify-between items-center gap-2"><div class="min-w-0"><p class="text-sm font-semibold break-words">{file.name}</p><p class="text-xs text-slate-500">{file.site}</p></div><div class="flex gap-2">{#if file.kind==='image'}<button type="button" class="border rounded-lg px-3 py-2 text-sm" disabled={!!fileBusy} onclick={()=>openFile(file)}>Ver</button>{/if}<button type="button" disabled={!!fileBusy} class="border rounded-lg px-3 py-2 text-sm" onclick={()=>openFile(file,true)}>Descargar</button></div></div>{:else}<p class="text-sm text-slate-500">Sin adjuntos referenciados.</p>{/each}
      {#if preview}<div class="rounded-xl border p-3 space-y-2"><div class="flex justify-between items-center gap-2"><p class="font-semibold text-sm break-all">{preview.name}</p><button type="button" onclick={closePreview} class="text-sm underline">Cerrar archivo</button></div>{#if preview.type.startsWith('image/')}<img src={preview.url} alt={preview.name} class="max-h-[440px] w-full object-contain"/>{:else}<p class="text-sm text-slate-600">Archivo preparado para descarga.</p>{/if}<a href={preview.url} download={preview.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,160)||'adjunto'} class="text-teal-800 font-semibold text-sm underline">Guardar archivo</a></div>{/if}
     {/if}
    {:else}<div class="py-12 text-center"><h2 class="font-bold text-lg">{detailBusy?'Abriendo ficha…':'Selecciona un expediente o proyecto'}</h2><p class="text-sm text-slate-500 mt-2">No se descarga el espacio completo ni sus fotografías.</p></div>{/if}
   </section>
  </div>
  {#if sourceRevision}<p class="text-xs text-slate-500">Revisión QA: {sourceRevision}</p>{/if}
 </main>
</section>
