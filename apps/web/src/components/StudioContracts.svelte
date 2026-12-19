<script lang="ts">
 import {askEditor as askStudioDialog} from '../lib/proview/dialog.js';
 const askStudio=(text:string)=>askStudioDialog(text,{titleText:'Bonaire · Confirmación',accept:'Confirmar'});
 import {apiRequest} from '../lib/api';
 import {downloadApprovedQuoteZip} from '../lib/commercial-quote-zip';
 import {projectMaterialChoices,type ProjectMaterialChoice} from '../lib/quote-materials.js';
 import ServiceContract from './ServiceContract.svelte';
 import {projectPath,validateProject} from '../lib/studio-v2-editor.js';
 import QuoteManager from './QuoteManager.svelte';
 import ResidentialCommercial from './ResidentialCommercial.svelte';
 import ResidentialMaterials from './ResidentialMaterials.svelte';
 import StudioProjectFinance from './StudioProjectFinance.svelte';
 import StudioManagement from './StudioManagement.svelte';
 import StudioTechnicalShare from './StudioTechnicalShare.svelte';
 import StudioPublication from './StudioPublication.svelte';
 let {token,projectId,qaScope,residentialOnly=false,focus='commercial',onTeamLock}:{token:string;projectId:string;qaScope?:{dossier:string;generation:string;revision:string};residentialOnly?:boolean;focus?:'commercial'|'materials'|'finance'|'team'|'publication';onTeamLock?:(locked:boolean)=>void}=$props();
 type Entry={id:string;title:string;customer_name?:string;customer_type?:string;location?:string;status:string};
 let link=$state<any>(null),versions=$state<any[]>([]),busy=$state(false),error=$state(''),selected=$state(''),showQuotes=$state(false),projectName=$state(''),verified=$state(false),missingLink=$state(false),search=$state(''),rows=$state<Entry[]>([]),page=$state(1),total=$state(0);
 let projectMaterials=$state<ProjectMaterialChoice[]>([]),projectHasAutomatic=$state(false);
 let residentialProposal=$state<{revision:number;items:{description:string;quantity:number;unit_price_usd_cents:number}[];stockNotes:string;planningNotes:string;canImport:boolean}|null>(null);
 let qaContract=$state<{draft:boolean;approved:boolean;issued:boolean;signed:boolean}|null>(null),qaContractError=$state('');
 let loadSequence=0;
 let qaLinkAllowed=$state(false),qaDraftAllowed=$state(false),qaDeliveryAllowed=$state(false),qaRegistrationRequired=$state(false),qaLinkNotice=$state('');
 const draftQuery=()=>qaScope?qaQuery()+'&project='+encodeURIComponent(projectId):'';
 const qaQuery=()=>qaScope?'?'+new URLSearchParams({dossier:qaScope.dossier,generation:qaScope.generation,revision:qaScope.revision}):'';
 const decision=(v:any)=>typeof v==='string'?v:v?.decision||null;
 let directName=$state(''),directPhone=$state(''),directLocation=$state(''),directType=$state(''),showExisting=$state(false);
 const auth=()=>({Authorization:'Bearer '+token});
 const projectRoute=()=>'/api/quotes/contracts/project/'+encodeURIComponent(projectId);
 const linkRoute=()=>residentialOnly?'/api/quotes/residential/project/'+encodeURIComponent(projectId)+'/link':projectRoute()+'/link';
 async function load(){const run=++loadSequence;const current=()=>run===loadSequence;busy=true;error='';qaLinkAllowed=false;qaDraftAllowed=false;qaDeliveryAllowed=false;qaRegistrationRequired=false;qaLinkNotice='';zipMessage='';link=null;versions=[];selected='';verified=false;missingLink=false;projectMaterials=[];projectHasAutomatic=false;residentialProposal=null;qaContract=null;qaContractError='';projectName='';directName='';directPhone='';directLocation='';directType='';try{
  // Explicit QA commercial inspection, metadata only, without attachment hydration.
  let p:any,c:any;
  if(qaScope){
   const detail=await apiRequest(projectPath(qaScope.dossier,projectId,qaScope.generation)+'&view=commercial',{headers:auth(),cache:'no-store'});
   if(!current())return;
   const {company,...projectDetail}=detail;
   const r=validateProject(projectDetail,qaScope.dossier,projectId,qaScope.generation);
   if(r.revision!==qaScope.revision)throw Error('El expediente cambió. Vuelve al directorio para abrir su revisión vigente.');
   if(!company||company.id!==qaScope.dossier||typeof company.name!=='string'||typeof company.archived!=='boolean')throw Error('Contexto comercial inválido.');
   p=r.project;c=company;
  }else{
   const r=await apiRequest('/api/studio/v1/engineering/manifest',{headers:auth()});if(!current())return;
   p=r.snapshot?.projects?.find((x:any)=>x.id===projectId);c=r.snapshot?.companies?.find((x:any)=>x.id===p?.companyId);
  }
  if(!p||!c||c.id!==p.companyId||c.archived)throw Error('Guarda el proyecto en ingeniería y comprueba que su expediente está activo.');
  if(residentialOnly&&(!qaScope||c.type!=='Residencial'))throw Error('Abre un proyecto residencial con revisión V2 confirmada.');
  projectMaterials=projectMaterialChoices(p);projectHasAutomatic=p.sites?.some((site:any)=>site.autoMaterials===true)||false;
  projectName=p.name;directName=(c.name||'').slice(0,120);directPhone=c.phone||'';directLocation=[c.address,c.municipality,c.province].filter(Boolean).join(', ').slice(0,500);directType=({'Residencial':'persona','Empresa estatal':'estatal','Empresa privada':'empresa_privada','MIPYME':'mipyme'} as Record<string,string>)[c.type]||'';verified=true;
  try{const found=await apiRequest(projectRoute(),{headers:auth()});if(!current())return;if(qaScope&&(found?.project_id!==projectId||typeof found?.request_id!=='string'||!found.request_id))throw Error('Vinculación comercial ajena al proyecto.');if(residentialOnly&&found.customer_type!=='persona')throw Error('La solicitud vinculada no está clasificada como residencial.');link=found;}
  catch(e){if(!current())return;if((e as Error&{status?:number}).status!==404)throw e;missingLink=true;search=c.phone||c.name||'';if(qaScope){try{const capabilities=await apiRequest(projectRoute()+'/capabilities'+qaQuery(),{headers:auth(),cache:'no-store'});if(current())qaLinkAllowed=capabilities?.project_id===projectId&&capabilities.mode==='v2'&&capabilities.can_link===true&&capabilities.can_create_contact===true}catch(e){if(current())qaLinkNotice='Creación y vinculación V2 no habilitadas.'}}return;}
  const result=await apiRequest('/api/quotes/requests/'+encodeURIComponent(link.request_id),{headers:auth()});
  if(!current())return;
  versions=result.versions||[];
  if(qaScope){try{const capabilities=await apiRequest(projectRoute()+'/capabilities'+qaQuery(),{headers:auth(),cache:'no-store'});if(!current())return;qaDraftAllowed=capabilities?.project_id===projectId&&capabilities.mode==='v2'&&capabilities.can_edit_drafts===true&&capabilities.request_id===link.request_id;qaDeliveryAllowed=qaDraftAllowed&&capabilities.can_deliver===true;qaRegistrationRequired=capabilities?.project_id===projectId&&capabilities.mode==='v2'&&capabilities.request_id===link.request_id&&capabilities.requires_registration===true}catch{if(!current())return;qaDraftAllowed=false;qaDeliveryAllowed=false;qaRegistrationRequired=false}}
  const chosen=versions.find(v=>v.status==='approved_internal'&&decision(v.customer_decision)==='accept')||versions.find(v=>v.status==='approved_internal');selected=chosen&&(!decision(chosen.customer_decision)||decision(chosen.customer_decision)==='accept')?chosen.id:'';
  if(qaScope&&selected&&focus==='commercial'){const quoteId=selected,requestId=link.request_id;try{
   const detail=await apiRequest('/api/quotes/contracts/'+encodeURIComponent(quoteId)+'?contract_models=1',{headers:auth(),cache:'no-store'});
   if(!current())return;
   if(detail?.quote?.id!==quoteId||detail.quote.request_id!==requestId||detail.quote.status!=='approved_internal')throw Error('Estado contractual incompatible con el presupuesto del proyecto.');
   if(!['draft','approved','issued','signed'].every(key=>Object.hasOwn(detail,key)))throw Error('Estado contractual incompleto.');
   qaContract={draft:!!detail.draft,approved:!!detail.approved,issued:!!detail.issued,signed:!!detail.signed};
  }catch(e){if(current())qaContractError=(e as Error).message}}
 }catch(e){if(current())error=(e as Error).message}finally{if(current())busy=false}}
 let zipMessage=$state('');
 async function exportQaQuote(){if(!qaScope||busy||!verified||!qaContract||!selected||!link||error)return;const scope={...qaScope},pid=projectId,requestId=link.request_id,quoteId=selected,run=loadSequence;busy=true;zipMessage='';try{
 const verify=async()=>{if(run!==loadSequence)throw Error('El contexto cambió.');const detail=await apiRequest(projectPath(scope.dossier,pid,scope.generation)+'&view=commercial',{headers:auth(),cache:'no-store'});const {company,...rest}=detail;const project=validateProject(rest,scope.dossier,pid,scope.generation);if(project.revision!==scope.revision||company?.id!==scope.dossier||company.archived!==false)throw Error('El expediente cambió.');const current=await apiRequest('/api/quotes/contracts/project/'+encodeURIComponent(pid),{headers:auth(),cache:'no-store'});if(run!==loadSequence||current?.project_id!==pid||current.request_id!==requestId)throw Error('La vinculación comercial cambió.');};
 await verify();if(await downloadApprovedQuoteZip(token,requestId,quoteId,{verify})&&run===loadSequence)zipMessage='ZIP privado preparado para revisión interna.';
 }catch(e){if(run===loadSequence)zipMessage=(e as Error).message}finally{if(run===loadSequence)busy=false}}

 async function exportSelectedQuote(){if(qaScope||busy||!link||!selected)return;busy=true;error='';zipMessage='';try{if(await downloadApprovedQuoteZip(token,link.request_id,selected))zipMessage='ZIP del presupuesto aprobado preparado. Confirma la entrega por el canal correspondiente.'}catch(e){error=(e as Error).message}finally{busy=false}}
 async function useContract(id:string){
  await load();
  if(error||qaScope&&!qaDraftAllowed||!approved.some(v=>v.id===id))throw Error('El presupuesto no está disponible para contrato. Actualiza el historial y revisa la versión vigente.');
  selected=id;showQuotes=false;
 }
 async function startDirect(e:SubmitEvent){
  e.preventDefault();if(qaScope&&!qaLinkAllowed||busy||!verified||!missingLink||residentialOnly&&directType!=='persona')return;
  busy=true;error='';
  try{
   if(!qaScope){try{await apiRequest('/api/studio/v1/projects',{method:'POST',headers:auth(),body:JSON.stringify({id:projectId,name:projectName})})}catch(e){if((e as Error&{status?:number}).status!==409)throw e}}
   const r=await apiRequest(projectRoute()+'/direct'+qaQuery(),{method:'POST',headers:auth(),body:JSON.stringify({name:directName,phone:directPhone,location:directLocation,customer_type:directType,title:projectName.slice(0,180)})});
   if(r.link?.project_id!==projectId||!r.link?.request_id)throw Error('No se confirmó el registro comercial.');
   await load();showQuotes=!qaScope;
  }catch(e){error=(e as Error).message;if(qaScope&&[401,403,409].includes((e as Error&{status?:number}).status||0))qaLinkAllowed=false}finally{busy=false}
 }
 async function protectLink(){
  if(!qaScope||!qaRegistrationRequired||!link||busy||!verified||error)return;
  const requestId=link.request_id,pid=projectId,run=loadSequence;
  if(!await askStudio('¿Confirmas que la solicitud vinculada corresponde a este proyecto? Se conservará el registro de protección en Studio; no se creará otra solicitud.'))return;
  busy=true;qaLinkNotice='';
  try{const result=await apiRequest(linkRoute()+qaQuery(),{method:'POST',headers:auth(),body:JSON.stringify({requestId})});if(run!==loadSequence)return;if(result.link?.project_id!==pid||result.link?.request_id!==requestId)throw Error('No se confirmó la vinculación protegida.');await load()}
  catch(e){if(run===loadSequence){qaLinkNotice=(e as Error).message;qaRegistrationRequired=false}}finally{if(run===loadSequence)busy=false}
 }
 async function searchRequests(p=1){
  error='';busy=true;rows=[];
  try{const result=await apiRequest('/api/admin-customers/requests?'+new URLSearchParams({q:search.trim(),page:String(p),page_size:'20',...(residentialOnly?{customer_type:'persona'}:{})}),{headers:auth()});
   if(residentialOnly&&(!Array.isArray(result.requests)||result.requests.some((r:Entry)=>r.customer_type!=='persona')))throw Error('El servidor no confirma el filtro residencial.');
   rows=(result.requests||[]).filter((r:Entry)=>!['cancelled','completed'].includes(r.status));page=p;total=result.total||0;
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 async function linkRequest(row:Entry){
  if(qaScope&&!qaLinkAllowed||busy||!verified||!missingLink||residentialOnly&&row.customer_type!=='persona'||!await askStudio('¿Vincular '+row.title+' ('+(row.customer_name||'Contacto sin cuenta')+') al proyecto '+projectName+'? Comprueba la identidad y ubicación.'))return;
  busy=true;error='';
  try{
   if(!qaScope){try{await apiRequest('/api/studio/v1/projects',{method:'POST',headers:auth(),body:JSON.stringify({id:projectId,name:projectName})})}catch(e){if((e as Error&{status?:number}).status!==409)throw e}}
   const r=await apiRequest(linkRoute()+qaQuery(),{method:'POST',headers:auth(),body:JSON.stringify({requestId:row.id})});
   if(r.link?.project_id!==projectId||r.link?.request_id!==row.id)throw Error('No se confirmó la vinculación.');
   await load();showQuotes=!qaScope&&!selected&&!!link;
  }catch(e){error=(e as Error).message;if(qaScope&&[401,403,409].includes((e as Error&{status?:number}).status||0))qaLinkAllowed=false}finally{busy=false}
 }
 $effect(()=>{if(projectId&&token)void load();return()=>{loadSequence++}});
 let contractState=$state<{quoteId:string;draft:boolean;approved:boolean;signed:boolean;issued:boolean}|null>(null);
 let currentContract=$derived(qaScope?qaContract:contractState?.quoteId===selected?contractState:null);
 const money=(v:number)=>new Intl.NumberFormat('es-CU',{style:'currency',currency:'USD'}).format(v/100);
 const customerTypes:Record<string,string>={persona:'Residencial',estatal:'Empresa estatal',empresa_privada:'Empresa privada',mipyme:'MIPYME'};
 let approved=$derived(versions.filter(v=>v.status==='approved_internal'&&decision(v.customer_decision)==='accept').length?versions.filter(v=>v.status==='approved_internal'&&decision(v.customer_decision)==='accept'):versions.filter(v=>v.status==='approved_internal').slice(0,1).filter(v=>!decision(v.customer_decision)));
</script>
<section class="space-y-5 min-w-0 text-slate-900" aria-label="Centro de contratos del proyecto">
 {#if focus==='commercial'}
 <header class="rounded-2xl bg-[#154d48] text-white px-5 py-5 sm:px-7">
  <div class="flex flex-wrap justify-between items-start gap-4">
   <div class="min-w-0"><p class="text-[11px] font-bold uppercase tracking-widest text-teal-100">Gestión comercial · EV Pro Studio</p><h2 class="text-2xl sm:text-3xl font-extrabold mt-1">{residentialOnly?'Gestión comercial residencial':'Contrato con el cliente'}</h2><p class="mt-2 text-sm text-teal-100 break-words">{projectName||'Consultando el proyecto…'}</p></div>
   <button type="button" class="rounded-xl border border-teal-200/50 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-50" disabled={busy} onclick={load}>{busy?'Consultando…':'↻ Actualizar'}</button>
  </div>
  <div class="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
   <div class="rounded-xl bg-white/10 px-4 py-3 min-w-0"><p class="text-xs text-teal-100">Cliente del expediente</p><p class="font-bold mt-1 break-words">{directName||'Por confirmar'}</p></div>
   <div class="rounded-xl bg-white/10 px-4 py-3"><p class="text-xs text-teal-100">Tipo de expediente</p><p class="font-bold mt-1">{customerTypes[directType]||'Por confirmar'}</p></div>
   <div class="rounded-xl bg-white/10 px-4 py-3"><p class="text-xs text-teal-100">Presupuesto seleccionado</p><p class="font-bold text-xl mt-1">{selected?money(approved.find(v=>v.id===selected)?.total_cents||0):'Pendiente'}</p></div>
  </div>
 </header>
 <nav class="grid grid-cols-2 xl:grid-cols-4 gap-2" aria-label="Flujo comercial">
  {#each [{n:'01',name:'Cliente',hint:link?'Vinculado':'Confirmar datos',done:!!link,active:missingLink},{n:'02',name:'Presupuesto',hint:approved.length?'Aprobado':versions.length?'En preparación':'Por crear',done:approved.length>0,active:!!link&&(showQuotes||!selected)},{n:'03',name:'Contrato',hint:currentContract?.approved?'Aprobado para firma':currentContract?.draft?'Pendiente de aprobar para firma':selected?'Preparar y revisar':'Requiere presupuesto',done:!!currentContract?.approved,active:!!selected&&!showQuotes&&!currentContract?.approved},{n:'04',name:'Entrega y firma',hint:currentContract?.signed?'Firma registrada':currentContract?.issued?'Entregado al cliente':currentContract?.approved?'Pendiente de firma':'Tras la aprobación',done:!!currentContract?.signed,active:!!currentContract?.approved&&!currentContract?.signed&&!showQuotes}] as step}
   <div class="rounded-xl border p-3 flex gap-3 items-start min-w-0 {step.active?'border-teal-600 bg-teal-50 ring-1 ring-teal-600':step.done?'border-teal-200 bg-white':'border-slate-200 bg-white'}"><span class="flex items-center justify-center shrink-0 rounded-full w-9 h-9 text-sm font-extrabold {step.done||step.active?'bg-teal-800 text-white':'bg-slate-100 text-slate-600'}">{step.done?'✓':step.n}</span><div><p class="font-bold text-sm">{step.name}</p><p class="text-xs text-slate-600 mt-1">{step.hint}</p></div></div>
  {/each}
 </nav>
 {:else}
 <div class="flex flex-wrap items-center gap-3 justify-between"><h2 class="text-lg font-bold">{projectName||'Proyecto'} · {directName||'Consultar expediente'}</h2><button type="button" class="rounded-lg border px-3 py-2" disabled={busy} onclick={load}>Actualizar</button></div>
 {/if}
 {#if error}<div role="alert" class="rounded-xl border border-red-200 bg-red-50 text-red-900 p-4 text-sm"><strong>No se pudo completar la operación.</strong><p class="mt-1">{error}</p></div>{/if}
 {#if busy&&!verified}<div role="status" class="rounded-xl border bg-white p-6 text-sm text-slate-600">Consultando los datos del expediente…</div>{/if}
 {#if residentialOnly}<p class="rounded-xl border bg-slate-50 p-3 text-sm">Presupuestos y contratos del proyecto residencial confirmado. El levantamiento comercial conserva sus revisiones independientes; importa solo una propuesta guardada y revisada. Consulta necesidades, reservas, compras y movimientos de ejecución del proyecto por separado. Las operaciones no sustituyen el presupuesto aprobado.</p>{/if}
 {#if qaScope&&focus!=='commercial'}
  <section class="ev-purpose">
   {#if focus==='team'}<strong>Quién puede trabajar aquí</strong><p>Consulta a las personas autorizadas en este proyecto y revisa su nivel de acceso antes de compartir un diseño.</p>
   {:else if focus==='materials'}<strong>Materiales para ejecutar el trabajo</strong><p>Comprueba necesidades, reservas y compras. Las cantidades del diseño se revisan antes de comprometer existencias.</p>
   {:else if focus==='finance'}<strong>Cobros y pagos de este proyecto</strong><p>Revisa compromisos y vencimientos. Para ver los cobros verificados de todos los trabajos, abre Resultados anuales en Studio.</p>
   {:else}<strong>Documentos para el cliente</strong><p>Revisa qué propuesta puede consultar el cliente y la versión que le corresponde. Mantén los presupuestos privados dentro de la empresa.</p>{/if}
  </section>
 {/if}
 {#if qaScope}
  <section class="ev-purpose" aria-label="Acceso comercial del proyecto">
  {#if focus==='commercial'}<strong>Presupuestos del proyecto</strong>
  {:else if verified&&!qaDraftAllowed&&focus!=='team'}<strong>Consulta disponible</strong>
  <p>La edición de este apartado requiere un vínculo comercial y autorización para la revisión actual.</p>{/if}
  <details open={missingLink||qaRegistrationRequired||!!qaLinkNotice}><summary>Acceso e inventario de la revisión</summary><p class="text-sm">{qaDraftAllowed?'Edición y aprobación interna habilitadas para esta revisión confirmada. La entrega requiere una autorización independiente.':'No permite crear, editar, aprobar ni emitir presupuestos o contratos. La vinculación inicial solo está disponible si ambos servidores la autorizan expresamente.'} Los materiales se consultan sin descargar adjuntos.</p>{#if verified}<p class="text-sm">{projectMaterials.length} partidas de inventario · {projectHasAutomatic?'Incluye sugerencias automáticas; revisar antes de cotizar.':'Inventario sin modo automático.'}</p>{/if}{#if missingLink&&verified}<p>No existe registro comercial vinculado.</p>{#if qaLinkNotice}<p class="text-xs text-slate-600">{qaLinkNotice}</p>{/if}{/if}</details>{#if link&&!error}<p class="font-semibold">Registro vinculado · {link.title||link.request_id}</p>{#if qaRegistrationRequired}<p class="text-sm">La vinculación requiere confirmar su protección en Studio antes de editar documentos.</p><button data-bn-action="save" type="button" disabled={busy} onclick={protectLink} class="rounded-xl border bg-white px-3 py-2 font-semibold">Confirmar protección de vínculo</button>{/if}{#if !missingLink&&qaLinkNotice}<p role="alert" class="text-sm">{qaLinkNotice}</p>{/if} {#if focus==='commercial'||focus==='finance'}
  {#each versions as v}<details class="ev-quote-lines"><summary>{v.title} · R{v.version_no} · {money(v.total_cents)} · {v.status==='approved_internal'?'Aprobado internamente':v.status==='draft'?'Borrador':v.status==='in_review'?'En revisión':v.status==='rejected'?'Rechazado':v.status}</summary>
  {#each v.items||[] as item}<p>{item.description}{#if Number.isFinite(item.quantity)&&Number.isSafeInteger(item.unit_price_usd_cents)} · {item.quantity} × {money(item.unit_price_usd_cents)}{/if} · {Number.isSafeInteger(item.line_total_usd_cents)?money(item.line_total_usd_cents):'Importe pendiente'}</p>{:else}<p>Sin desglose disponible para esta versión.</p>{/each}</details>
  {:else}<p>Sin versiones de presupuesto para este vínculo.</p>{/each}
  {/if}{/if}{#if qaContract}<div class="rounded-lg border bg-white p-3 text-sm" aria-label="Estado contractual del proyecto"><strong>Estado contractual verificado</strong><p>{qaContract.signed?'Firma registrada':qaContract.issued?'Emitido al cliente':qaContract.approved?'Aprobado para firma':qaContract.draft?'Borrador pendiente de aprobación':'Sin borrador de contrato'}</p><p class="text-xs text-slate-600">Consulta exclusivamente informativa. No acredita una nueva entrega ni registra firma.</p><button type="button" disabled={busy||!verified||!!error} onclick={exportQaQuote} class="mt-3 border rounded-xl px-3 py-2 font-semibold disabled:opacity-50">Descargar ZIP comercial privado</button>{#if zipMessage}<p role="status" class="mt-2">{zipMessage}</p>{/if}</div>{:else if qaContractError}<p role="alert" class="text-sm text-red-900">No se confirmó el estado contractual: {qaContractError}</p>{/if}</section>
 {/if}
 {#if !qaScope||qaLinkAllowed}
 {#if missingLink&&verified}
  <div class="grid lg:grid-cols-[minmax(0,1fr)_minmax(220px,280px)] gap-4 items-start">
   <section class="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
    <div class="p-5 border-b border-slate-100"><p class="text-xs font-bold text-teal-700 uppercase tracking-wide">Paso 1 de 4</p><h3 class="font-extrabold text-xl mt-1">Confirmar datos del cliente</h3><p class="text-sm text-slate-600 mt-1">Estos datos se tomarán como base del presupuesto y el contrato.</p></div>
    <form class="p-5 space-y-4" onsubmit={startDirect}>
     <div class="grid sm:grid-cols-2 gap-4">
      <label class="block text-sm font-semibold sm:col-span-2">Nombre del cliente o entidad<input class="mt-1 block w-full border border-slate-300 rounded-xl p-3 focus:border-teal-600 focus:outline-teal-600" bind:value={directName} required minlength="3" maxlength="120"/></label>
      <label class="block text-sm font-semibold">Tipo de cliente<select aria-label="Tipo de cliente" class="mt-1 block w-full border border-slate-300 rounded-xl p-3" bind:value={directType} required disabled={residentialOnly}><option value="">Seleccionar</option><option value="persona">Residencial</option><option value="estatal">Empresa estatal</option><option value="empresa_privada">Empresa privada</option><option value="mipyme">MIPYME</option></select></label>
      <label class="block text-sm font-semibold">Teléfono <span class="font-normal text-slate-500">(opcional)</span><input class="mt-1 block w-full border border-slate-300 rounded-xl p-3" bind:value={directPhone} maxlength="22"/></label>
      <label class="block text-sm font-semibold sm:col-span-2">Lugar de instalación / dirección<textarea rows="2" class="mt-1 block w-full border border-slate-300 rounded-xl p-3" bind:value={directLocation} maxlength="500"></textarea></label>
     </div>
     <div class="border-t pt-4 flex justify-end"><button type="submit" class="rounded-xl bg-teal-800 text-white font-bold px-5 py-3 disabled:opacity-50" disabled={busy} >{qaScope?'Crear vínculo comercial':'Continuar al presupuesto →'}</button></div>
    </form>
   </section>
   <aside class="rounded-2xl border bg-white p-5 space-y-3"><h3 class="font-extrabold">Cómo empezar</h3><p class="text-sm text-slate-600">No es obligatorio que el cliente tenga cuenta ni solicitud web. Se guardará un registro comercial privado vinculado a este proyecto.</p><div class="border-t pt-3"><p class="text-sm font-semibold">¿Ya existe una solicitud?</p><button type="button" class="mt-2 w-full rounded-xl border border-teal-200 text-teal-800 text-sm font-semibold px-3 py-2" disabled={busy} onclick={()=>{showExisting=!showExisting;if(showExisting)void searchRequests(1)}}>{showExisting?'Ocultar solicitudes':'Buscar y vincular solicitud'}</button></div></aside>
  </div>
 {/if}
 {#if missingLink&&verified&&showExisting}
  <section class="rounded-2xl border bg-white p-5 space-y-4"><h3 class="font-extrabold text-lg">Vincular solicitud existente</h3><p class="text-sm text-slate-600">Elige exclusivamente la solicitud de este cliente y proyecto.</p><form class="flex flex-wrap gap-2" onsubmit={(e)=>{e.preventDefault();void searchRequests(1)}}><input aria-label="Buscar solicitud" class="border rounded-xl p-3 min-w-0 flex-1" placeholder="Cliente, teléfono, título o referencia" bind:value={search}/><button type="submit" class="bg-teal-800 text-white rounded-xl px-4 font-semibold" disabled={busy}>Buscar</button></form>
   {#each rows as row (row.id)}<div class="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3"><div class="min-w-0"><p class="font-bold">{row.title}</p><p class="text-xs text-slate-600">{row.customer_name||'Contacto sin cuenta'} · {customerTypes[row.customer_type||'']||row.customer_type||'Sin clasificar'} · {row.location||'Sin ubicación'}</p><p class="text-xs text-slate-500 break-all">{row.id}</p></div><button type="button" class="border border-teal-200 rounded-lg text-teal-800 px-3 py-2 text-sm font-semibold" disabled={busy} onclick={()=>linkRequest(row)}>Vincular</button></div>{:else}{#if !busy}<p class="text-sm text-slate-500">No hay solicitudes abiertas en esta página.</p>{/if}{/each}
   <div class="flex items-center justify-between gap-2 text-sm"><button type="button" disabled={busy||page<=1} onclick={()=>searchRequests(page-1)} class="border rounded-lg px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {page}</span><button type="button" disabled={busy||page*20>=total} onclick={()=>searchRequests(page+1)} class="border rounded-lg px-3 py-2 disabled:opacity-40">Siguiente</button></div>
  </section>
 {/if}
 {/if}
 {#if qaScope&&verified&&!error&&focus==='team'}
 <StudioManagement {token} projects={[{id:projectId,name:projectName}]} membersOnly={!qaDraftAllowed} fixedProject={projectId} scopeQuery={qaDraftAllowed?draftQuery():''} onRefresh={async()=>{}}/>
 {#if qaDraftAllowed}{#key draftQuery()}<StudioTechnicalShare {token} projects={[{id:projectId,name:projectName}]} fixedProject={projectId} scopeQuery={draftQuery()} onRefresh={async()=>{}} onLock={onTeamLock}/>{/key}{/if}
{/if}
 {#if qaScope&&qaDraftAllowed&&link&&!error&&focus!=='team'}
 <section class="rounded-xl border bg-white p-4 space-y-4" aria-label="Acciones comerciales del proyecto">{#if focus==='commercial'}<h3 class="font-bold text-lg">Preparación del presupuesto y el contrato</h3><div class="flex flex-wrap gap-2"><button type="button" class="rounded-xl border px-4 py-2 font-semibold" onclick={()=>showQuotes=true}>Gestionar presupuesto</button>{#if selected}<button type="button" class="rounded-xl border px-4 py-2 font-semibold" onclick={()=>showQuotes=false}>Preparar contrato</button>{/if}</div>
 {#if showQuotes||!selected}{#key link.request_id+draftQuery()}{#if residentialOnly}<ResidentialCommercial {token} requestId={link.request_id} canReview={true} scopeQuery={draftQuery()} onProposal={(p)=>residentialProposal=p}/>{/if}<QuoteManager {token} requestId={link.request_id} canReview={true} startEditor={!versions.length||versions[0]?.status==='draft'} projectMaterials={projectMaterials} projectHasAutomatic={projectHasAutomatic} showContracts={false} onUseContract={useContract} residentialProposal={residentialOnly?residentialProposal:null} scopeQuery={draftQuery()} projectRevision={qaScope.revision} deliveryEnabled={qaDeliveryAllowed}/>{/key}
 {:else}{#key selected+draftQuery()}<ServiceContract {token} quoteId={selected} initiallyOpen={true} customerName={directName} customerPhone={directPhone} projectTitle={projectName} projectCustomerType={directType} scopeQuery={draftQuery()} scopedRequestId={link.request_id} projectRevision={qaScope.revision} deliveryEnabled={qaDeliveryAllowed}/>{/key}{/if}
 {/if}
 {#if focus==='materials'||residentialOnly}{#key link.request_id+draftQuery()}<ResidentialMaterials {token} {projectId} {projectName} requestId={link.request_id} scopeQuery={draftQuery()} residential={residentialOnly||link.customer_type==='persona'}/>{/key}{/if}
 {#if focus==='finance'}{#key link.request_id+draftQuery()}<StudioProjectFinance {token} {projectId} {projectName} requestId={link.request_id} scopeQuery={draftQuery()}/>{/key}{/if}
 {#if focus==='publication'}{#key link.request_id+draftQuery()}<StudioPublication {token} projects={[{id:projectId,name:projectName}]} fixedProject={projectId} scopeQuery={draftQuery()}/>{/key}{/if}</section>
 {/if}
 {#if !qaScope}
 {#if link}
  <section class="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
   <div class="flex flex-wrap gap-3 justify-between items-start"><div><p class="text-xs font-bold uppercase tracking-wide text-teal-700">Registro comercial vinculado</p><h3 class="font-extrabold text-lg mt-1">{link.title}</h3><p class="text-sm text-slate-600">Presupuesto y contrato pertenecen al mismo expediente.</p></div><span class="rounded-full px-3 py-1.5 text-xs font-semibold bg-teal-50 text-teal-900 border border-teal-100">✓ Cliente vinculado</span></div>
   {#if approved.length}
    <div class="flex flex-wrap items-end gap-3"><label class="block min-w-0 flex-1 text-sm font-semibold">Presupuesto aprobado<select class="block mt-1 border border-slate-300 rounded-xl p-3 w-full" bind:value={selected}>{#each approved as v}<option value={v.id}>{v.title} · R{v.version_no} · {money(v.total_cents)}</option>{/each}</select></label><button type="button" class="rounded-xl border border-teal-300 text-teal-800 font-semibold px-4 py-3 text-sm" disabled={busy} onclick={async()=>{if(showQuotes){await load();showQuotes=false}else showQuotes=true}}>{showQuotes?'Volver al contrato':'Gestionar presupuesto e historial'}</button><button type="button" disabled={busy||!selected} onclick={exportSelectedQuote} class="rounded-xl bg-teal-800 text-white font-semibold px-4 py-3 text-sm disabled:opacity-50">Descargar ZIP comercial aprobado</button></div>{#if zipMessage}<p role="status" class="text-sm text-teal-900">{zipMessage}</p>{/if}
   {:else}
    <div class="rounded-xl bg-slate-50 border p-4 flex flex-wrap justify-between items-center gap-4"><div class="flex-1 min-w-[180px]"><p class="font-bold">{versions.length?'Completa y aprueba el presupuesto':'Crea el presupuesto del proyecto'}</p><p class="text-sm text-slate-600 mt-1">Aprueba el presupuesto aquí mismo con «Revisar y aprobar presupuesto». Después pulsa «Usar presupuesto y preparar contrato». No necesitas emitir la cotización ni esperar la aceptación del cliente para redactar el contrato.</p></div><button type="button" class="rounded-xl bg-teal-800 text-white px-4 py-3 font-bold text-sm disabled:opacity-50" disabled={busy} onclick={()=>showQuotes=true}>{versions.length?'Continuar presupuesto →':'+ Crear presupuesto'}</button></div>
   {/if}
  </section>
 {/if}
 {#if selected&&!showQuotes}{#key selected}<ServiceContract {token} quoteId={selected} initiallyOpen={true} customerName={directName} customerPhone={directPhone} projectTitle={projectName} projectCustomerType={directType} onStateChange={value=>contractState=value}/>{/key}{/if}
 {#if showQuotes&&link}{#key link.request_id}<div class="flex justify-between items-center gap-2 flex-wrap"><h3 class="font-extrabold text-lg">Paso 2 · Preparar presupuesto</h3><button type="button" class="border border-teal-200 rounded-xl bg-white text-teal-800 font-semibold px-4 py-2 text-sm" disabled={busy} onclick={async()=>{await load();showQuotes=false}}>← Volver al contrato</button></div><QuoteManager {token} requestId={link.request_id} canReview={true} startEditor={!versions.length||versions[0]?.status==='draft'} projectMaterials={projectMaterials} projectHasAutomatic={projectHasAutomatic} showContracts={false} manageContractHistory={true} onUseContract={useContract}/>{/key}{/if}
 {/if}
</section>
