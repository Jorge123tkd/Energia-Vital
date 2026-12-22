<script lang="ts">
 import EconomyFiles from './EconomyFiles.svelte';
 import {onMount,onDestroy} from 'svelte';
 import {estimate,pages,priceIndex} from '../lib/studio-economy.js';
 import {askEditor} from '../lib/proview/dialog.js';
 import {installation,classification,classified,readSnapshot,cents,fields,fileCosts,loadYear,restoreCosts,totals,workbook,type AnnualRow,type Costs} from '../lib/studio-annual.js';
 let {owner,request,generation,locked=$bindable(false)}:{owner:string;request:Parameters<typeof loadYear>[0];generation:string;locked?:boolean}=$props();
 const current=new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/Havana'}).format(new Date());
 const format=new Intl.NumberFormat('es-CU',{minimumFractionDigits:2,maximumFractionDigits:2});
 const money=(n:number|null)=>n==null?'—':format.format(n/100);
 let year=$state(current),data=$state.raw<AnnualRow[]|null>(null),costs=$state.raw<Costs>(Object.create(null));
 let busy=$state(false),error=$state(''),progress=$state(''),dirty=$state(false),query=$state(''),filter=$state('all'),offset=$state(0);
 let active=$state.raw<AnnualRow|null>(null),form=$state<string[]>([]),formError=$state(''),dialog:HTMLDialogElement;
 let controller:AbortController|undefined;
 let recorded=$state.raw(new Map<string,any>()),priceBook=$state.raw(new Map<string,any>()),loadedPrivate=$state(false),reference=$state(''),posting=$state(false);
 const annualUrl=()=>'/api/admin/economy/annual?'+new URLSearchParams({year,generation});
 const estimateTotals=$derived.by(()=>{
  const values=fields.map(()=>null as null|number);let unresolved=0;
  for(const row of data||[]){
   const summary=estimate(row.lines,priceBook);unresolved+=summary.missing;
   summary.amounts.forEach((value,i)=>{if(value!==null){const next=(values[i]??0)+value;if(Number.isSafeInteger(next))values[i]=next;else throw Error('Revisa las cantidades del presupuesto.')}})
  }
  return {values,unresolved}
 });
 let totalsYear=$derived(totals(data||[],costs));
 let visible=$derived((data||[]).filter(r=>(r.client+' '+r.project).toLowerCase().includes(query.trim().toLowerCase())&&(filter==='all'||(filter==='cash'?r.received>0:filter==='missing'?(r.received||r.approved!==null)&&!Object.hasOwn(costs,r.id):!r.request))));
 $effect(()=>{locked=dirty||busy||!!active;return()=>{locked=false}});
 let date=$state(''),savedHere=$state(false),live=true;
 let storedRows:AnnualRow[]|null=null;
 const prefix=()=> 'ev-annual-v2:'+encodeURIComponent(owner)+':'+generation+':';
 function forget(){
  for(const k of Object.keys(sessionStorage))if(k.startsWith(prefix()))sessionStorage.removeItem(k);
 }
 function remember(){
  if(!data||!live)return;
  try{
   sessionStorage.setItem(prefix()+year,JSON.stringify({schema:2,owner,generation,year,rows:data,date,privateFile:{kind:'studio-costs-v1',year,generation,entries:JSON.parse(fileCosts(data,costs,year,generation)).entries}}));
   sessionStorage.setItem(prefix()+'last',year);
   savedHere=true;stored=costs;storedRows=data;dirty=false;
  }catch{savedHere=false;error='No hay espacio para guardar esta consulta en la pestaña. Descarga la copia privada antes de salir.'}
 }
 function recall(y:string){
  if(!/^20[0-9]{2}$/.test(y)||Number(y)>Number(current))return;
  recorded=new Map();priceBook=new Map();loadedPrivate=false;
  year=y;data=null;storedRows=null;stored=Object.create(null);costs=stored;offset=0;query='';filter='all';error='';date='';savedHere=false;
  try{
   const saved=sessionStorage.getItem(prefix()+y);if(!saved)return;
   const restored=readSnapshot(JSON.parse(saved),owner,generation,y);
   data=storedRows=restored.rows;costs=stored=restored.costs;date=restored.date;savedHere=true;
   sessionStorage.setItem(prefix()+'last',year);
  }catch{error='No se pudo recuperar la consulta local. Vuelve a consultar el año.'}
 }
 onMount(()=>{try{recall(sessionStorage.getItem(prefix()+'last')||current)}catch{savedHere=false}});
 onDestroy(()=>{live=false;controller?.abort()});
 async function run(){
  if(busy||dirty||!generation)return;
  busy=true;error='';progress='Consultando expedientes…';
  controller=new AbortController();
  try{
   const fresh=await loadYear(request,year,generation,controller.signal,v=>progress=v);
   if(!live)return;
   const next=classified(fresh,classification(data||[]));
   const checked=restoreCosts(JSON.parse(fileCosts(data||[],costs,year,generation)),next,year,generation);
   progress='Consultando fichas de costo y gastos registrados…';
   const signal=controller.signal;
   const [tariffs,products,cards,reports]=await Promise.all([
    pages(request,'/api/quotes/tariffs/manage','tariffs',signal),request('/api/admin/products','GET',undefined,signal),
    pages(request,'/api/admin/economy/product','items',signal),pages(request,annualUrl(),'items',signal)
   ]);
   if(!live)return;
   const currentRows=new Map(next.map(r=>[r.id,r]));
   for(const report of reports){
    const row=currentRows.get(report.entity);
    if(!row||row.dossier!==report.payload.dossier||row.request!==report.payload.request)throw Error('Un gasto corresponde a un vínculo que cambió. Revisa el expediente antes de cerrar el año.');
    checked[report.entity]=report.payload.values
   }
   totals(next,checked);
   const ids=[...new Set(next.flatMap(row=>(row.lines||[]).flatMap(l=>l.quoteId?[l.quoteId]:[])))];
   const historical:any[]=[];
   for(let i=0;i<ids.length;i+=60){
    const res=await request('/api/admin/economy/approved-costs','POST',{ids:ids.slice(i,i+60)},signal);
    if(!live)return;
    historical.push(...res.items);
   }
   priceBook=priceIndex(tariffs,products.products,cards,historical);recorded=new Map(reports.map(r=>[r.entity,r]));loadedPrivate=true;
   data=next;costs=checked;offset=0;query='';filter='all';date=new Date().toISOString();remember();
  }catch(e){
   controller.abort();
   if([401,403].includes((e as {status?:number}).status||0)){data=null;storedRows=null;costs=stored=Object.create(null);forget()}
   error=((e as Error).name==='AbortError'?'Consulta cancelada.':(e as Error).message)+(data?' Se conserva la consulta anterior.':'');
  }finally{busy=false;progress=''}
 }
 function markLabor(r:AnnualRow,index:number,checked:boolean){
  if(!data||!r.lines||busy)return;
  data=data.map(item=>item===r?{...r,lines:r.lines!.map((line,i)=>i===index?{...line,selected:checked}:line)}:item);
  dirty=true;remember();
 }
 function edit(r:AnnualRow){
  reference=recorded.get(r.id)?.payload.note||'';
  formError='';active=r;form=fields.map((_,i)=>Object.hasOwn(costs,r.id)?(costs[r.id][i]/100).toFixed(2):'');dialog.showModal();
 }
 async function record(){
  if(!data||posting||!active?.request||!loadedPrivate||!reference.trim())return;
  posting=true;formError='';
  try{
   const row=active,values=form.map(cents);
   const updated=Object.assign(Object.create(null),costs,{[row.id]:values});
   totals(data,updated);
   const result=await request(annualUrl(),'POST',{entity:row.id,expected:recorded.get(row.id)?.revision||0,payload:{request:row.request,dossier:row.dossier,values,note:reference.trim()}});
   if(!live)return;
   recorded=new Map(recorded).set(row.id,result);costs=updated;active=null;dialog.close();remember()
  }catch(e){formError=(e as Error).message}finally{posting=false}
 }
 function apply(e:SubmitEvent){
  e.preventDefault();if(!active||!data||posting)return;
  try{const updated=Object.assign(Object.create(null),costs,{[active.id]:form.map(cents)});totals(data,updated);costs=updated;dirty=true;active=null;dialog.close();offset=0;remember()}
  catch(e){formError=(e as Error).message}
 }
 async function undo(){
  if(!await askEditor('¿Descartar los cambios de costos de esta consulta?',{titleText:'Cierre anual',accept:'Descartar'}))return;
  costs=stored;data=storedRows;dirty=false;offset=0;
 }
 let stored:Costs=Object.create(null);
 function save(name:string,blob:Blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Bonaire-'+year+'-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 function download(json=false){
  if(!data)return;error='';
  try{
   if(json){save('costos-privados.json',new Blob([fileCosts(data,costs,year,generation)],{type:'application/json'}));stored=costs;storedRows=data;dirty=false}
   else save('resultado-USD.xlsx',new Blob([new Uint8Array(workbook(data,costs,year)).buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  }catch(e){error=(e as Error).message}
 }
 async function readFile(input:HTMLInputElement){
  const f=input.files?.[0];input.value='';if(!f||!data||dirty)return;
  try{
   busy=true;error='';progress='Revisando copia privada…';
   if(f.size>5000000)throw Error('La copia de costos supera 5 MB.');
   const json=JSON.parse(await f.text());
   const restored=restoreCosts(json,data,year,generation);
   data=classified(data,json.assembly);costs=restored;stored=costs;storedRows=data;offset=0;remember();
  }catch(e){error=(e as Error).message}finally{busy=false;progress=''}
 }
</script>
<section class="annual" aria-label="Resultados anuales en USD">
 <div class="toolbar">
  <label>Año<select disabled={busy||dirty} value={year} onchange={e=>recall(e.currentTarget.value)}>
   {#each Array.from({length:+current-1999},(_,i)=>String(+current-i)) as y}<option>{y}</option>{/each}
  </select></label>
  <button class="primary" disabled={busy||dirty||!generation} onclick={()=>void run()}>{data?'Volver a consultar':'Consultar año'}</button>
  {#if busy}<span role="status">{progress}</span><button onclick={()=>controller?.abort()}>Cancelar consulta</button>{/if}
  {#if data}
   <button disabled={busy} onclick={()=>download()}>Exportar Excel</button>
   <button disabled={busy} onclick={()=>download(true)}>Guardar costos en archivo</button>
   <label class="file">Abrir costos<input type="file" disabled={dirty||busy} accept=".json" onchange={e=>readFile(e.currentTarget)}/></label>
  {/if}
 </div>
 {#if data&&date}<p class="stamp" role="status">Consultado el {new Date(date).toLocaleString('es-CU',{timeZone:'America/Havana'})} · La Habana. {savedHere?'Guardado en esta pestaña hasta cerrar sesión.':''} Usa «Volver a consultar» para actualizar los cobros.</p>{/if}
 {#if error}<p class="warn" role="alert">{error}</p>{/if}
 {#if dirty}<div class="warn" role="status">Guarda la copia privada de costos para salir. <button onclick={undo}>Descartar cambios</button></div>{/if}
 {#if data}
  {@const t=totalsYear}
  <div class="summary">
   <article><span>Presupuestado</span><b>{money(t.budget)}</b></article>
   <article><span>Aprobado internamente</span><b>{money(t.approved)}</b></article>
   <article><span>Cobrado y verificado</span><b>{money(t.received)}</b><small>Por verificar · {money(t.pending)}</small></article>
   <article class="result"><span>Resultado de caja · USD</span><b>{t.balance===null?'Pendiente':money(t.balance)}</b><small>Cobros menos costos registrados</small></article>
  </div>
  <details class="labor"><summary>Montaje y mano de obra aprobados · {money(t.classified?t.assembly:null)} USD</summary>
   <p>Marca las partidas de servicio que corresponden a montaje. Se preseleccionan las que empiezan por «Montaje» o «Mano de obra». Comprueba las partidas mixtas. Se suman antes de descuentos e impuestos. El cobro se registra por proyecto y puede ser parcial.</p>
   {#if !t.classified}<p>Sin partidas desglosadas en los presupuestos aprobados del año.</p>{/if}
   {#each visible.slice(offset,offset+25) as r (r.id)}
    {#if r.lines?.length}<h3>{r.client} · {r.project} · R{r.version} · {money(installation(r))} USD</h3>
     {#each r.lines as line,i}<label><input type="checkbox" checked={line.selected} disabled={busy} onchange={e=>markLabor(r,i,e.currentTarget.checked)}/>{line.label} · {money(line.amount)} USD</label>{/each}
    {/if}
   {/each}
   <small>Se muestran los proyectos de la página y filtro actuales. El total incluye el año completo.</small>
  </details>
  {#if loadedPrivate}
  <h2>Costos previstos · USD</h2>
  <p>Los productos vinculados usan la ficha guardada al aprobar. Para las demás partidas se estima el costo actual si coinciden descripción, unidad y venta. Los importes que se cobran por flete e impuestos no demuestran cuánto pagó la empresa.</p>
  <div class="breakdown">{#each fields as f,i}<div><span>{i===1?'Mano de obra':f}</span><strong>{money(estimateTotals.values[i])}</strong></div>{/each}</div>
  {#if estimateTotals.unresolved}<p class="warn">{estimateTotals.unresolved} partidas requieren ficha o revisión. Las cifras previstas son parciales.</p>{/if}
  {:else}<p class="warn">Consulta de esta pestaña. Vuelve a consultar para obtener las fichas y los gastos actualizados de Studio.</p>{/if}
  <h2>Gastos registrados · USD</h2>
  <p>Pagos efectivos anotados por proyecto. Las estimaciones se muestran aparte. La copia local solo se conserva en esta pestaña o en el archivo exportado.</p>
  <div class="breakdown">{#each fields as f,i}<div><span>{f}</span><strong>{money(Object.keys(costs).length?t.expenses[i]:null)}</strong></div>{/each}<div><span>Total</span><strong>{money(Object.keys(costs).length?t.expenses.reduce((a,b)=>a+b,0):null)}</strong></div></div>
  {#if t.missing+t.incomplete}<p class="warn">{t.missing+t.incomplete} proyectos aprobados o cobrados necesitan una revisión de costos. El resultado queda pendiente.</p>{/if}
  <p>{data.length} proyectos consultados · {t.count} con cobros o costos · {t.unlinked} sin vínculo comercial. Los proyectos sin vínculo no aportan cobros a este informe.</p>
  <div class="toolbar"><input type="search" aria-label="Buscar trabajo" placeholder="Expediente o proyecto" bind:value={query} oninput={()=>offset=0}/>
   <select aria-label="Mostrar proyectos" bind:value={filter} onchange={()=>offset=0}><option value="all">Todos</option><option value="cash">Con cobros</option><option value="missing">Revisar costos</option><option value="unlinked">Sin vínculo</option></select>
   {#if visible.length}<EconomyFiles label="resultados filtrados" name={'Resultados-'+year} build={t=>t.closing(visible,costs,year)}/>{/if}
   <span>El filtro se aplica a la tabla y a las descargas de ⋯. Los totales superiores corresponden al año completo.</span>
  </div>
  <div class="scroll"><table><thead><tr><th>Expediente / proyecto</th><th>Presupuesto</th><th>Aprobado</th><th>Cobrado</th><th>Costos</th><th>Resultado</th><th>Acción</th></tr></thead>
   <tbody>{#each visible.slice(offset,offset+25) as r (r.id)}
    {@const cost=Object.hasOwn(costs,r.id)?costs[r.id].reduce((a,b)=>a+b,0):null}
    <tr><td>{r.client}<strong>{r.project}</strong><small>{r.request?r.status:'Sin vínculo comercial'}</small></td>
     <td>{money(r.budget)}</td><td>{money(r.approved)}</td><td>{r.request?money(r.received):'—'}{#if r.pending}<small>Por verificar · {money(r.pending)}</small>{/if}</td>
     <td>{money(cost)}{#if cost!==null}<small>{recorded.has(r.id)&&JSON.stringify(recorded.get(r.id).payload.values)===JSON.stringify(costs[r.id])?'Studio · R'+recorded.get(r.id).revision:'Copia local'}</small>{/if}</td><td>{cost===null?'—':money(r.received-cost)}</td>
     <td><EconomyFiles label={r.project} name={'Proyecto-'+year+'-'+r.id} build={t=>t.closing([r],costs,year)}/> <button disabled={busy} onclick={()=>edit(r)}>{cost===null?'Anotar costos':'Revisar costos'}</button></td></tr>
   {:else}<tr><td colspan="7">Sin proyectos para esta selección</td></tr>{/each}</tbody>
  </table></div>
  {#if visible.length>25}<div class="toolbar"><button disabled={!offset} onclick={()=>offset-=25}>Anterior</button>{offset+1}–{Math.min(offset+25,visible.length)} de {visible.length}<button disabled={offset+25>=visible.length} onclick={()=>offset+=25}>Siguiente</button></div>{/if}
 {/if}
 <details open={!data}><summary>Qué incluye el cierre</summary>
  <p>Se revisan los proyectos del directorio de Studio, incluidos los archivados disponibles. Se toma la última versión de presupuesto creada en el año que no esté rechazada y la última aprobada internamente en el año por solicitud. Solo se suman cobros verificados manualmente, según la fecha informada del pago.</p>
  <p>Registra lo que pagaste en USD durante el año por cada trabajo, incluso si cobraste en otro año. Los importes de presupuesto son estimaciones. El resultado de caja depende de los costos registrados y no determina la utilidad contable.</p>
  <p>Guarda la copia privada para conservar costos y partidas de montaje al cerrar sesión. Si cambia la versión del presupuesto, vuelve a revisar la selección. No se modifica el presupuesto del cliente.</p>
 </details>
</section>
<dialog bind:this={dialog} class="annual" aria-label="Costos reales en USD" oncancel={e=>{if(posting)e.preventDefault();else active=null}}>
 {#if active}{@const projection=estimate(active.lines,priceBook)}<form onsubmit={apply}><h2>{active.project} · {year}</h2><p>Pagos efectivos en USD. Introduce 0 cuando no hubo gastos. Registra cada pago una sola vez.</p>

 {#if loadedPrivate&&projection.items.length}
 <details><summary>Partidas del presupuesto y costo previsto</summary>
  {#each projection.items as line}<p>{line.label} · {line.amount===null?'Revisar ficha':money(line.amount)+' USD · '+line.source+' R'+line.revision}</p>{/each}
 </details>
 {/if}
 <fieldset disabled={posting}>
 {#each fields as f,i}<label>{f}{#if loadedPrivate&&projection.amounts[i]!==null} <small>Previsto · {money(projection.amounts[i])} USD</small>{/if}<input required type="text" inputmode="decimal" bind:value={form[i]}/></label>{/each}
 {#if loadedPrivate&&active.request}
  <label>Referencia del comprobante o del cierre<textarea maxlength="500" bind:value={reference}></textarea></label>
  <button class="primary" type="button" disabled={!reference.trim()||posting} onclick={record}>Registrar pagos en Studio</button>
  <p>Guarda los totales del año para este proyecto como una revisión. Para una simulación usa Aplicar al cierre, que modifica solo la copia local.</p>
 {/if}
 {#if formError}<p role="alert"  class="warn">{formError}</p>{/if}
 <div class="toolbar"><button type="button" onclick={()=>form=form.map(v=>v.trim()||'0')}>Completar vacíos con cero</button><button type="button" onclick={()=>{dialog.close();active=null}}>Cancelar</button><button class="primary">Aplicar al cierre</button></div></fieldset></form>{/if}
</dialog>
<style>
 .stamp{color:#385a5c;font-size:13px}
 .labor{padding:14px 16px;border:1px solid #c9dfda;background:#f6fbfa;border-radius:12px}
 .labor label{display:flex;align-items:center;padding:8px 0;gap:10px;font-weight:500}
 .labor input{width:18px;height:18px;accent-color:#086b59}
 .labor h3{font-weight:700;padding-top:8px}

 .annual{background:white;color:#163d41;min-width:0;max-width:100%;padding:clamp(14px,2vw,26px);border-radius:18px;border:1px solid #cfdfdf;font-size:14px}
 .annual>*+*,form>*+*{margin-top:16px}h2,summary{font-size:16px;font-weight:750}summary{cursor:pointer}
 .annual p{line-height:1.55;margin-block:10px}.toolbar,.breakdown{display:flex;gap:10px;flex-wrap:wrap;align-items:end}
 .annual button,.annual input,.annual select,.file{padding:10px 12px;max-width:100%;background:white;color:#164c4a;border:1px solid #b7cecd;border-radius:10px;font:inherit}
 label{font-weight:600;display:grid;gap:4px}.file{cursor:pointer;position:relative}.file input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}.file:focus-within{outline:2px solid #166}
 .annual button{font-weight:650}.annual button:hover{background:#ebf6f3}.annual .primary,.annual .result{background:#075956;color:white}.annual .primary:hover{background:#094642}.annual button:disabled{opacity:.6}
 .summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
 article{padding:15px 16px;background:#eef6f4;border-radius:12px;overflow-wrap:anywhere}b,small,strong{display:block;font-variant-numeric:tabular-nums}
 b{font-size:clamp(20px,2vw,29px);line-height:1.45;letter-spacing:-.03em}.breakdown div{padding:7px 10px;flex:1 1 120px;border-left:3px solid #c7dfda}.breakdown strong{font-size:17px}
 .warn{background:#fff4d9;color:#754519;padding:12px;border-radius:10px}.scroll{overflow-x:auto}table{width:100%;font-variant-numeric:tabular-nums}
 th,td{padding:10px;text-align:right;border-bottom:1px solid #dae6e4}th{font-size:12px;background:#f3f7f6}th:first-child,td:first-child{text-align:left;max-width:255px;overflow-wrap:anywhere}
 dialog.annual{margin:auto;width:min(460px,94vw);max-height:92dvh;overflow:auto}dialog::backdrop{background:#0a2a3599}
</style>
