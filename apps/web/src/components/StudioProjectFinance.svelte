<script lang="ts">
 import {onMount} from 'svelte';
 import {apiRequest} from '../lib/api';
 import StudioCommercialActions from './StudioCommercialActions.svelte';
 let {token,projectId,projectName,requestId,scopeQuery}:{token:string;projectId:string;projectName:string;requestId:string;scopeQuery:string}=$props();
 let report=$state<any>(null),busy=$state(false),error=$state('');
 let run=0;
 const money=(v:unknown,c:string)=>typeof v==='number'?new Intl.NumberFormat('es',{style:'currency',currency:c}).format(v/100):'Sin confirmar';
 async function load(){
  const current=++run;busy=true;error='';report=null;
  try{
   if(!scopeQuery||!projectId||!requestId)throw Error('Contexto financiero V2 incompleto.');
   const r=await apiRequest('/api/business-finance/projects/'+encodeURIComponent(projectId)+scopeQuery,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   if(current!==run)return;
   if(r.project?.project_id!==projectId||r.project?.request_id!==requestId||!Array.isArray(r.obligations)||!Array.isArray(r.uninvoicedCommitments)||r.manualEvidenceOnly!==true||r.currencyConversion!==false||r.profitCalculated!==false)throw Error('Información financiera no confirmada.');
   report=r;
  }catch(e){if(current===run)error=(e as Error).message}finally{if(current===run)busy=false}
 }
 onMount(()=>{void load();return()=>{run++}});
</script>
<section class="rounded-xl border bg-white p-4 space-y-3" aria-label="Finanzas del proyecto V2">
 <div class="flex flex-wrap justify-between gap-2"><h3 class="font-bold">Finanzas y compromisos del proyecto</h3><button type="button" disabled={busy} onclick={load} class="border rounded-lg px-3 py-2">Actualizar</button></div>
 <p class="text-sm text-slate-600">Registros documentados de {projectName}. No son el presupuesto privado estimado, ni una conciliación bancaria.</p>
 {#if busy}<p role="status">Consultando registros financieros…</p>{/if}
 {#if error}<p role="alert" class="rounded-lg bg-amber-50 p-3">{error}</p>{/if}
 {#if report}
  {#if report.receivable}<div class="grid gap-2 sm:grid-cols-3">{#each [{name:'Contratado',value:report.receivable.contracted_usd_cents},{name:'Verificado manualmente',value:report.receivable.manually_verified_usd_cents},{name:'Pendiente de referencia',value:report.receivable.outstanding_reference_usd_cents}] as item}<div class="rounded-lg bg-slate-50 p-3"><p class="text-xs">{item.name}</p><p class="font-bold">{money(item.value,'USD')}</p></div>{/each}</div>{:else}<p>Sin contrato financiero registrado.</p>{/if}
  <h4 class="font-semibold">Obligaciones documentadas</h4>
  {#each report.obligations as row}<p class="border-t py-2 text-sm">{row.category} · {money(row.documented_minor,row.currency)} · Pendiente {money(row.outstanding_minor,row.currency)}</p>{:else}<p class="text-sm">Sin obligaciones registradas.</p>{/each}
  <h4 class="font-semibold">Pedidos comprometidos sin factura</h4>
  {#each report.uninvoicedCommitments as row}<p>{money(row.uninvoiced_committed_minor,row.currency)}</p>{:else}<p class="text-sm">Sin compromisos pendientes de factura.</p>{/each}
  <p class="text-xs text-slate-600">Monedas separadas. El contrato financiero requiere aceptación documentada; no se cobra ni se paga automáticamente.</p>
  <StudioCommercialActions {token} mode="finance" project={projectId} projects={[{id:projectId,name:projectName}]} projectScoped={true} {scopeQuery} onSaved={load}/>
 {/if}
</section>
