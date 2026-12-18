<script lang="ts">
 import {askEditor as askStudioDialog} from '../lib/proview/dialog.js';
 const askStudio=(text:string)=>askStudioDialog(text,{titleText:'Bonaire · Confirmación',accept:'Confirmar'});
 import {onMount} from 'svelte';
 import {apiRequest,ADMIN_TOKEN_KEY,isDesktopStudio} from '../lib/api';
 import {savedProjects,previewTechnicalRows,reviewTeamChanges,applyTeamChanges,v2ShareSource,scopedTeamEdits,type TeamChange} from '../lib/studio-technical-share.js';
 import {projectPath,validateProject,prepareProjectWrite,applyScopedEdits,confirmedWrite} from '../lib/studio-v2-editor.js';
 let {token,projects,onRefresh,scopeQuery='',fixedProject='',onLock}:{token:string;projects:{id:string;name:string}[];onRefresh:()=>Promise<void>;scopeQuery?:string;fixedProject?:string;onLock?:(locked:boolean)=>void}=$props();
 type Project={id:string;name:string};
 type Row={id:string;site:string;kind:string;body:{title?:string;name?:string;quantity?:number;unit?:string;status?:string;dueDate?:string;productId?:null}};
 type Skip={site:string;kind:string;reason:string};
 let source=$state<any>(null),available=$state<Project[]>([]),selected=$state(''),rows=$state<Row[]>([]),skipped=$state<Skip[]>([]),checked=$state<string[]>([]),existing=$state<string[]>([]),reviewed=$state(false),busy=$state(false),error=$state(''),message=$state(''),rev=$state('');
 let mergePending=$state<any>(null),reopenRequired=$state(false);
 let changes=$state<TeamChange[]>([]),approved=$state<string[]>([]),acceptReview=$state(false);
 function revokeIfDenied(e:unknown){if(![401,403].includes((e as {status?:number})?.status||0))return;source=null;available=[];selected='';rev='';rows=[];skipped=[];checked=[];existing=[];reviewed=false;changes=[];approved=[];acceptReview=false;}
 function call(path:string,method='GET',body?:unknown){
  if(!token||(!isDesktopStudio()&&sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token))throw Error('Sesión cambiada. Abre Studio nuevamente.');
  return apiRequest('/api/studio/v1/'+path,{method,headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(30000),...(body===undefined?{}:{body:JSON.stringify(body)})});
 }
 const scopedTarget=()=>{
  const q=new URLSearchParams(scopeQuery),d=q.get('dossier'),g=q.get('generation'),revision=q.get('revision');
  if(!d||!g||!revision||q.get('project')!==fixedProject||!fixedProject)throw Error('Contexto V2 incompleto');
  return {d,g,revision,path:projectPath(d,fixedProject,g)};
 };
 const sectionCall=(path:string,method='GET',body?:unknown)=>call(path+scopeQuery,method,body);
 async function currentProject(){
  const t=scopedTarget();
  if(!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Error('Sesión cambiada.');
  const r=validateProject(await apiRequest(t.path,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(30000)}),t.d,fixedProject,t.g);
  if(sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambiada'),{status:401});
  if(r.revision!==t.revision)throw Error('La revisión cambió. Regresa al directorio y abre el proyecto nuevamente.');
  return r;
 }
 async function savedSource(){
  if(!scopeQuery)return call('engineering/manifest');
  const r=await currentProject();return {snapshot:v2ShareSource(r.project),rev:r.revision};
 }
 async function load(){
  if(busy||mergePending||reopenRequired)return;busy=true;error='';message='';source=null;available=[];selected='';rows=[];checked=[];skipped=[];reviewed=false;existing=[];changes=[];approved=[];acceptReview=false;
  try{const saved=await savedSource();source=saved.snapshot;rev=saved.rev;available=savedProjects(source);if(scopeQuery)selected=fixedProject}
  catch(e){revokeIfDenied(e);error=(e as Error).message||'No se pudo consultar ingeniería guardada.'}
  finally{busy=false}
 }
 $effect(()=>{onLock?.(!!scopeQuery&&(busy||!!mergePending))});
 onMount(()=>{void load();return()=>onLock?.(false)});
 async function abandonPending(){if(!mergePending||busy||!await askStudio('La incorporación podría haberse guardado. ¿Abandonar el reintento y volver a consultar el proyecto?'))return;mergePending=null;reopenRequired=true;changes=[];approved=[];acceptReview=false;error='';message='Resultado anterior no confirmado. Regresa al directorio y comprueba la revisión guardada antes de continuar.';}
 async function preview(){
  if(busy||!selected||mergePending||reopenRequired)return;busy=true;error='';message='';rows=[];checked=[];skipped=[];reviewed=false;existing=[];
  try{
   const result=await previewTechnicalRows(source,selected);
   rows=result.rows;skipped=result.skipped;
   try{const central=await sectionCall('projects/'+encodeURIComponent(selected)+'/sections');if(!Array.isArray(central.sections))throw Error('Respuesta incompleta de secciones.');existing=central.sections.map((s:any)=>s.section_id)}
   catch(e){if((e as Error&{status?:number}).status!==404)throw e}
  }catch(e){revokeIfDenied(e);rows=[];error=(e as Error).message||'No se pudo preparar el proyecto.'}
  finally{busy=false}
 }
 async function readTeam(){
  if(busy||!selected||mergePending||reopenRequired)return;
  busy=true;error='';message='';changes=[];approved=[];acceptReview=false;rows=[];checked=[];reviewed=false;existing=[];skipped=[];
  try{
   const manifest=await savedSource();
   source=manifest.snapshot;rev=manifest.rev;available=savedProjects(source);
   const target='projects/'+encodeURIComponent(selected)+'/sections';
   const result=await sectionCall(target);if(!Array.isArray(result.sections))throw Error('Respuesta incompleta de secciones.');
   const known=new Set((await previewTechnicalRows(source,selected)).rows.map(r=>r.id));
   const records=[];
   for(const section of result.sections||[])if(known.has(section.section_id))records.push(await sectionCall(target+'/'+encodeURIComponent(section.section_id)));
   changes=(await reviewTeamChanges(source,selected,records)).changes;
   if(!changes.length)message='No hay diferencias pendientes en las filas vinculadas.';
  }catch(e){revokeIfDenied(e);error=(e as Error).message||'No se pudieron revisar los cambios.'}
  finally{busy=false}
 }
 async function mergeTeam(){
  if(busy||reopenRequired||!mergePending&&(!acceptReview||!approved.length))return;
  busy=true;error='';message='';
  try{
   if(scopeQuery){
    const t=scopedTarget();
    if(!mergePending){
     const original=await currentProject();if(original.revision!==rev)throw Error('La revisión cambió.');
     const chosen=changes.filter(c=>approved.includes(c.id));const records=[];
     for(const c of chosen){const record=await sectionCall('projects/'+encodeURIComponent(selected)+'/sections/'+encodeURIComponent(c.id));if(record.revision!==c.revision)throw Error('El equipo cambió una fila. Revisa nuevamente.');records.push(record)}
     const edits=await scopedTeamEdits(original.project,records,chosen);
     mergePending={...prepareProjectWrite(applyScopedEdits(original.project,edits),t.d,rev),teamRows:records.map(record=>({id:record.section_id,revision:record.revision,body:JSON.stringify(record.body)}))};
    }
    const payload=mergePending;
    if(sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambiada'),{status:401});
    confirmedWrite(await apiRequest(t.path,{method:'PUT',headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(30000),body:JSON.stringify(payload)}),payload);
    mergePending=null;reopenRequired=true;message='Cambios incorporados. Regresa al directorio y vuelve a abrir el proyecto para cargar la nueva revisión.';changes=[];approved=[];acceptReview=false;rows=[];checked=[];reviewed=false;return;
   }
   const current=await call('engineering/manifest');
   if(current.rev!==rev)throw Error('El expediente cambió. Consulta de nuevo los cambios del equipo.');
   const chosen=changes.filter(c=>approved.includes(c.id));
   const records=[];
   for(const c of chosen){
    const record=await call('projects/'+encodeURIComponent(selected)+'/sections/'+encodeURIComponent(c.id));
    if(record.revision!==c.revision)throw Error('El equipo modificó una fila después de la revisión. Consulta nuevamente.');
    records.push(record);
   }
   const fresh=(await reviewTeamChanges(current.snapshot,selected,records)).changes;
   if(JSON.stringify(fresh)!==JSON.stringify(chosen))throw Error('Los cambios actuales no coinciden con la selección revisada.');
   const result=await applyTeamChanges(current.snapshot,selected,fresh),next=crypto.randomUUID();
   const receipt=await call('engineering/manifest','PUT',{snapshot:result.snapshot,expected:current.rev,rev:next});
   if(receipt.ok!==true||receipt.rev!==next)throw Error('No se confirmó el expediente actualizado');
   source=result.snapshot;rev=next;message='Cambios incorporados al expediente: '+result.applied.length+'. La ingeniería consultará automáticamente la nueva revisión.';
   changes=[];approved=[];acceptReview=false;rows=[];checked=[];reviewed=false;
  }catch(e){if([400,401,403,409,413,422].includes((e as {status?:number})?.status||0))mergePending=null;revokeIfDenied(e);error=(e as Error).message||'No se confirmó la incorporación.';if(mergePending)error+=' · Reintenta la misma operación para confirmar el recibo.'}
  finally{busy=false}
 }
 async function share(){
  if(busy||!selected||!reviewed||!checked.length||mergePending||reopenRequired)return;
  busy=true;error='';message='';let sent=0,already=0;
  try{
   const current=await savedSource();
   if(current.rev!==rev)throw Error('El expediente de ingeniería cambió. Vuelve a cargar y revisar antes de compartir.');
   const project=available.find(p=>p.id===selected);
   if(!project)throw Error('Proyecto no disponible');
   const items=rows.filter(r=>checked.includes(r.id)&&!existing.includes(r.id));
   if(!items.length)throw Error('No hay filas nuevas seleccionadas');
   const target='projects/'+encodeURIComponent(project.id);
   // Reuse the original project ID; never match by name or overwrite a row.
   try{await sectionCall(target+'/sections')}catch(e){
    if(scopeQuery)throw e;
    if((e as Error&{status?:number}).status!==404)throw e;
    await call('projects','POST',{id:project.id,name:project.name});
   }
   for(const item of items){
    const path=target+'/sections/'+encodeURIComponent(item.id);
    try{await sectionCall(path);already++;existing=[...existing,item.id];continue}
    catch(e){if((e as Error&{status?:number}).status!==404)throw e}
    await sectionCall(path,'PUT',{operationId:crypto.randomUUID(),baseRevision:0,data:item.body});
    sent++;existing=[...existing,item.id];
   }
   message='Filas nuevas compartidas: '+sent+' · Existentes conservadas: '+already+'. Asigna las cuentas del equipo en Personal y asignaciones.';
   checked=[];reviewed=false;await onRefresh();
  }catch(e){revokeIfDenied(e);error=(e as Error).message+' · Confirmadas en esta operación: '+sent+'. No se sobrescribieron filas existentes.'}
  finally{busy=false}
 }
</script>
<section class="rounded-2xl border bg-white p-4 sm:p-6 space-y-4" aria-label="Compartir tareas y materiales del expediente">
 <div><h3 class="text-xl font-extrabold">Compartir expediente con el equipo</h3><p class="text-sm text-slate-500">Selecciona tareas y materiales manuales de un proyecto guardado en EV Pro Online. Se reutiliza su identificador original y se crean únicamente filas técnicas nuevas. Las modificaciones posteriores se incorporan al expediente previa revisión del administrador.</p></div>
 <div class="flex flex-wrap gap-2"><button type="button" class="rounded-lg border px-3 py-2" disabled={busy||!!mergePending||reopenRequired} onclick={load}>{busy?'Procesando…':'Consultar proyectos guardados'}</button><button type="button" class="rounded-lg border px-3 py-2" disabled={busy} onclick={()=>void onRefresh()}>Actualizar panel de asignaciones</button></div>
 {#if error}<p role="alert" class="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>{/if}
 {#if message}<p role="status" class="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{message}</p>{/if}
 {#if busy}<p role="status" class="text-sm text-slate-500">Consultando información del expediente…</p>{/if}
 {#if source!==null}
  <label class="block text-sm font-semibold">Expediente de ingeniería<select class="block w-full rounded-lg border p-2 mt-1" bind:value={selected} disabled={busy||!!scopeQuery||!!mergePending||reopenRequired} onchange={()=>{rows=[];checked=[];reviewed=false;skipped=[];existing=[];changes=[];approved=[];acceptReview=false}}><option value="">Seleccionar</option>{#each available as p}<option value={p.id}>{p.name}{projects.some(x=>x.id===p.id)?' · registrado':''}</option>{/each}</select></label>
  <button type="button" class="rounded-lg border px-3 py-2" disabled={busy||!selected||!!mergePending||reopenRequired} onclick={preview}>Preparar selección técnica</button>
  <button type="button" class="rounded-lg border px-3 py-2" disabled={busy||!selected||!!mergePending||reopenRequired} onclick={readTeam}>Revisar cambios del equipo</button>
 {/if}
 {#if rows.length}
  <div class="max-h-96 overflow-auto border rounded-lg divide-y">
   {#each rows as row (row.id)}
    <label class="flex gap-3 items-start p-3 text-sm"><input type="checkbox" bind:group={checked} value={row.id} disabled={busy||existing.includes(row.id)} onchange={()=>reviewed=false}/><span class="min-w-0 break-words"><strong>{row.body.title||row.body.name}</strong><br/><span class="text-slate-500">{row.site} · {row.kind==='task'?'Tarea '+(row.body.dueDate||'sin fecha'):'Material · '+row.body.quantity+' '+row.body.unit}{existing.includes(row.id)?' · ya compartido, se conserva':''}</span></span></label>
   {/each}
  </div>
  <label class="flex gap-2 text-sm"><input type="checkbox" bind:checked={reviewed} disabled={busy||!checked.length}/> He revisado el texto y autorizo compartir estas filas con el personal asignado. No incluye costos ni archivos; los nombres escritos manualmente deben revisarse.</label>
  <button type="button" disabled={busy||!reviewed||!checked.length} class="rounded-lg bg-teal-800 text-white px-4 py-3 disabled:opacity-50" onclick={share}>Compartir {checked.length} filas seleccionadas</button>
 {/if}
 {#if changes.length}
  <h4 class="font-bold">Cambios propuestos por el equipo</h4>
  <p class="text-sm text-slate-600">Selecciona qué valores del servidor reemplazarán los valores actuales del expediente. Los demás campos permanecen intactos. Guarda los cambios de ingeniería antes de incorporar los valores revisados.</p>
  <div class="max-h-96 overflow-auto border rounded-lg divide-y">
   {#each changes as change (change.id)}
    <label class="flex gap-3 items-start p-3 text-sm"><input type="checkbox" value={change.id} bind:group={approved} disabled={busy||!!mergePending} onchange={()=>acceptReview=false}/><span class="min-w-0 break-words"><strong>{change.before.title||change.before.name}</strong> · {change.site}<br/>Actual: {Object.values(change.before).join(' · ')}<br/>Equipo: {Object.values(change.incoming).join(' · ')} · rev. {change.revision}</span></label>
   {/each}
  </div>
  <label class="flex gap-2 text-sm"><input type="checkbox" bind:checked={acceptReview} disabled={busy||!approved.length||!!mergePending}/> Confirmo reemplazar exclusivamente los valores seleccionados por los valores revisados del equipo.</label>
  <button type="button" class="rounded-lg bg-teal-800 text-white px-4 py-3 disabled:opacity-50" disabled={busy||reopenRequired||!mergePending&&(!acceptReview||!approved.length)} onclick={mergeTeam}>{mergePending?'Reintentar confirmación':'Incorporar '+approved.length+' cambios al expediente'}</button>
 {/if}
 {#if mergePending}<button type="button" disabled={busy} class="rounded-lg border px-3 py-2 text-sm" onclick={abandonPending}>Abandonar reintento y volver a consultar</button>{/if}
 {#if skipped.length}<p class="text-sm text-amber-800">{skipped.length} filas omitidas por formato, unidad o cantidad no compatibles. Revísalas en el expediente original.</p>{/if}
 {#if scopeQuery}<p class="text-xs text-slate-600">V2: solo tareas con identidad estable y materiales manuales sin cálculo ni vinculación de costos o catálogo. Guarda y revisa cada selección. Tras incorporar cambios, vuelve al directorio.</p>{/if}
 <p class="text-xs text-slate-500">El equipo accede únicamente a proyectos asignados y filas técnicas autorizadas. No se reservan existencias ni se publica información en el catálogo público.</p>
</section>
