<script lang="ts">
 import {apiRequest} from '../lib/api';
 import ServiceContract from './ServiceContract.svelte';
 import QuoteManager from './QuoteManager.svelte';
 let {token,projectId}:{token:string;projectId:string}=$props();
 let link=$state<any>(null),versions=$state<any[]>([]),busy=$state(false),error=$state(''),selected=$state(''),showQuotes=$state(false);
 const auth=()=>({Authorization:'Bearer '+token});
 async function load(){busy=true;error='';link=null;versions=[];selected='';try{
  link=await apiRequest('/api/quotes/residential/project/'+encodeURIComponent(projectId)+'?include_closed=1',{headers:auth()});
  const result=await apiRequest('/api/quotes/requests/'+encodeURIComponent(link.request_id),{headers:auth()});
  versions=result.versions||[];
  selected=versions.find(v=>v.status==='approved_internal'&&v.customer_decision?.decision==='accept')?.id||'';
 }catch(e){error=(e as Error).message}finally{busy=false}}
 $effect(()=>{if(projectId&&token)void load()});
 let accepted=$derived(versions.filter(v=>v.status==='approved_internal'&&v.customer_decision?.decision==='accept'));
</script>
<section class="space-y-4">
 <div class="rounded-xl border bg-white p-4 space-y-2">
  <h2 class="font-bold text-lg">Contrato con el cliente</h2>
  <p class="text-sm">Residencial, empresa privada o estatal. El contrato utiliza la solicitud y la propuesta aceptada del proyecto; no utiliza los costos internos ni las solicitudes a proveedores.</p>
  <p class="text-xs break-all">Proyecto: {projectId}</p>
  <button type="button" class="border rounded px-3 py-2 text-sm" disabled={busy} onclick={load}>{busy?'Consultando…':'Actualizar'}</button>
  {#if error}<p role="alert" class="bg-amber-50 p-3 rounded">{error}</p><p class="text-sm">Si el proyecto todavía no tiene una solicitud vinculada, utiliza la vinculación comercial existente en Almacén y compras. No se creará un contrato sin identificar al cliente.</p>{/if}
  {#if link}<p class="font-semibold">{link.title}</p><p class="text-sm">Solicitud: {link.request_id} · {link.status}</p>
   {#if accepted.length}<label class="block text-sm">Propuesta aceptada<select class="block border rounded p-2 w-full" bind:value={selected}>{#each accepted as v}<option value={v.id}>{v.title} · R{v.version_no} · USD {(v.total_cents/100).toFixed(2)}</option>{/each}</select></label>
   {:else}<p class="rounded bg-amber-50 p-3 text-sm">Aún no consta una cotización aceptada. Emite la propuesta y registra la aceptación real del cliente antes de elaborar el contrato.</p>{/if}
   <button type="button" class="border rounded px-3 py-2 text-sm" onclick={()=>showQuotes=!showQuotes}>{showQuotes?'Ocultar cotizaciones':'Gestionar oferta comercial'}</button>
  {/if}
 </div>
 {#if selected}{#key selected}<ServiceContract {token} quoteId={selected} initiallyOpen={true}/>{/key}{/if}
 {#if showQuotes&&link}{#key link.request_id}<QuoteManager {token} requestId={link.request_id} canReview={true}/>{/key}{/if}
</section>
