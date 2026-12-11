<script lang="ts">
 import {onMount} from 'svelte';
 import {apiRequest} from '../lib/api';
 import StudioCommercialActions from './StudioCommercialActions.svelte';
 let {token,projectId,projectName,requestId,scopeQuery='',residential=true}:{token:string;projectId:string;projectName:string;requestId:string;scopeQuery?:string;residential?:boolean}=$props();
 type Material={name:string;unit:string;required_milli:number;client_milli:number;warehouse_milli:number;kind:string;warehouse_item_id?:string};
 type Requirement={item_id:string;name:string;unit:string;required_milli:number;reserved_milli:number;uncovered_milli:number;shared_available_milli:number;ordered_not_received_milli:number};
 let survey=$state<Material[]>([]),revision=$state<number|null>(null),requirements=$state<Requirement[]>([]),busy=$state(false),surveyError=$state(''),stockError=$state(''),stockReady=$state(false),closed=$state(false),cursor=$state<string|null>(null);
 let generation=0;
 const get=(path:string)=>apiRequest(path,{headers:{Authorization:'Bearer '+token}});
 const qty=(v:number|undefined)=>typeof v==='number'?new Intl.NumberFormat('es',{maximumFractionDigits:3}).format(v/1000):'Sin confirmar';
 async function load(more=false){
  const run=++generation;busy=true;stockError='';surveyError='';
  if(!more){stockReady=false;requirements=[];cursor=null;revision=null;survey=[];}
  if(!residential&&!scopeQuery){stockError='Se requiere el contexto V2 para materiales empresariales.';stockReady=false;busy=false;return}
  if(residential){
  try{const r=await get('/api/quotes/residential/requests/'+encodeURIComponent(requestId)+scopeQuery);if(run!==generation)return;revision=r.survey?r.revision:null;survey=(r.survey?.lines||[]).filter((l:Material)=>l.kind==='material');closed=['cancelled','completed'].includes(r.request?.status)}
  catch(e){if(run===generation){surveyError=(e as Error).message;stockReady=false;revision=null;survey=[];if(scopeQuery){busy=false;return}}}
  }
  try{const r=await get('/api/warehouse/procurement/shortages/'+encodeURIComponent(projectId)+scopeQuery+(more&&cursor?(scopeQuery?'&':'?')+'after='+encodeURIComponent(cursor):''));if(run!==generation)return;if(!Array.isArray(r.requirements))throw Error('No se confirmó la consulta de materiales.');requirements=more?[...requirements,...r.requirements]:r.requirements;cursor=r.next||null;stockReady=true}
  catch(e){if(run===generation){stockReady=false;stockError=(e as Error).message}}
  finally{if(run===generation)busy=false}
 }
 onMount(()=>{void load();return()=>{generation++}});
</script>
<section class="rounded-xl border bg-white p-4 space-y-3">
 <div class="flex justify-between gap-2"><h3 class="font-bold">Materiales y disponibilidad del proyecto</h3><button type="button" disabled={busy} class="border rounded px-3 py-1" onclick={()=>load()}>Actualizar</button></div>
 <p class="text-sm text-slate-600">{residential?'El levantamiento define la necesidad y el aporte del cliente.':'Registra necesidades operativas revisadas a partir de la ingeniería; no se importan ni aprueban automáticamente sus cantidades.'} El inventario confirma las existencias; las compras pendientes no son reservas.</p>
 {#if residential}
 {#if surveyError}<p role="alert" class="bg-amber-50 p-2">{surveyError}</p>{:else if revision===null}<p>Guarda el levantamiento desde el expediente comercial original.</p>{:else}
 <h4 class="font-semibold">Plan de suministro · R{revision}</h4>
 {#each survey as l}<div class="border-b py-2 text-sm"><strong>{l.name}</strong>{#if l.required_milli>l.client_milli}<p class="text-xs">Artículo: {l.warehouse_item_id||'Pendiente de identificar en el levantamiento'}</p>{/if}<p>Total: {qty(l.required_milli)} {l.unit} · Cliente: {qty(l.client_milli)} · Bonaire: {qty(l.required_milli-l.client_milli)}</p><p class="text-slate-600">Almacén previsto: {qty(l.warehouse_milli)} · Proveedor previsto: {qty(l.required_milli-l.client_milli-l.warehouse_milli)}</p></div>{:else}<p class="text-sm">Solo servicios; no hay partidas de material en esta revisión.</p>{/each}
 {/if}
 {/if}
 <h4 class="font-semibold">Necesidades y reservas reales</h4>
 {#if stockError}<p role="alert" class="bg-amber-50 p-2">{stockError}. No se han confirmado existencias ni reservas.</p>{/if}
 {#if stockReady}
 {#each requirements as r (r.item_id)}<div class="border-b py-2 text-sm"><strong>{r.name}</strong> · {r.unit}<p>Necesidad: {qty(r.required_milli)} · Reservado: {qty(r.reserved_milli)} · Faltante: {qty(r.uncovered_milli)}</p><p>Libre compartido: {qty(r.shared_available_milli)} · Pedido sin recibir: {qty(r.ordered_not_received_milli)}</p></div>{:else}<p class="text-sm">Aún no hay necesidades registradas para este proyecto. Esto no confirma cobertura.</p>{/each}
 {#if cursor}<button type="button" disabled={busy} onclick={()=>load(true)}>Cargar más necesidades</button>{/if}
 {#if !closed&&!surveyError&&(!residential||revision!==null)}<p class="text-xs text-slate-600">{residential?'Identifica primero todos los artículos exactos en el levantamiento. El servidor exige que la necesidad aprobada coincida con el suministro de Bonaire.':'Identifica el artículo exacto y confirma la cantidad operativa frente al proyecto técnico. Esta aprobación es manual, no una conciliación automática del diseño.'} Las necesidades aprobadas no se sobrescriben. {scopeQuery?'V2 permite necesidades, reservas, pedidos y movimientos de ejecución de este proyecto. Para conciliar expedientes cerrados usa la gestión central autorizada.':''}</p><StudioCommercialActions {token} mode="projectMaterials" project={projectId} projects={[{id:projectId,name:projectName}]} projectScoped={true} {scopeQuery} onSaved={()=>load()}/>{/if}
 {/if}
</section>
