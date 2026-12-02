<script lang="ts">
 import {onMount,onDestroy} from 'svelte';
 import {apiRequest} from '../lib/api';
 import {listPath,detailPath,pageResult,detailResult,attachments,attachmentResult,type Kind,type Cursor,type Entry,type Detail,type Attachment} from '../lib/studio-v3-reader';
 let {token,account,onExit,onLogout}:{token:string;account:{email:string;role:string};onExit:()=>void;onLogout:()=>Promise<void>}=$props();
 let kind=$state<Kind>('companies'),rows=$state<Entry[]>([]),search=$state(''),appliedSearch=$state(''),parent=$state<Entry|null>(null),next=$state<Cursor|null>(null),cursors=$state<(Cursor|null)[]>([null]),index=$state(0),generation=$state(''),sourceRevision=$state(''),busy=$state(false),detailBusy=$state(false),error=$state(''),detail=$state<Detail|null>(null),fileBusy=$state(''),preview=$state<{url:string;name:string;type:string}|null>(null);
 let seq=0,detailSeq=0,fileSeq=0;let listAbort:AbortController|null=null,detailAbort:AbortController|null=null,fileAbort:AbortController|null=null;
 const auth=()=>({Authorization:'Bearer '+token});
 const request=(path:string,signal:AbortSignal)=>apiRequest(path,{headers:auth(),cache:'no-store',signal});
 let files=$derived(detail&&kind==='projects'?attachments(detail.record):[]);
 function closePreview(){if(preview)URL.revokeObjectURL(preview.url);preview=null}
 function clearDetail(){detailSeq++;fileSeq++;detailAbort?.abort();fileAbort?.abort();detailBusy=false;fileBusy='';detail=null;closePreview()}
 async function fetchPage(target:number,after:Cursor|null,reset=false){
  const run=++seq;listAbort?.abort();listAbort=new AbortController();clearDetail();busy=true;error='';
  if(reset){rows=[];next=null;}
  try{
   const result=pageResult(await request(listPath(kind,appliedSearch,parent?.id||null,after),listAbort.signal),generation||undefined);
   if(run!==seq)return;
   generation=result.generation;sourceRevision=result.sourceRevision;rows=result.records;next=result.next;index=target;cursors=[...cursors.slice(0,target),after];
  }catch(e){if(run===seq)error=(e as Error).message||'No se pudo consultar el listado.'}
  finally{if(run===seq)busy=false}
 }
 function resetList(refreshGeneration=false){if(refreshGeneration)generation='';appliedSearch=search.trim();index=0;cursors=[null];void fetchPage(0,null,true)}
 function switchKind(value:Kind){kind=value;parent=null;search='';resetList()}
 function openCompany(row:Entry){parent=row;kind='projects';search='';resetList()}
 async function openDetail(row:Entry){
  clearDetail();const run=++detailSeq;detailAbort=new AbortController();detailBusy=true;error='';
  try{const result=detailResult(await request(detailPath(kind,row.id),detailAbort.signal),kind,row.id,generation);if(run===detailSeq){if(result.revision!==row.revision)throw Error('La revisión cambió. Actualiza el listado.');detail=result;}}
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
 onMount(()=>resetList());onDestroy(()=>{seq++;clearDetail();listAbort?.abort()});
</script>
<section class="min-h-screen bg-slate-50 text-slate-900" aria-label="Explorador de expedientes v3">
 <header class="bg-[#154d48] text-white p-5 flex flex-wrap items-center justify-between gap-3"><div><p class="text-xs tracking-widest uppercase text-teal-100">EV Pro Studio · Pruebas QA</p><h1 class="text-2xl font-extrabold">Espacio de ingeniería</h1></div><div class="flex items-center gap-3 flex-wrap"><span class="text-xs">{account.email}</span><button type="button" onclick={onExit} class="border border-white/50 rounded-lg px-3 py-2 text-sm">Volver a Bonaire</button><button type="button" onclick={onLogout} class="border border-white/50 rounded-lg px-3 py-2 text-sm">Cerrar sesión</button></div></header>
 <main class="max-w-[1500px] mx-auto p-4 sm:p-6 space-y-4">
  <p class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Modo de prueba de solo lectura. Los datos reales y el editor anterior no se modifican.</p>
  <div class="flex flex-wrap justify-between items-center gap-3"><nav class="flex gap-2" aria-label="Tipo de registro"><button type="button" class="rounded-xl px-4 py-2 font-semibold {kind==='companies'?'bg-teal-800 text-white':'border bg-white'}" onclick={()=>switchKind('companies')}>Expedientes</button><button type="button" class="rounded-xl px-4 py-2 font-semibold {kind==='projects'?'bg-teal-800 text-white':'border bg-white'}" onclick={()=>switchKind('projects')}>Proyectos</button></nav><button type="button" disabled={busy} class="rounded-xl border bg-white px-4 py-2 text-sm font-semibold" onclick={()=>resetList(true)}>Actualizar listado</button></div>
  {#if parent}<div class="flex items-center flex-wrap gap-2 text-sm"><button type="button" onclick={()=>switchKind('companies')} class="text-teal-800 underline">Expedientes</button><span>›</span><strong>{parent.name}</strong><span>· Proyectos asociados</span></div>{/if}
  <form class="flex gap-2 rounded-xl border bg-white p-3" onsubmit={e=>{e.preventDefault();resetList()}}><input class="flex-1 min-w-0 rounded-lg border p-3" aria-label="Buscar por nombre" placeholder="Buscar por el inicio del nombre…" maxlength="100" bind:value={search}/><button type="submit" class="bg-teal-800 text-white rounded-lg px-4 font-bold">Buscar</button></form>
  {#if busy||detailBusy||fileBusy}<div class="h-1 rounded bg-teal-100 overflow-hidden" role="status" aria-label={busy?'Consultando listado':detailBusy?'Abriendo registro':'Descargando archivo'}><div class="h-full w-1/3 bg-teal-600 animate-pulse"></div></div>{/if}
  {#if error}<p role="alert" class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>{/if}
  <div class="grid xl:grid-cols-[minmax(300px,1fr)_minmax(0,1.4fr)] gap-4 items-start">
   <section class="rounded-2xl border bg-white overflow-hidden" aria-label="Listado paginado">
    <div class="p-4 border-b flex justify-between items-center gap-2"><h2 class="font-extrabold">{kind==='companies'?'Expedientes':'Proyectos'}</h2><span class="text-xs text-slate-500">Hasta 20 por página</span></div>
    {#each rows as row (row.id)}
     <article class="p-4 border-b flex flex-wrap justify-between gap-3 items-center"><div class="min-w-0 flex-1"><p class="font-bold break-words">{row.name}</p><p class="text-xs text-slate-500">{kind==='companies'?'Expediente':'Proyecto de ingeniería'}</p></div><div class="flex gap-2"><button type="button" class="rounded-lg border px-3 py-2 text-sm font-semibold" onclick={()=>openDetail(row)}>Ver ficha</button>{#if kind==='companies'}<button type="button" class="rounded-lg bg-teal-800 text-white px-3 py-2 text-sm font-semibold" onclick={()=>openCompany(row)}>Proyectos →</button>{/if}</div></article>
    {:else}{#if !busy}<p class="p-5 text-sm text-slate-500">No hay registros en esta página.</p>{/if}{/each}
    <footer class="flex items-center justify-between p-4 gap-3 text-sm"><button type="button" disabled={busy||index===0} class="border rounded-lg px-3 py-2 disabled:opacity-40" onclick={()=>fetchPage(index-1,cursors[index-1])}>Anterior</button><span>Página {index+1}</span><button type="button" disabled={busy||!next} class="border rounded-lg px-3 py-2 disabled:opacity-40" onclick={()=>{if(next)void fetchPage(index+1,next)}}>Siguiente</button></footer>
   </section>
   <section class="rounded-2xl border bg-white p-5 space-y-4 min-w-0" aria-label="Ficha individual">
    {#if detail}
     <div class="flex justify-between gap-3 items-start"><div><p class="text-xs uppercase tracking-wide text-teal-700 font-bold">Ficha individual</p><h2 class="text-xl font-extrabold break-words mt-1">{detail.record.name}</h2></div><button type="button" onclick={clearDetail} class="rounded-lg border px-3 py-2 text-sm">Cerrar</button></div>
     {#if kind==='companies'}<div class="grid sm:grid-cols-2 gap-3">{#each [['Tipo',detail.record.type],['Teléfono',detail.record.phone],['Correo',detail.record.email],['Municipio',detail.record.municipality],['Provincia',detail.record.province],['Dirección',detail.record.address]] as [label,value]}<div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">{label}</p><p class="text-sm font-semibold break-words">{typeof value==='string'&&value?value:'Por registrar'}</p></div>{/each}</div>
     {:else}
      <div class="grid sm:grid-cols-2 gap-3"><div class="rounded-xl bg-slate-50 p-3"><p class="text-xs text-slate-500">Estado</p><p class="font-semibold">{detail.record.status||'Por registrar'}</p></div><div class="rounded-xl bg-slate-50 p-3"><p class="text-xs text-slate-500">Instalaciones</p><p class="font-semibold">{detail.record.sites.length}</p></div></div>
      <p class="text-sm whitespace-pre-wrap break-words">{detail.record.objective||'Sin objetivo registrado'}</p>
      {#each detail.record.sites as site}<div class="rounded-xl border p-3"><p class="font-bold">{site.name||'Instalación'}</p><p class="text-sm text-slate-600 mt-1">{Array.isArray(site.materials)?site.materials.length:0} partidas · {Array.isArray(site.images)?site.images.length:0} imágenes · {Array.isArray(site.files)?site.files.length:0} documentos</p></div>{/each}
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
