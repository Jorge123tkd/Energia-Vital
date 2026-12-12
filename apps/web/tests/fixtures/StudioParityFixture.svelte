<script lang="ts">
 import ServiceContract from '../../src/components/ServiceContract.svelte';
 import QuoteManager from '../../src/components/QuoteManager.svelte';
 import ServiceDelivery from '../../src/components/ServiceDelivery.svelte';
 import {commercialQuoteHtml} from '../../src/lib/commercial-quote-print';
 import StudioResidential from '../../src/components/StudioResidential.svelte';
 import StudioCommercialActions from '../../src/components/StudioCommercialActions.svelte';
 import StudioV2Editor from '../../src/components/StudioV2Editor.svelte';
 import StudioV2Workspace from '../../src/components/StudioV2Workspace.svelte';
 import StudioEngineeringFrame from '../../src/components/StudioEngineeringFrame.svelte';
 import StudioEntrance from '../../src/components/StudioEntrance.svelte';
 import StudioOperations from '../../src/components/StudioOperations.svelte';
 import StudioManagement from '../../src/components/StudioManagement.svelte';
 import {ADMIN_TOKEN_KEY} from '../../src/lib/api';
 const token='qa-fixture-no-real-credentials';
 sessionStorage.setItem(ADMIN_TOKEN_KEY,token);
 let closed=$state('');
 const params=new URLSearchParams(location.search);
 const mode=params.get('commercial');const entrance=params.has('entrance');
 const qaItems=Array.from({length:60},(_,i)=>({description:'Material y servicio QA '+(i+1)+' · referencia técnica de prueba',quantity:2,unit_price_usd_cents:1000,line_total_usd_cents:2000}));
 const qaQuote={id:'q1',request_id:'r1',title:'Instalación QA',version_no:1,total_cents:120000,subtotal_cents:120000,taxes_cents:0,freight_cents:0,discount_cents:0,items:qaItems};
 const projects=[{id:'p1',name:'Proyecto QA'},{id:'p2',name:'Otro proyecto QA'}];
</script>
{#snippet business(section:string)}<p data-testid="business-section">{section}</p>{/snippet}
{#if entrance}<StudioEntrance {token} desktopSection={params.get('section')||''} desktopProject={params.get('project')||''} onExit={()=>closed='exit'} onLogout={async()=>{closed='logout'}}/>
{:else if mode}<section class="ev-studio-business min-h-screen p-4 sm:p-5" data-testid="commercial-visual-scope">
{#if mode==='management'}<StudioManagement {token} {projects} onRefresh={async()=>{}}/>
{:else if mode==='operations'}<StudioOperations {token} {projects}/>
{:else if mode==='quote-editor'}<QuoteManager {token} requestId="r1" canReview={true} showContracts={false} projectHasAutomatic={true} projectMaterials={[{id:'m1',site:'Sede QA',description:'Panel seleccionado QA',quantity:3,source:'Sugerencia seleccionada'},{id:'m2',site:'Sede QA',description:'Cable QA',quantity:10,source:'Manual'},{id:'m3',site:'Sede QA',description:'Cantidad pendiente QA',quantity:null,source:'Catálogo técnico'}]}/>
{:else if mode==='document-contract'}<ServiceContract {token} quoteId="q1" initiallyOpen={true} scopeQuery={params.has("scoped")?"?dossier=c1&generation=g1&revision=r1&project=p1":""} scopedRequestId={params.has("scoped")?"r1":""} deliveryEnabled={params.has("delivery")}/>
{:else if mode==='document-delivery'}<ServiceDelivery {token} quoteId="q1"/>
{:else if mode==='document-offer'}<button onclick={()=>{const url=URL.createObjectURL(new Blob([commercialQuoteHtml(qaQuote,true)],{type:'text/html'}));const a=document.createElement('a');a.href=url;a.download='offer-qa.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}}>Oferta QA</button>
{:else if mode==='residential'}<StudioResidential {token} projectId="p1"/>
{:else}<StudioCommercialActions {token} {mode} project="p1" {projects} onSaved={async()=>{}}/>
{/if}</section>
{:else if closed}<p>{closed}</p>{:else if params.has('v2workspace')}<StudioV2Workspace {token} account={{email:'qa@example.invalid',role:'admin'}} onExit={()=>closed='exit'} onLogout={async()=>{closed='logout'}}/>{:else if params.has('v2')}<StudioV2Editor {token} catalogQa={params.has('catalogqa')} account={{email:'qa@example.invalid',role:'admin'}} onExit={()=>closed='exit'} onLogout={async()=>{closed='logout'}}/>{:else}
<StudioEngineeringFrame {token} {business} quickDirectory={params.has('directory')} urlRouting={params.has('routing')} inspection={params.has('inspect')?{dossier:params.get('inspect')||'',generation:'g1',project:params.get('project')||undefined,companyName:'Inspección QA',globals:params.has('globals'),catalogWrites:params.has('catalogwrite'),projectEdits:params.has('projectedits'),projectOutputs:params.has('projectoutputs')}:undefined} account={{email:'qa@example.invalid',role:'admin'}} onExit={()=>closed='exit'} onLogout={async()=>{closed='logout'}}/>
{/if}
