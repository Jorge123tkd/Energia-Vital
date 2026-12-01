<script lang="ts">
 import {apiRequest} from '../lib/api';
 import ServiceContract from './ServiceContract.svelte';
 import QuoteManager from './QuoteManager.svelte';
 let {token,projectId}:{token:string;projectId:string}=$props();
 type Entry={id:string;title:string;customer_name?:string;customer_type?:string;location?:string;status:string};
 let link=$state<any>(null),versions=$state<any[]>([]),busy=$state(false),error=$state(''),selected=$state(''),showQuotes=$state(false),projectName=$state(''),verified=$state(false),missingLink=$state(false),search=$state(''),rows=$state<Entry[]>([]),page=$state(1),total=$state(0);
 let directName=$state(''),directPhone=$state(''),directLocation=$state(''),directType=$state(''),showExisting=$state(false);
 const auth=()=>({Authorization:'Bearer '+token});
 const projectRoute=()=>'/api/quotes/contracts/project/'+encodeURIComponent(projectId);
 async function load(){busy=true;error='';link=null;versions=[];selected='';verified=false;missingLink=false;try{
  const r=await apiRequest('/api/studio/v1/engineering/manifest',{headers:auth()});
  const p=r.snapshot?.projects?.find((x:any)=>x.id===projectId),c=r.snapshot?.companies?.find((x:any)=>x.id===p?.companyId);
  if(!p||!c||c.archived)throw Error('Guarda el proyecto en ingeniería y comprueba que su expediente está activo.');
  projectName=p.name;directName=(c.name||'').slice(0,120);directPhone=c.phone||'';directLocation=[c.address,c.municipality,c.province].filter(Boolean).join(', ').slice(0,500);directType=({'Residencial':'persona','Empresa estatal':'estatal','Empresa privada':'empresa_privada'} as Record<string,string>)[c.type]||'';verified=true;
  try{link=await apiRequest(projectRoute(),{headers:auth()});}
  catch(e){if((e as Error&{status?:number}).status!==404)throw e;missingLink=true;search=c.phone||c.name||'';return;}
  const result=await apiRequest('/api/quotes/requests/'+encodeURIComponent(link.request_id),{headers:auth()});
  versions=result.versions||[];
  const chosen=versions.find(v=>v.status==='approved_internal'&&v.customer_decision?.decision==='accept')||versions.find(v=>v.status==='approved_internal');selected=chosen&&(!chosen.customer_decision||chosen.customer_decision.decision==='accept')?chosen.id:'';
 }catch(e){error=(e as Error).message}finally{busy=false}}
 async function startDirect(e:SubmitEvent){
  e.preventDefault();if(busy||!verified||!missingLink)return;
  busy=true;error='';
  try{
   try{await apiRequest('/api/studio/v1/projects',{method:'POST',headers:auth(),body:JSON.stringify({id:projectId,name:projectName})})}catch(e){if((e as Error&{status?:number}).status!==409)throw e}
   const r=await apiRequest(projectRoute()+'/direct',{method:'POST',headers:auth(),body:JSON.stringify({name:directName,phone:directPhone,location:directLocation,customer_type:directType,title:projectName.slice(0,180)})});
   if(r.link?.project_id!==projectId||!r.link?.request_id)throw Error('No se confirmó el registro comercial.');
   await load();showQuotes=true;
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 async function searchRequests(p=1){
  error='';busy=true;rows=[];
  try{const result=await apiRequest('/api/admin-customers/requests?'+new URLSearchParams({q:search.trim(),page:String(p),page_size:'20'}),{headers:auth()});
   rows=(result.requests||[]).filter((r:Entry)=>!['cancelled','completed'].includes(r.status));page=p;total=result.total||0;
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 async function linkRequest(row:Entry){
  if(busy||!verified||!missingLink||!window.confirm('¿Vincular '+row.title+' ('+(row.customer_name||'Contacto sin cuenta')+') al proyecto '+projectName+'? Comprueba la identidad y ubicación.'))return;
  busy=true;error='';
  try{
   try{await apiRequest('/api/studio/v1/projects',{method:'POST',headers:auth(),body:JSON.stringify({id:projectId,name:projectName})})}catch(e){if((e as Error&{status?:number}).status!==409)throw e}
   const r=await apiRequest(projectRoute()+'/link',{method:'POST',headers:auth(),body:JSON.stringify({requestId:row.id})});
   if(r.link?.project_id!==projectId||r.link?.request_id!==row.id)throw Error('No se confirmó la vinculación.');
   await load();
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 $effect(()=>{if(projectId&&token)void load()});
 let approved=$derived(versions.filter(v=>v.status==='approved_internal'&&v.customer_decision?.decision==='accept').length?versions.filter(v=>v.status==='approved_internal'&&v.customer_decision?.decision==='accept'):versions.filter(v=>v.status==='approved_internal').slice(0,1).filter(v=>!v.customer_decision));
</script>
<section class="space-y-4">
 <div class="rounded-xl border bg-white p-4 space-y-2">
  <h2 class="font-bold text-lg">Contrato con el cliente</h2>
  <p class="text-sm">Residencial, empresa privada o estatal. Prepara el presupuesto y contrato desde el proyecto. No necesitas una solicitud web ni una cuenta de cliente. No se incluyen costos internos ni solicitudes a proveedores.</p>
  <p class="text-xs break-all">Proyecto: {projectName||projectId}</p>
  <button type="button" class="border rounded px-3 py-2 text-sm" disabled={busy} onclick={load}>{busy?'Consultando…':'Actualizar'}</button>
  {#if error}<p role="alert" class="bg-amber-50 p-3 rounded">{error}</p>{/if}
  {#if missingLink&&verified}<div class="border rounded p-3 space-y-3"><h3 class="font-semibold">Preparar presupuesto del proyecto</h3><p class="text-sm">Confirma los datos del expediente. Se creará automáticamente un registro comercial interno, sin registrar al cliente en la web.</p><form class="space-y-2" onsubmit={startDirect}><label class="block text-sm">Cliente<input class="block w-full border rounded p-2" bind:value={directName} required minlength="3" maxlength="120"/></label><label class="block text-sm">Teléfono (opcional)<input class="block w-full border rounded p-2" bind:value={directPhone} maxlength="22"/></label><label class="block text-sm">Ubicación<input class="block w-full border rounded p-2" bind:value={directLocation} maxlength="500"/></label><label class="block text-sm">Tipo de cliente<select class="block w-full border rounded p-2" bind:value={directType} required><option value="">Seleccionar</option><option value="persona">Residencial</option><option value="estatal">Empresa estatal</option><option value="empresa_privada">Empresa privada</option></select></label><button type="submit" class="rounded bg-teal-800 text-white px-4 py-2" disabled={busy}>Crear cotización / presupuesto</button></form><button type="button" class="text-sm underline" disabled={busy} onclick={()=>{showExisting=!showExisting;if(showExisting)void searchRequests(1)}}>{showExisting?'Ocultar solicitudes existentes':'Ya existe una solicitud: vincular opcionalmente'}</button></div>{/if}
  {#if missingLink&&verified&&showExisting}<div class="border rounded p-3 space-y-2"><h3 class="font-semibold">Vincular solicitud comercial existente</h3><p class="text-sm">Selecciona la solicitud que pertenece al cliente de este proyecto. No se crearán duplicados.</p><form class="flex flex-wrap gap-2" onsubmit={(e)=>{e.preventDefault();void searchRequests(1)}}><input class="border rounded p-2 flex-1" placeholder="Cliente, teléfono, título o referencia" bind:value={search}/><button type="submit" class="border rounded px-3" disabled={busy}>Buscar</button></form>{#each rows as row (row.id)}<div class="border-t py-2"><p class="font-semibold">{row.title}</p><p class="text-xs">{row.customer_name||'Contacto sin cuenta'} · {row.customer_type||'Tipo sin clasificar'} · {row.location||'Sin ubicación'}</p><p class="text-xs break-all">{row.id}</p><button class="border rounded px-3 py-1 text-sm" disabled={busy} onclick={()=>linkRequest(row)}>Vincular esta solicitud</button></div>{:else}<p class="text-sm">No hay solicitudes abiertas en esta página.</p>{/each}<div class="flex items-center gap-2"><button disabled={busy||page<=1} onclick={()=>searchRequests(page-1)} class="border rounded px-2">Anterior</button><span class="text-sm">Página {page}</span><button disabled={busy||page*20>=total} onclick={()=>searchRequests(page+1)} class="border rounded px-2">Siguiente</button></div></div>{/if}
  {#if link}<p class="font-semibold">{link.title}</p><p class="text-sm">Registro comercial · {link.status}</p>
   {#if approved.length}<label class="block text-sm">Cotización comercial aprobada<select class="block border rounded p-2 w-full" bind:value={selected}>{#each approved as v}<option value={v.id}>{v.title} · R{v.version_no} · USD {(v.total_cents/100).toFixed(2)}</option>{/each}</select></label>
   {:else}<p class="rounded bg-amber-50 p-3 text-sm">{versions.length?'Termina la cotización y apruébala internamente para preparar el contrato.':'Este proyecto todavía no tiene presupuesto. Créalo para preparar el contrato.'} No es necesario que el cliente la haya aceptado para elaborar y entregar ambos documentos.</p>{/if}
   <button type="button" class="border rounded px-3 py-2 text-sm" onclick={async()=>{if(showQuotes){await load();showQuotes=false}else showQuotes=true}}>{showQuotes?'Ocultar cotizaciones':versions.length?'Gestionar cotizaciones':'Crear cotización / presupuesto'}</button>
  {/if}
 </div>
 {#if selected&&!showQuotes}{#key selected}<ServiceContract {token} quoteId={selected} initiallyOpen={true} customerName={directName} projectTitle={projectName}/>{/key}{/if}
 {#if showQuotes&&link}{#key link.request_id}<QuoteManager {token} requestId={link.request_id} canReview={true} startEditor={!versions.length} showContracts={false}/> <button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={async()=>{await load();showQuotes=false}}>Volver al contrato y actualizar cotización</button>{/key}{/if}
</section>
