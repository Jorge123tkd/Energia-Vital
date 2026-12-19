<script lang="ts">
 import { onMount,untrack } from 'svelte';
 import { apiRequest } from '../lib/api';
 let {token,projects,scopeQuery='',fixedProject=''}:{token:string;projects:{id:string;name:string}[];scopeQuery?:string;fixedProject?:string}=$props();
 type Proposal={id:string;project_id:string;kind:'catalog'|'gallery';title:string;summary:string;source_section_id:string|null;consent_reference:string|null;status:string;created_by:string};
 let proposals=$state<Proposal[]>([]),project=$state(untrack(()=>fixedProject)),kind=$state<'catalog'|'gallery'>(untrack(()=>scopeQuery?'gallery':'catalog')),title=$state(''),summary=$state(''),source=$state(''),consent=$state(''),reviewId=$state(''),reviewNote=$state(''),next=$state<string|null>(null),pendingId=$state(''),busy=$state(false),error=$state(''),message=$state('');
 let generation=0,materialGeneration=0;
 let loaded=$state(false),accessDenied=$state(false);
 function revoke(){generation++;materialGeneration++;accessDenied=true;proposals=[];next=null;loaded=false;reviewId='';reviewNote='';materials=[];materialLoading=false;project='';title='';summary='';source='';consent='';pendingId='';busy=false;}
 function denied(e:unknown){return [401,403].includes((e as {status?:number})?.status||0)}
 function acceptPage(r:any,more=false){if(!Array.isArray(r.proposals)||scopeQuery&&r.proposals.some((p:Proposal)=>p.project_id!==fixedProject))throw Error('Respuesta incompleta o ajena al proyecto.');const cursor=r.next==null?null:String(r.next);if(more&&cursor&&cursor===next)throw Error('Paginación inválida. Reintenta la consulta.');proposals=more?[...proposals,...r.proposals]:r.proposals;next=cursor;loaded=true;accessDenied=false;}
 async function refreshAfterWrite(){try{const r=await api('publication-proposals'+(scopeQuery|| (project?'?project='+encodeURIComponent(project):'')));acceptPage(r)}catch(e){if(denied(e))revoke();proposals=[];next=null;loaded=false;error='Registro confirmado; no se pudo actualizar el listado. Pulsa Actualizar sugerencias.';}}
 let materials=$state<{id:string;name:string}[]>([]),materialLoading=$state(false),materialError=$state('');
 const api=(path:string,body?:unknown)=>apiRequest('/api/studio/v1/'+path,{headers:{Authorization:'Bearer '+token},...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
 async function load(more=false){
  const run=++generation;busy=true;error='';message='';if(!more){proposals=[];next=null;loaded=false;reviewId='';reviewNote='';}
  try{
   const search=new URLSearchParams(scopeQuery);
   if(project)search.set('project',project);
   if(more&&next)search.set('after',next);
   const r=await api('publication-proposals'+(search.size?'?'+search:''));
   if(run!==generation)return;
   acceptPage(r,more);
  }catch(e){if(run===generation){if(denied(e))revoke();if(!more||denied(e)){proposals=[];next=null;loaded=false;reviewId='';reviewNote='';}error=(e as Error&{status?:number}).status===503?'Propuestas todavía no habilitadas.':(e as Error).message||'No se pudo consultar.'}}
  finally{if(run===generation)busy=false}
 }
 async function loadMaterials(){
  const run=++materialGeneration;materials=[];source='';materialError='';materialLoading=false;
  if(accessDenied||!project||kind!=='catalog')return;
  materialLoading=true;
  try{
   if(scopeQuery){
    const q=new URLSearchParams(scopeQuery),d=q.get('dossier'),g=q.get('generation'),rev=q.get('revision');
    if(project!==fixedProject||q.get('project')!==project||!d||!g||!rev)throw Error('Contexto V2 incompleto.');
    const response=await apiRequest('/api/studio/v2/engineering/dossiers/'+encodeURIComponent(d)+'/projects/'+encodeURIComponent(project)+'?'+new URLSearchParams({generation:g,view:'commercial'}),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    if(run!==materialGeneration)return;
    if(response.generation!==g||response.dossier!==d||response.revision!==rev||response.project?.id!==project||response.company?.archived!==false||!Array.isArray(response.project.sites))throw Error('El proyecto cambió. Vuelve a abrir su revisión vigente.');
    const eligible:{id:string;name:string}[]=[];
    for(const site of response.project.sites){
     if(typeof site?.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(site.id)||!Array.isArray(site.materials))continue;
     for(const m of site.materials){
      if(typeof m?.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(m.id)||typeof m.name!=='string'||!m.name.trim()||m.catalogId!==''||site.materials.filter((x:any)=>x?.id===m.id).length!==1)continue;
      eligible.push({id:'v2:'+JSON.stringify([g,d,rev,site.id,m.id]),name:(site.name||site.id)+' · '+m.name});
     }
    }
    materials=eligible.sort((a,b)=>a.name.localeCompare(b.name,'es'));return;
   }
   const target='projects/'+encodeURIComponent(project)+'/sections';
   const r=await api(target);
   if(!Array.isArray(r.sections))throw Error('No se pudieron consultar los materiales compartidos.');
   const rows=r.sections.filter((s:any)=>/^material-[A-Za-z0-9_-]{1,75}$/.test(s.section_id));
   const eligible:{id:string;name:string}[]=[];
   for(let i=0;i<rows.length;i+=8){
    if(run!==materialGeneration)return;
    const batch=await Promise.all(rows.slice(i,i+8).map((s:any)=>api(target+'/'+encodeURIComponent(s.section_id))));
    for(const s of batch)if(s.body?.productId===null&&typeof s.body.name==='string')eligible.push({id:s.section_id,name:s.body.name});
   }
   if(run===materialGeneration)materials=eligible.sort((a,b)=>a.name.localeCompare(b.name,'es'));
  }catch(e){if(run===materialGeneration){if(denied(e)){revoke();error=(e as Error).message||'Acceso no autorizado.'}else materialError=(e as Error).message||'No se pudieron consultar los materiales.'}}
  finally{if(run===materialGeneration)materialLoading=false}
 }
 async function create(){
  if(busy||accessDenied)return;busy=true;error='';message='';
  try{
   if(!project||scopeQuery&&project!==fixedProject)throw Error('Selecciona un proyecto autorizado.');
   if(kind==='catalog'&&!materials.some(m=>m.id===source))throw Error('Selecciona un material compartido sin producto publicado.');
   if(kind==='gallery'&&consent.trim().length<12)throw Error('Identifica el documento de consentimiento antes de crear la sugerencia.');
   if(!pendingId)pendingId=crypto.randomUUID();
   await api('publication-proposals'+scopeQuery,{id:pendingId,projectId:project,kind,sourceSectionId:kind==='catalog'?source.trim():null,title:title.trim(),summary:summary.trim(),consentReference:kind==='gallery'?consent.trim():null});
   pendingId='';title='';summary='';source='';consent='';message='Sugerencia guardada para revisión interna. No se ha publicado nada.';
   // Avoid stale older listing if the new entry appeared asynchronously.
   await refreshAfterWrite();
  }catch(e){if(denied(e))revoke();error=(e as Error&{status?:number}).status===503?'El flujo comercial aún no está habilitado.':(e as Error).message||'No se confirmó la propuesta. Reintenta con el mismo formulario.'}
  finally{busy=false}
 }
 async function decide(id:string,decision:'accept'|'reject'){
  if(busy||accessDenied)return;busy=true;error='';message='';
  try{
   if(scopeQuery&&!proposals.some(p=>p.id===id&&p.project_id===fixedProject&&(p.kind==='gallery'||p.source_section_id?.startsWith('v2:'))))throw Error('Solo se revisan sugerencias V2 de este proyecto.');
   if(reviewNote.trim().length<8)throw Error('Escribe un motivo de al menos ocho caracteres.');
   await api('admin/publication-proposals/'+encodeURIComponent(id)+'/decision'+scopeQuery,{decision,note:reviewNote.trim()});
   reviewId='';reviewNote='';
   message=decision==='accept'?'Aceptada para evaluación comercial; aún no se publica.':'Sugerencia rechazada y conservada en el historial.';
   await refreshAfterWrite();
  }catch(e){if(denied(e))revoke();error=(e as Error&{status?:number}).status===503?'Revisión todavía no habilitada.':(e as Error).message||'Decisión no confirmada.'}
  finally{busy=false}
 }
 onMount(()=>{void load();return()=>{generation++;materialGeneration++}});
</script>
<section class="space-y-4" aria-label="Sugerencias comerciales">
 <div><h4 class="text-lg font-extrabold">Sugerencias de catálogo y galería</h4><p class="text-sm text-slate-500">Solo propuestas internas. Ni la aprobación ni el consentimiento registrado publican imágenes, productos, precios o datos del cliente.</p></div>
 <label class="text-sm font-semibold block">Proyecto
  <select aria-label="Proyecto" class="block w-full border rounded-lg p-2 mt-1" value={project} disabled={busy||materialLoading||accessDenied||!!scopeQuery} onchange={e=>{project=e.currentTarget.value;pendingId='';void load();void loadMaterials()}}>
   <option value="">Todos los proyectos / seleccionar para proponer</option>{#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
  </select>
 </label>
 {#if !accessDenied}<form class="space-y-3 border rounded-xl p-4" onsubmit={e=>{e.preventDefault();void create()}}>
  {#if scopeQuery}<p class="text-sm text-slate-600">Catálogo: materiales sin ficha vinculada de la revisión confirmada. Galería: consentimiento documentado. Las sugerencias antiguas de catálogo solo se consultan.</p>{/if}
  <label class="block text-sm font-semibold">Tipo<select aria-label="Tipo" class="block w-full border rounded-lg p-2 mt-1" bind:value={kind} disabled={busy} onchange={()=>{pendingId='';void loadMaterials()}}><option value="catalog">Artículo para catálogo</option><option value="gallery">Proyecto para galería</option></select></label>
  <label class="block text-sm font-semibold">Título<input required minlength="3" maxlength="160" class="block w-full border rounded-lg p-2 mt-1" bind:value={title}/></label>
  <label class="block text-sm font-semibold">Descripción interna<textarea maxlength="600" rows="3" class="block w-full border rounded-lg p-2 mt-1" bind:value={summary}></textarea></label>
  {#if kind==='catalog'}<label class="block text-sm font-semibold">Material técnico sin producto publicado<select required disabled={busy||materialLoading||!materials.length} class="block w-full border rounded-lg p-2 mt-1" bind:value={source}><option value="">Seleccionar material</option>{#each materials as m (m.id)}<option value={m.id}>{m.name}</option>{/each}</select></label>
  {#if materialLoading}<p role="status" class="text-sm">Consultando materiales compartidos…</p>{:else if materialError}<p role="alert" class="text-sm text-amber-900">{materialError}</p>{:else if project&&!materials.length}<p class="text-sm text-slate-600">{scopeQuery?'No hay materiales elegibles con identificador válido y sin ficha vinculada en esta revisión.':'No hay materiales elegibles. Comparte primero los materiales desde Colaboración y permisos.'}</p>{/if}
  <button type="button" disabled={!project||busy||materialLoading} class="text-sm underline" onclick={loadMaterials}>Actualizar materiales</button>
  {:else}<label class="block text-sm font-semibold">Referencia del consentimiento documentado<input required minlength="12" maxlength="200" placeholder="Documento firmado o autorización verificable" class="block w-full border rounded-lg p-2 mt-1" bind:value={consent}/></label>{/if}
  <button data-bn-action="save" type="submit" disabled={busy||!project||(kind==='catalog'&&(materialLoading||!source||!!materialError))} class="rounded-lg bg-teal-800 text-white font-semibold px-4 py-2">Guardar sugerencia interna</button>
 </form>{/if}
 {#if error}<p role="alert" class="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">{error}</p>{/if}
 {#if message}<p role="status" class="rounded-lg bg-teal-50 text-teal-900 p-3 text-sm">{message}</p>{/if}
 <button type="button" class="border rounded-lg p-2 text-sm" disabled={busy} onclick={()=>load()}>Actualizar sugerencias</button>
 {#if busy}<p role="status" class="text-sm text-slate-500">Consultando sugerencias…</p>{:else if loaded&&!proposals.length&&!error}<p class="text-sm text-slate-500">No hay sugerencias registradas.</p>{/if}
 {#each proposals as p (p.id)}
  <article class="border rounded-xl p-3 space-y-2 text-sm break-words">
   <p class="font-bold">{p.title} · {p.kind==='catalog'?'Catálogo':'Galería'}</p>
   <p>{p.summary}</p><p class="text-xs text-slate-500">Proyecto {p.project_id} · Estado {p.status} · Creado por {p.created_by}</p>
   {#if p.status==='suggested'&&(!scopeQuery||p.kind==='gallery'||p.source_section_id?.startsWith('v2:'))}
    <button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={()=>{reviewId=p.id;reviewNote=''}}>Revisar</button>
    {#if reviewId===p.id}
     <label class="block font-semibold">Motivo de decisión<textarea required minlength="8" rows="2" class="block w-full border rounded-lg p-2 mt-1" bind:value={reviewNote}></textarea></label>
     <div class="flex gap-2 flex-wrap"><button type="button" disabled={busy} class="bg-teal-800 text-white rounded-lg px-3 py-2" onclick={()=>decide(p.id,'accept')}>Aceptar para evaluación</button><button type="button" disabled={busy} class="border rounded-lg px-3 py-2" onclick={()=>decide(p.id,'reject')}>Rechazar</button></div>
    {/if}
   {/if}
  </article>
 {/each}
 {#if next}<button type="button" class="text-teal-800 underline" disabled={busy} onclick={()=>load(true)}>Cargar más</button>{/if}
</section>
