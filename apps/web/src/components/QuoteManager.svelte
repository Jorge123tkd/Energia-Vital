<script lang="ts">
 import EconomyFiles from './EconomyFiles.svelte';
 import {askEditor as bnDecision} from '../lib/proview/dialog.js';
 const confirmAction=(message:string)=>bnDecision(message,{titleText:'Bonaire',accept:'Confirmar'});
  import { onMount } from 'svelte';
  import { api,apiRequest,desktopStudioBridge } from '../lib/api';
  import {printCommercialQuote,downloadCommercialQuoteHtml,commercialQuoteHtml} from '../lib/commercial-quote-print';
  import ServiceContract from './ServiceContract.svelte';
  import {downloadApprovedQuoteZip} from '../lib/commercial-quote-zip';
  import {selectedQuoteMaterials,type ProjectMaterialChoice} from '../lib/quote-materials.js';

  type Item={product_id?:string;description:string;quantity:number;unit_price_usd_cents:number;
    line_total_usd_cents:number};
  type Version={customer_decision?:{decision:string;note:string;source:string;evidence?:string;decided_at:string}|null;id:string;request_id:string;version_no:number;title:string;currency:string;
    items:Item[];subtotal_cents:number;taxes_cents:number;freight_cents:number;
    discount_cents:number;total_cents:number;valid_until:string|null;
    delivery_terms:string|null;warranty_terms:string|null;payment_terms:string|null;
    stock_notes:string|null;tax_notes:string|null;freight_notes:string|null;
    internal_notes:string|null;status:string;created_by_email:string;studio_project_id?:string|null;studio_dossier_id?:string|null;studio_generation?:string|null;studio_revision?:string|null;
    issued_at?:string|null;reviewed_by_email?:string|null;review_reason?:string|null;created_at:string;updated_at:string};
  type ItemEdit={product_id?:string;key:number;description:string;quantity:number;price_usd:number|undefined};
  let {token,requestId,canReview=false,residentialProposal=null,startEditor=false,showContracts=true,manageContractHistory=false,onUseContract,projectMaterials=[],projectHasAutomatic=false,scopeQuery='',projectRevision='',deliveryEnabled=false}:{scopeQuery?:string;projectRevision?:string;deliveryEnabled?:boolean;token:string;requestId:string;canReview?:boolean;startEditor?:boolean;showContracts?:boolean;manageContractHistory?:boolean;projectMaterials?:ProjectMaterialChoice[];projectHasAutomatic?:boolean;onUseContract?: (id:string)=>Promise<void>|void;residentialProposal?:{revision:number;items:{description:string;quantity:number;unit_price_usd_cents:number}[];stockNotes:string;planningNotes:string;canImport:boolean}|null}=$props();
  let versions:Version[]=$state([]),loading=$state(false),busy=$state(false),
    editorOpen=$state(false),error=$state(''),success=$state(''),truncated=$state(false);
  let title=$state(''),items:ItemEdit[]=$state([]),validUntil=$state('');
  let taxesUsd=$state(0),freightUsd=$state(0),discountUsd=$state(0);
  let deliveryTerms=$state(''),warrantyTerms=$state(''),paymentTerms=$state('');
  let stockNotes=$state(''),taxNotes=$state(''),freightNotes=$state(''),internalNotes=$state('');
  let reviewReason=$state('');
  let decisionsAvailable=$state(false),decisionId=$state(''),decisionValue=$state('changes'),decisionNote=$state(''),decisionEvidence=$state('');
  const decisions:Record<string,string>={accept:'Aceptada por el cliente',changes:'Modificaciones solicitadas',reject:'No aceptada por el cliente'};
  async function recordDecision(v:Version){if(scopeQuery&&!deliveryEnabled||busy||!canReview)return;if(!await confirmAction('¿Registrar evidencia de la respuesta real del cliente? Esto no es firma de contrato.'))return;busy=true;error='';success='';try{await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/customer-decision'+scopeQuery,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({decision:decisionValue,note:decisionNote,evidence:decisionEvidence})});decisionId='';success='Respuesta documentada.';await reload()}catch(e){error=(e as Error).message}finally{busy=false}}
  let nextKey=0;
  let editingDraft=$state<{id:string;updated_at:string;version_no:number}|null>(null);
  let expectedLatest=$state<string|null>(null);
  let tariffs=$state<any[]>([]),tariffSearch=$state(''),tariffId=$state(''),tariffBusy=$state(false),tariffError=$state(''),tariffNext=$state<string|null>(null),tariffSource=$state('tariffs');
  async function loadTariffs(more=false){
    tariffBusy=true;tariffError='';if(!more){tariffs=[];tariffId='';tariffNext=null}
    try{const p=new URLSearchParams({search:tariffSearch});if(more&&tariffNext)p.set('after',tariffNext);
      const r=await apiRequest('/api/quotes/tariffs'+(tariffSource==='products'?'/products':'')+'?'+p,{headers:{Authorization:'Bearer '+token}});
      tariffs=more?[...tariffs,...r.tariffs]:r.tariffs;tariffNext=r.next;tariffId='';
    }catch(e){tariffError=(e as Error).message}finally{tariffBusy=false}
  }
  function addTariff(){
    const t=tariffs.find(t=>t.code===tariffId);if(!t||items.length>=60||t.sale_cents==null)return;
    const entry={key:++nextKey,...(tariffSource==='products'?{product_id:t.code}:{}),description:(t.name+' ('+t.unit+')').slice(0,180),quantity:1,price_usd:t.sale_cents/100};
    items=items.length===1&&!items[0].description?[entry]:[...items,entry];tariffId='';
  }
  const states:Record<string,string>={
    draft:'Borrador interno',in_review:'Pendiente de revisión humana',
    approved_internal:'Aprobada internamente (no emitida)',
    rejected:'Rechazada',superseded:'Sustituida por nueva versión'
  };
  const amount=(c:number)=>new Intl.NumberFormat('es-CU',{
    minimumFractionDigits:2,maximumFractionDigits:2
  }).format(c/100)+' USD';
  const cents=(usd:number|undefined)=>Math.round(Number(usd)*100);
  const estimated=$derived(items.reduce((s,i)=>s+
    Math.round(Math.round(Number(i.quantity)*1000)*cents(i.price_usd)/1000),0)
    +cents(taxesUsd)+cents(freightUsd)-cents(discountUsd));
  function line():ItemEdit{return {key:++nextKey,description:'',quantity:1,price_usd:undefined};}
  let materialSelection=$state<string[]>([]),materialFilter=$state(''),materialOpen=$state(false);
  let visibleMaterials=$derived(projectMaterials.filter(m=>(m.description+' '+m.site+' '+m.source).toLowerCase().includes(materialFilter.trim().toLowerCase())));
  function toggleMaterial(id:string,checked:boolean){materialSelection=checked?[...new Set([...materialSelection,id])]:materialSelection.filter(x=>x!==id)}
  function importProjectMaterials(){if(busy)return;try{const existing=items.filter(i=>i.description.trim()||i.price_usd!==undefined);const rows=selectedQuoteMaterials(projectMaterials,materialSelection,60-existing.length);items=[...existing,...rows.map(r=>({...r,key:++nextKey,price_usd:undefined}))];materialSelection=[];materialOpen=false;error='';success='Partidas seleccionadas incorporadas. Introduce el precio de venta de cada una.'}catch(e){error=(e as Error).message}}
  async function emptyItems(){if(items.some(i=>i.description.trim())&&!await confirmAction('¿Vaciar las partidas del formulario? El presupuesto guardado no cambia hasta guardar.'))return;items=[];materialSelection=[];}
  async function copyPreviousItems(){const previous=versions.find(v=>v.id!==editingDraft?.id);if(!previous)return;if(!await confirmAction('¿Sustituir las partidas del formulario por las de la versión '+previous.version_no+'? Revisa cantidades y precios.'))return;items=previous.items.map(i=>({key:++nextKey,...('product_id' in i&&typeof i.product_id==='string'?{product_id:i.product_id}:{}),description:i.description,quantity:i.quantity,price_usd:i.unit_price_usd_cents/100}));}
  function openQuoteDialog(node:HTMLDialogElement){node.showModal();return {destroy(){if(node.open)node.close()}}}
  async function closeQuoteEditor(){if(!busy&&await confirmAction('¿Cerrar el editor? Las modificaciones no guardadas se perderán.'))editorOpen=false;}
  async function reload(){
    loading=true;error='';
    try{
      const result=await api.quoteVersions(token,requestId);
      versions=result.versions||[];truncated=Boolean(result.truncated);decisionsAvailable=Boolean(result.decisions_available);
    }catch(e){error=e instanceof Error?e.message:'No se pudieron consultar las cotizaciones.';}
    finally{loading=false;}
  }
  async function begin(source?:Version){
    if(versions[0]?.status==='in_review')return;
    const latest=versions[0];
    if(source&&latest?.status==='draft'&&latest.id!==source.id&&!await confirmAction('¿Copiar los datos de la versión '+source.version_no+' al borrador actual? Los cambios solo se aplicarán al guardar.'))return;
    const last=source||(latest?.status==='draft'?latest:undefined);
    expectedLatest=latest?.id||null;editingDraft=latest?.status==='draft'?{id:latest.id,updated_at:latest.updated_at,version_no:latest.version_no}:null;
    title=last?.title||'Propuesta comercial';
    items=last?.items?.length?last.items.map(i=>({
      key:++nextKey,...('product_id' in i&&typeof i.product_id==='string'?{product_id:i.product_id}:{}),description:i.description,quantity:i.quantity,
      price_usd:i.unit_price_usd_cents/100
    })):[];materialSelection=[];materialFilter='';materialOpen=false;
    taxesUsd=(last?.taxes_cents||0)/100;
    freightUsd=(last?.freight_cents||0)/100;
    discountUsd=(last?.discount_cents||0)/100;
    validUntil=last?.valid_until||'';
    deliveryTerms=last?.delivery_terms||'';
    warrantyTerms=last?.warranty_terms||'';
    paymentTerms=last?.payment_terms||'';
    stockNotes=last?.stock_notes||'';
    taxNotes=last?.tax_notes||'';
    freightNotes=last?.freight_notes||'';
    internalNotes=last?.internal_notes||'';
    error='';success='';editorOpen=true;void loadTariffs();
  }
  async function importResidential(){
    const p=residentialProposal;if(!p?.canImport||busy)return;
    if(!await confirmAction('¿Sustituir las partidas de este borrador por el levantamiento residencial guardado? Las versiones anteriores no cambian.'))return;
    items=p.items.map(i=>({key:++nextKey,...('product_id' in i&&typeof i.product_id==='string'?{product_id:i.product_id}:{}),description:i.description,quantity:i.quantity,price_usd:i.unit_price_usd_cents/100}));
    stockNotes=p.stockNotes;title='Propuesta residencial';
    taxesUsd=0;freightUsd=0;discountUsd=0;
    internalNotes=['Origen: levantamiento residencial revisión '+p.revision+'. Revisa impuestos, transporte y descuentos.',p.planningNotes,internalNotes].filter(Boolean).join('\n').slice(0,1000);
  }
  async function saveDraft(e:SubmitEvent){
    e.preventDefault();
    if(busy)return;
    if(!items.length){error='Añade al menos una partida antes de guardar.';return}
    if(items.some(i=>i.price_usd===undefined||!Number.isFinite(i.price_usd))){error='Indica el precio de venta de cada partida. Usa cero solo si corresponde.';return}
    busy=true;error='';success='';
    try{
      const body={
        expected_latest_id:expectedLatest,title:title.trim(),
        items:items.map(i=>({
          ...(i.product_id?{product_id:i.product_id}:{}),description:i.description.trim(),quantity:Number(i.quantity),
          unit_price_usd_cents:cents(i.price_usd)
        })),
        taxes_usd_cents:cents(taxesUsd),freight_usd_cents:cents(freightUsd),
        discount_usd_cents:cents(discountUsd),valid_until:validUntil||null,
        delivery_terms:deliveryTerms.trim()||null,
        warranty_terms:warrantyTerms.trim()||null,
        payment_terms:paymentTerms.trim()||null,
        stock_notes:stockNotes.trim()||null,
        tax_notes:taxNotes.trim()||null,
        freight_notes:freightNotes.trim()||null,
        internal_notes:internalNotes.trim()||null
      };
      const r=editingDraft?await apiRequest('/api/quotes/'+encodeURIComponent(editingDraft.id)+'/draft'+scopeQuery,{method:'PATCH',headers:{Authorization:'Bearer '+token},body:JSON.stringify({...body,expected_updated_at:editingDraft.updated_at})}):await apiRequest('/api/quotes/requests/'+encodeURIComponent(requestId)+'/versions'+scopeQuery,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)});
      success='Borrador '+r.version_no+' guardado. No se envió al cliente.';
      editorOpen=false;await reload();
    }catch(e){error=e instanceof Error?e.message:'No se pudo guardar el borrador.';}
    finally{busy=false;}
  }
  async function submit(v:Version){
    if(busy)return;
    if(!await confirmAction('¿Enviar esta versión a revisión interna? No se enviará al cliente.'))return;
    busy=true;error='';success='';
    try{
      const r=await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/submit'+scopeQuery,{method:'PATCH',headers:{Authorization:'Bearer '+token},body:'{}'});
      success=r.message;await reload();
    }catch(e){error=e instanceof Error?e.message:'No se pudo solicitar la revisión.';}
    finally{busy=false;}
  }
  async function review(v:Version,decision:'approve'|'reject'){
    if(!canReview||busy)return;
    if(decision==='reject'&&reviewReason.trim().length<3){
      error='Debes escribir el motivo de rechazo (mínimo 3 caracteres).';return;
    }
    if(!await confirmAction((decision==='approve'
      ?'¿Registrar aprobación SOLO INTERNA? No se emite ni envía ninguna oferta.'
      :'¿Rechazar esta versión y conservar el historial?')))return;
    busy=true;error='';success='';
    try{
      const r=await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/review'+scopeQuery,{method:'PATCH',headers:{Authorization:'Bearer '+token},body:JSON.stringify({decision,reason:reviewReason.trim()})});
      success=r.message;reviewReason='';await reload();
    }catch(e){error=e instanceof Error?e.message:'No se pudo registrar la revisión.';}
    finally{busy=false;}
  }
  async function approveDraft(v:Version){
    if(!canReview||busy||loading||v.status!=='draft'||v.id!==versions[0]?.id)return;
    if(!await confirmAction('¿Revisaste las partidas, importes, vigencia y condiciones? Se registrará la revisión y aprobación interna del presupuesto. No se enviará al cliente ni se marcará como aceptado.'))return;
    busy=true;error='';success='';
    try{await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/submit'+scopeQuery,{method:'PATCH',headers:{Authorization:'Bearer '+token},body:'{}'});const r=await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/review'+scopeQuery,{method:'PATCH',headers:{Authorization:'Bearer '+token},body:JSON.stringify({decision:'approve',reason:reviewReason.trim()})});success=r.message;reviewReason='';await reload();}
    catch(e){const message=e instanceof Error?e.message:'No se confirmó la aprobación.';await reload();error=message+' Consulta el estado actualizado antes de reintentar.';}
    finally{busy=false;}
  }
  async function useContract(v:Version){
    if(!onUseContract||busy||loading||v.status!=='approved_internal')return;
    if(v.customer_decision&&v.customer_decision.decision!=='accept'){error='El cliente solicitó cambios o rechazó esta versión. Prepara una copia corregida.';return;}
    busy=true;error='';try{await onUseContract(v.id)}catch(e){error=(e as Error).message}finally{busy=false}
  }
  async function issue(v:Version){
    if(scopeQuery&&!deliveryEnabled||!canReview||busy||v.issued_at)return;
    if(!await confirmAction('¿Emitir esta cotización al titular del expediente? Será visible en su cuenta y Telegram.'))return;
    busy=true;error='';success='';
    try{
      // Existing authenticated contract read exposes the actual request, not
      // a guessed customer link. No new endpoint or server deployment needed.
      const info=await apiRequest('/api/quotes/contracts/'+encodeURIComponent(v.id)+'?contract_models=1',{headers:{Authorization:'Bearer '+token}});
      const linked=info?.quote;
      if(!linked||linked.id!==v.id||scopeQuery&&linked.request_id!==requestId||typeof info.today!=='string')throw Error('No se pudo verificar el expediente. Actualiza antes de emitir.');
      if(!linked.customer_id)throw Error('Este contacto no tiene cuenta web vinculada. El presupuesto ya puede usarse en el contrato; imprime o descarga el PDF para entregarlo directamente.');
      if(['cancelled','completed'].includes(linked.request_status))throw Error('La solicitud está cerrada. Revisa su estado antes de emitir.');
      if(!v.valid_until||v.valid_until<info.today)throw Error('El presupuesto está vencido o no tiene vigencia. Crea una copia editable, corrige la fecha y apruébala.');
      const r=await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/issue'+scopeQuery,{method:'POST',headers:{Authorization:'Bearer '+token},body:'{}'});success=r.message;await reload();
    }
    catch(e){error=e instanceof Error?e.message:'No se pudo emitir.';}
    finally{busy=false;}
  }
  async function draftAction(v:Version,action:'delete-draft'|'withdraw-review',openEditor=true){
    if(busy||!canReview)return;
    if(!await confirmAction(action==='delete-draft'?'¿Eliminar este borrador sin enviar? Se conserva el historial aprobado.':'¿Retirar esta revisión para editar el mismo borrador?'))return;
    busy=true;error='';success='';
    try{const r=await apiRequest('/api/quotes/'+encodeURIComponent(v.id)+'/'+action+scopeQuery,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({expected_updated_at:v.updated_at})});await reload();success=r.message;if(action==='withdraw-review'&&!error&&openEditor)begin();}
    catch(e){error=(e as Error).message}finally{busy=false}
  }
  async function exportQuoteZip(v:Version){if(scopeQuery||!canReview||busy||v.status!=='approved_internal')return;busy=true;error='';success='';try{if(await downloadApprovedQuoteZip(token,requestId,v.id))success='ZIP del presupuesto aprobado preparado. No se ha enviado al cliente.'}catch(e){error=(e as Error).message}finally{busy=false}}
  async function outputQuote(v:Version,kind:'print'|'html'){
    const approved=!scopeQuery&&v.status==='approved_internal',native=desktopStudioBridge();
    try{if(native){const name=(scopeQuery?'QA-PRIVADO-':'')+'Bonaire-propuesta-'+v.id.replace(/[^A-Za-z0-9_-]/g,'')+'-R'+v.version_no,html=commercialQuoteHtml(v,approved,!!scopeQuery);if(kind==='print'){if(!native.preview)throw Error('Actualiza Studio para abrir vista previa.');await native.preview(html,{name,approved,intent:'preview'})}else{if(!native.saveFile)throw Error('Actualiza Studio para guardar archivos.');await native.saveFile(name+'.html',new TextEncoder().encode(html))}}else if(kind==='print')printCommercialQuote(v,approved,!!scopeQuery);else downloadCommercialQuoteHtml(v,approved,!!scopeQuery)}catch(e){error=(e as Error).message}
  }
  onMount(()=>{void (async()=>{await reload();if(startEditor&&!error&&(!versions.length||versions[0]?.status==='draft'))begin()})();});
</script>

<section class="rounded-2xl border border-slate-200 bg-white p-4 space-y-4" aria-label="Cotizaciones privadas">
 {#if scopeQuery}<p class="rounded-xl bg-amber-50 border p-3 text-sm">{deliveryEnabled?'Edición y entrega comercial autorizadas para la revisión confirmada. Cada operación verifica el permiso de nuevo.':'QA · Edición y revisión interna. No se autoriza emisión, entrega ni registro de respuesta del cliente.'}</p>{/if}
  <div class="flex flex-wrap justify-between items-start gap-3">
    <div>
      <h3 class="font-extrabold text-lg text-slate-900">Presupuestos del cliente</h3>
      <p class="text-xs text-slate-600 mt-1">Crea, revisa y aprueba el presupuesto que utilizarás en el contrato. Importes en USD.</p>
    </div>
    <div class="flex gap-2 flex-wrap">
      <button type="button" onclick={reload} disabled={busy||loading}
        class="text-xs font-bold rounded-lg border border-slate-300 px-3 py-2">Actualizar</button>
      <button type="button" onclick={()=>begin()} disabled={busy||loading||versions[0]?.status==='in_review'}
        class="text-xs font-bold rounded-lg bg-teal-700 text-white px-3 py-2">
        {versions[0]?.status==='draft'?'Editar presupuesto':versions.length?'+ Nuevo presupuesto':'+ Primer borrador'}
      </button>
    </div>
  </div>
  <p class="rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs p-3">
    <strong>Para preparar un contrato basta aprobar internamente el presupuesto.</strong> No es obligatorio emitir primero la cotización al cliente. La emisión en su cuenta web es opcional y requiere una cuenta activa; si no tiene cuenta, entrega el PDF directamente.
  </p>
  {#if error}<p role="alert" class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>{/if}
  {#if success}<p role="status" class="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950">{success}</p>{/if}
  {#if loading}<p role="status" class="text-sm text-slate-600">Cargando cotizaciones…</p>{/if}
  {#if truncated}<p class="text-xs text-amber-900">Hay más de 100 versiones; este resumen solo muestra las recientes.</p>{/if}
  {#each versions as v (v.id)}
    <article class="rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
      <div class="flex flex-wrap justify-between gap-3">
        <div>
          <h4 class="font-extrabold">Versión {v.version_no} · {v.title}</h4>
          <p class="text-xs text-slate-500 mt-1">Preparó: {v.created_by_email} · {v.created_at.slice(0,10)}</p>
          {#if v.studio_revision}<p class="text-xs text-slate-600 mt-1">Origen técnico verificado: proyecto {v.studio_project_id} · revisión {v.studio_revision}</p>{#if projectRevision&&v.studio_revision!==projectRevision}<p class="text-xs font-semibold text-amber-800 mt-1">Revisión técnica desactualizada. Reabre el borrador y guárdalo con la revisión vigente antes de enviarlo a aprobación.</p>{/if}{/if}
        </div>
        <div class="text-right">
          <p class="font-extrabold text-teal-900">{amount(v.total_cents)}</p>
          <p class="text-xs font-semibold">{v.issued_at?'Emitida al cliente':states[v.status]||v.status}</p>
        </div>
      </div>
      {#if canReview&&v.status==='approved_internal'&&(!v.customer_decision||v.customer_decision.decision==='accept')}<EconomyFiles label={'presupuesto '+v.version_no} name={'Presupuesto-'+v.id+'-R'+v.version_no} build={t=>t.budget(v)}/>{/if}
      <button type="button" class="border rounded px-3 py-2 text-xs" onclick={()=>outputQuote(v,'print')}>Imprimir / guardar PDF</button>
      <button type="button" class="border rounded px-3 py-2 text-xs" onclick={()=>outputQuote(v,'html')}>Descargar HTML imprimible</button>
      {#if !scopeQuery&&canReview&&v.status==='approved_internal'&&(!v.customer_decision||v.customer_decision.decision==='accept')}<button type="button" disabled={busy||loading} class="border rounded px-3 py-2 text-xs font-semibold text-teal-800" onclick={()=>exportQuoteZip(v)}>Descargar ZIP comercial aprobado</button>{/if}
      <details>
        <summary class="text-xs font-bold text-teal-800 underline cursor-pointer">Ver partidas, importes y condiciones</summary>
        <div class="mt-3 space-y-2 text-xs">
          {#each v.items as i}
            <div class="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1">
              <span>{i.quantity} × {i.description} ({amount(i.unit_price_usd_cents)} c/u)</span>
              <strong>{amount(i.line_total_usd_cents)}</strong>
            </div>
          {/each}
          <p>Subtotal: {amount(v.subtotal_cents)} · Impuestos: {amount(v.taxes_cents)} · Transporte: {amount(v.freight_cents)} · Descuento: {amount(v.discount_cents)}</p>
          <p>Vigencia: {v.valid_until||'Pendiente'} · Entrega: {v.delivery_terms||'Pendiente'} · Garantía: {v.warranty_terms||'Pendiente'}</p>
          <p>Pago: {v.payment_terms||'Pendiente'}</p>
          <p>Existencias: {v.stock_notes||'Por revisar'}</p>
          <p>Impuestos: {v.tax_notes||'Por revisar'}</p>
          <p>Transporte: {v.freight_notes||'Por revisar'}</p>
          {#if v.internal_notes}<p class="whitespace-pre-wrap">Nota interna: {v.internal_notes}</p>{/if}
        </div>
      </details>
      {#if v.customer_decision}<div class="bg-teal-50 rounded p-2 text-sm"><strong>{decisions[v.customer_decision.decision]}</strong><p>{v.customer_decision.decided_at.slice(0,10)} · {v.customer_decision.source==='customer'?'Cuenta del cliente':'Evidencia registrada por administración'}</p><p class="whitespace-pre-wrap">{v.customer_decision.note}</p>{#if v.customer_decision.evidence}<p class="text-xs">{v.customer_decision.evidence}</p>{/if}</div>
      {:else if (!scopeQuery||deliveryEnabled)&&canReview&&decisionsAvailable&&v.status==='approved_internal'}<button type="button" disabled={busy} onclick={()=>{decisionId=v.id;decisionValue='changes';decisionNote='';decisionEvidence=''}} class="border rounded px-3 py-2 text-xs">Registrar respuesta documentada</button>
      {#if decisionId===v.id}<form class="space-y-2 border rounded p-3" onsubmit={e=>{e.preventDefault();void recordDecision(v)}}><label class="block text-sm">Decisión<select class="block w-full border rounded p-2" bind:value={decisionValue}><option value="accept">Acepta</option><option value="changes">Solicita modificaciones</option><option value="reject">No acepta</option></select></label><label class="block text-sm">Observaciones<textarea class="block w-full border rounded p-2" bind:value={decisionNote} required={decisionValue==='changes'} minlength={decisionValue==='changes'?3:0} maxlength="1000"></textarea></label><label class="block text-sm">Evidencia de la respuesta (referencia al documento o comunicación real)<textarea class="block w-full border rounded p-2" required minlength="12" maxlength="1000" bind:value={decisionEvidence}></textarea></label><button type="submit" disabled={busy} class="bg-teal-800 text-white rounded px-3 py-2">Registrar</button><button type="button" disabled={busy} onclick={()=>decisionId=''} class="ml-2">Cancelar</button></form>{/if}
      {/if}
      {#if onUseContract&&canReview&&v.status==='approved_internal'&&(!v.customer_decision||v.customer_decision.decision==='accept')}
       <div class="rounded-xl border border-teal-200 bg-teal-50 p-3 space-y-2"><p class="text-sm font-bold">Presupuesto aprobado: continúa al contrato.</p><p class="text-xs">No necesitas emitir la cotización al cliente para preparar su contrato.</p><button type="button" disabled={busy||loading} onclick={()=>useContract(v)} class="rounded-lg bg-teal-800 text-white font-bold px-4 py-2 text-sm">Usar presupuesto y preparar contrato →</button></div>
      {/if}
      {#if !scopeQuery&&manageContractHistory&&canReview&&v.status==='approved_internal'}<ServiceContract {token} quoteId={v.id} historyOnly={true}/>{:else if !scopeQuery&&showContracts&&canReview&&v.status==='approved_internal'&&(!v.customer_decision||v.customer_decision.decision==='accept')}<ServiceContract {token} quoteId={v.id}/>{/if}
      {#if v.status!=='draft'&&v.status!=='in_review'&&canReview}<div class="rounded-xl border bg-slate-50 p-3 space-y-2"><p class="text-xs text-slate-700">{v.issued_at||v.customer_decision?'Documento con historial comercial: se conserva el original.':'Esta versión está cerrada para edición directa.'}</p><button type="button" disabled={busy||loading||versions[0]?.status==='in_review'} onclick={()=>begin(v)} class="rounded-lg border border-teal-200 bg-white text-teal-900 px-3 py-2 text-sm font-semibold">Corregir mediante copia editable</button></div>{/if}
      {#if v.reviewed_by_email}
        <p class="text-xs text-slate-600">Revisó: {v.reviewed_by_email}{v.review_reason?' · '+v.review_reason:''}</p>
      {/if}
      {#if v.issued_at}
        <p class="text-xs text-teal-800">Emitida: {v.issued_at.slice(0,10)}</p>
      {:else if (!scopeQuery||deliveryEnabled)&&v.status==='approved_internal' && canReview}
        <button type="button" disabled={busy} onclick={()=>issue(v)} class="rounded-lg bg-teal-700 text-white font-semibold text-xs px-3 py-2">Emitir cotización al cliente</button>
      {/if}
      {#if v.status==='draft'}
        {#if canReview&&v.id===versions[0]?.id}<div class="rounded-xl border border-teal-200 bg-teal-50 p-3 space-y-2"><p class="text-sm font-semibold">¿Ya revisaste el presupuesto?</p><p class="text-xs">Como administrador puedes registrar la revisión y aprobarlo en un solo paso. No se envía ni se acepta en nombre del cliente.</p><button type="button" disabled={busy||loading} onclick={()=>approveDraft(v)} class="rounded-lg bg-teal-800 text-white px-4 py-2 text-sm font-bold">Revisar y aprobar presupuesto</button></div>{/if}
        <button type="button" disabled={busy} onclick={()=>submit(v)}
          class="rounded-lg bg-teal-700 text-white font-semibold text-xs px-3 py-2">Enviar a revisión interna</button>
        {#if v.id===versions[0]?.id}<div class="flex flex-wrap gap-2"><button type="button" disabled={busy} onclick={()=>begin()} class="border rounded px-3 py-2 text-xs">Editar borrador</button>{#if canReview}<button type="button" disabled={busy} onclick={()=>draftAction(v,'delete-draft')} class="border border-red-300 text-red-800 rounded px-3 py-2 text-xs">Eliminar borrador</button>{/if}</div>{/if}<p class="text-xs text-slate-500">Corrige el mismo borrador sin acumular revisiones.</p>
      {/if}
      {#if v.status==='in_review'}
        {#if canReview}
          <div class="flex flex-wrap gap-2"><button type="button" disabled={busy} onclick={()=>draftAction(v,'withdraw-review')} class="border rounded-lg px-3 py-2 text-sm font-semibold">Retirar revisión y editar</button><button type="button" disabled={busy} onclick={()=>draftAction(v,'withdraw-review',false)} class="border rounded-lg px-3 py-2 text-sm">Volver a borrador (para eliminarlo)</button></div>
          <label class="block text-xs font-semibold">Observaciones del administrador (obligatorias al rechazar)
            <textarea rows="2" maxlength="500" bind:value={reviewReason}
              class="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm"></textarea>
          </label>
          <div class="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onclick={()=>review(v,'approve')}
              class="rounded-lg bg-teal-700 text-white font-semibold text-xs px-3 py-2">Aprobar INTERNAMENTE</button>
            <button type="button" disabled={busy} onclick={()=>review(v,'reject')}
              class="rounded-lg border border-red-300 text-red-800 font-semibold text-xs px-3 py-2">Rechazar versión</button>
          </div>
        {:else}
          <p class="text-xs text-amber-900">Esperando revisión de un administrador general.</p>
        {/if}
      {/if}
    </article>
  {:else}
    {#if !loading}<p class="text-sm text-slate-500">Todavía no existen versiones para esta solicitud.</p>{/if}
  {/each}
</section>

{#if editorOpen}
  <dialog use:openQuoteDialog oncancel={e=>{e.preventDefault();closeQuoteEditor()}} aria-label="Borrador interno de cotización"
      class="quote-editor rounded-2xl bg-white text-slate-900 shadow-2xl">
      <div class="p-4 sm:p-6 space-y-4">
      <div class="flex flex-wrap justify-between gap-3 items-start">
        <div>
          <h3 class="font-extrabold text-lg">{editingDraft?'Editar borrador '+editingDraft.version_no:'Nueva versión '+(versions.length?versions[0].version_no+1:1)}</h3>
          <p class="text-xs text-slate-600">{editingDraft?'Los cambios se guardarán en este mismo borrador.':'Las versiones aprobadas se conservan.'}</p>
        </div>
        <button type="button" onclick={closeQuoteEditor} disabled={busy} aria-label="Cerrar" class="rounded-lg bg-slate-100 p-2">✕</button>
      </div>
      {#if error}<p role="alert" class="rounded-lg bg-red-50 p-3 text-red-800 text-sm">{error}</p>{/if}
      <form onsubmit={saveDraft} class="space-y-4">
        <label class="block text-sm font-semibold">Asunto
          <input type="text" bind:value={title} minlength="3" maxlength="180" required
            class="block w-full mt-1 border border-slate-300 rounded-lg p-2"/>
        </label>
        <fieldset class="border border-slate-200 rounded-xl p-3 space-y-2">
          <legend class="font-bold text-sm px-1">Partidas y precios unitarios en USD</legend>
          <div class="rounded-xl bg-teal-50 border border-teal-200 p-3 space-y-2"><p class="text-sm font-bold">Elige las partidas que realmente necesitas</p><p class="text-xs text-slate-600">Los presupuestos nuevos empiezan vacíos. No se cargan materiales ni precios privados automáticamente.</p><div class="flex flex-wrap gap-2"><button type="button" disabled={busy||items.length>=60} onclick={()=>items=[...items,line()]} class="rounded-lg bg-teal-800 text-white px-3 py-2 font-semibold text-sm">+ Añadir manualmente</button>{#if projectMaterials.length||projectHasAutomatic}<button type="button" disabled={busy} onclick={()=>materialOpen=!materialOpen} class="border rounded-lg bg-white px-3 py-2 font-semibold text-sm">{materialOpen?'Ocultar inventario':'Traer del inventario del proyecto'} ({projectMaterials.length})</button>{/if}{#if versions.some(v=>v.id!==editingDraft?.id)}<button type="button" disabled={busy} onclick={copyPreviousItems} class="border rounded-lg bg-white px-3 py-2 text-sm">Usar partidas de versión anterior</button>{/if}{#if items.length}<button type="button" disabled={busy} onclick={emptyItems} class="border border-red-200 rounded-lg bg-white px-3 py-2 text-red-800 text-sm">Vaciar partidas</button>{/if}</div></div>
          {#if materialOpen}<section class="rounded-xl border p-3 space-y-2"><h4 class="font-bold text-sm">Seleccionar materiales guardados</h4>{#if projectHasAutomatic}<p class="text-xs text-amber-900">Las sugerencias automáticas no seleccionadas no se importan. En Inventario técnico puedes añadirlas individualmente o usar «Conservar actuales y pasar a selección»; guarda el proyecto y vuelve a abrir este presupuesto.</p>{/if}<input aria-label="Buscar materiales del proyecto" bind:value={materialFilter} placeholder="Material o instalación" class="w-full border rounded-lg p-2"/><div class="max-h-64 overflow-y-auto divide-y">{#each visibleMaterials as m (m.id)}<label class="flex gap-3 items-start p-2 text-sm"><input type="checkbox" disabled={m.quantity===null} checked={materialSelection.includes(m.id)} onchange={e=>toggleMaterial(m.id,e.currentTarget.checked)}/><span class="min-w-0 break-words"><strong>{m.description}</strong><br/><small>{m.site} · {m.source} · Cantidad: {m.quantity??m.quantityNote??'Pendiente en inventario'}</small></span></label>{:else}<p class="p-2 text-sm text-slate-500">No hay partidas guardadas que coincidan.</p>{/each}</div><button type="button" disabled={busy||!materialSelection.length} onclick={importProjectMaterials} class="rounded-lg bg-teal-800 text-white px-3 py-2 text-sm font-bold">Añadir {materialSelection.length} seleccionadas</button><p class="text-xs">Introduce el precio de venta después de añadir. No se importan costos privados.</p></section>{/if}
          {#if residentialProposal?.canImport}<button type="button" disabled={busy} onclick={importResidential} class="rounded-lg bg-teal-800 text-white px-3 py-2">Traer levantamiento residencial guardado · R{residentialProposal.revision}</button>{/if}
          <div class="rounded-lg bg-slate-50 p-3 space-y-2">
            <p class="text-xs font-semibold">Añadir desde catálogo central</p>
            <select aria-label="Origen del precio" value={tariffSource} disabled={tariffBusy} onchange={e=>{tariffSource=e.currentTarget.value;void loadTariffs()}} class="w-full border rounded p-2"><option value="tariffs">Tarifas de instalación y servicios</option><option value="products">Productos Bonaire con precio USD</option></select>
            <div class="flex gap-2"><input class="min-w-0 flex-1 border rounded p-2" aria-label="Buscar tarifa" bind:value={tariffSearch} maxlength="100"/><button type="button" disabled={tariffBusy} onclick={()=>loadTariffs()} class="border rounded px-2">Buscar</button></div>
            <select aria-label="Partida de catálogo" disabled={tariffBusy} bind:value={tariffId} class="w-full border rounded p-2"><option value="">Seleccionar tarifa</option>{#each tariffs as t (t.code)}<option value={t.code}>{t.name} · {amount(t.sale_cents)} / {t.unit}</option>{/each}</select>
            <div class="flex gap-2"><button type="button" disabled={!tariffId||items.length>=60||busy} onclick={addTariff} class="border rounded px-2 py-1">Añadir partida</button>{#if tariffNext}<button type="button" disabled={tariffBusy} onclick={()=>loadTariffs(true)} class="border rounded px-2">Más tarifas</button>{/if}</div>
            {#if tariffError}<p class="text-xs text-amber-800">{tariffError} · Puedes seguir introduciendo partidas manuales.</p>{/if}
            <p class="text-xs text-slate-500">Se copia el precio a este borrador; no cambia cotizaciones anteriores.</p>
          </div>
          {#if !items.length}<p class="rounded-lg border border-dashed p-4 text-sm text-slate-600">Presupuesto vacío. Añade una partida manual, del catálogo o del inventario.</p>{/if}
          {#each items as i (i.key)}
            <div class="grid grid-cols-1 sm:grid-cols-[1fr_85px_115px_auto] gap-2 items-end">
              <label class="block text-xs font-semibold">Descripción
                {#if i.product_id}<small class="block text-teal-800">Producto vinculado · editar el nombre lo desvincula</small>{/if}
                <input type="text" bind:value={i.description} oninput={()=>{i.product_id=undefined}} minlength="3" maxlength="180" required
                  class="block w-full mt-1 border rounded-lg p-2"/>
              </label>
              <label class="block text-xs font-semibold">Cantidad
                <input type="number" min="0.001" max="100000" step="0.001" bind:value={i.quantity} required
                  class="block w-full mt-1 border rounded-lg p-2"/>
              </label>
              <label class="block text-xs font-semibold">Precio unitario USD
                <input type="number" min="0" max="999999999" step="0.01" bind:value={i.price_usd} required
                  class="block w-full mt-1 border rounded-lg p-2"/>
              </label>
              <button type="button" disabled={busy}
                onclick={()=>items=items.filter(x=>x.key!==i.key)}
                aria-label="Quitar partida" class="rounded-lg border border-red-200 text-red-800 p-2">Quitar</button>
            </div>
          {/each}
          <button type="button" disabled={items.length>=60||busy} onclick={()=>items=[...items,line()]}
            class="text-xs font-bold text-teal-800 underline">+ Agregar partida</button>
        </fieldset>
        <div class="grid sm:grid-cols-3 gap-3">
          <label class="block text-xs font-semibold">Impuestos USD (verificar aplicabilidad)
            <input type="number" min="0" step="0.01" bind:value={taxesUsd} required class="mt-1 w-full border rounded-lg p-2"/>
          </label>
          <label class="block text-xs font-semibold">Transporte USD
            <input type="number" min="0" step="0.01" bind:value={freightUsd} required class="mt-1 w-full border rounded-lg p-2"/>
          </label>
          <label class="block text-xs font-semibold">Descuento USD
            <input type="number" min="0" step="0.01" bind:value={discountUsd} required class="mt-1 w-full border rounded-lg p-2"/>
          </label>
        </div>
        <div class="rounded-xl bg-teal-50 border border-teal-200 p-4 flex flex-wrap items-center justify-between gap-2"><div><p class="text-xs uppercase font-bold text-teal-700">Total del presupuesto</p><p class="text-xs text-slate-600">Incluye impuestos, transporte y descuento.</p></div><p class="text-2xl font-extrabold text-teal-950">{Number.isFinite(estimated)?amount(estimated):'Revisar importes'}</p></div>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="block text-xs font-semibold">Vigencia de la propuesta
            <input type="date" bind:value={validUntil} class="block w-full mt-1 border rounded-lg p-2"/>
          </label>
          <label class="block text-xs font-semibold">Plazo y condiciones de entrega
            <textarea bind:value={deliveryTerms} maxlength="600" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
          <label class="block text-xs font-semibold">Garantía y soporte
            <textarea bind:value={warrantyTerms} maxlength="600" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
          <label class="block text-xs font-semibold">Condiciones y modalidad de pago
            <textarea bind:value={paymentTerms} maxlength="600" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
          <label class="block text-xs font-semibold">Comprobación de existencias
            <textarea bind:value={stockNotes} maxlength="600" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
          <label class="block text-xs font-semibold">Base de impuestos y autorizaciones
            <textarea bind:value={taxNotes} maxlength="600" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
          <label class="block text-xs font-semibold">Transporte y logística
            <textarea bind:value={freightNotes} maxlength="600" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
          <label class="block text-xs font-semibold">Nota interna adicional
            <textarea bind:value={internalNotes} maxlength="1000" rows="2" class="block w-full mt-1 border rounded-lg p-2"></textarea>
          </label>
        </div>
        <p class="text-xs text-slate-500">Se permite guardar un borrador incompleto. Para enviarlo a revisión se exige vigencia, entrega, garantía, pago, stock, impuestos, transporte y un total mayor que cero.</p>
        <button type="submit" disabled={busy||!items.length||!Number.isFinite(estimated)||estimated<0}
          class="w-full rounded-xl bg-teal-700 text-white font-bold p-3 disabled:opacity-50">
          {busy?'Guardando…':'Guardar borrador del presupuesto'}
        </button>
      </form>
      </div>
    </dialog>
{/if}
<style>
 .quote-editor{position:fixed;inset:0;margin:auto;width:min(1100px,calc(100% - 24px));max-width:calc(100% - 24px);max-height:calc(100dvh - 24px);overflow:auto;box-sizing:border-box;border:1px solid #cbd5e1;padding:0;}
 .quote-editor::backdrop{background:rgba(15,23,42,.72)}
</style>
