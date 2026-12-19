<script lang="ts">
 import {onDestroy} from 'svelte';
 import {askEditor} from '../lib/proview/dialog.js';
 import {cents,fields,fileCosts,loadYear,restoreCosts,totals,workbook,type AnnualRow,type Costs} from '../lib/studio-annual.js';
 let {request,generation,locked=$bindable(false)}:{request:Parameters<typeof loadYear>[0];generation:string;locked?:boolean}=$props();
 const current=new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/Havana'}).format(new Date());
 const format=new Intl.NumberFormat('es-CU',{minimumFractionDigits:2,maximumFractionDigits:2});
 const money=(n:number|null)=>n==null?'—':format.format(n/100);
 let year=$state(current),data=$state.raw<AnnualRow[]|null>(null),costs=$state.raw<Costs>(Object.create(null));
 let busy=$state(false),error=$state(''),progress=$state(''),dirty=$state(false),query=$state(''),filter=$state('all'),offset=$state(0);
 let active=$state.raw<AnnualRow|null>(null),form=$state<string[]>([]),formError=$state(''),dialog:HTMLDialogElement;
 let controller:AbortController|undefined;
 let totalsYear=$derived(totals(data||[],costs));
 let visible=$derived((data||[]).filter(r=>(r.client+' '+r.project).toLowerCase().includes(query.trim().toLowerCase())&&(filter==='all'||(filter==='cash'?r.received>0:filter==='missing'?(r.received||r.approved!==null)&&!Object.hasOwn(costs,r.id):!r.request))));
 $effect(()=>{locked=dirty||busy||!!active;return()=>{locked=false}});
 onDestroy(()=>controller?.abort());
 async function run(){
  if(busy||dirty||!generation)return;
  busy=true;error='';progress='Consultando expedientes…';data=null;offset=0;query='';filter='all';costs=Object.create(null);
  controller=new AbortController();
  try{data=await loadYear(request,year,generation,controller.signal,v=>progress=v)}
  catch(e){controller.abort();error=(e as Error).name==='AbortError'?'Consulta cancelada.':(e as Error).message}
  finally{busy=false;progress=''}
 }
 function edit(r:AnnualRow){
  formError='';active=r;form=fields.map((_,i)=>Object.hasOwn(costs,r.id)?(costs[r.id][i]/100).toFixed(2):'');dialog.showModal();
 }
 function apply(e:SubmitEvent){
  e.preventDefault();if(!active||!data)return;
  try{const updated=Object.assign(Object.create(null),costs,{[active.id]:form.map(cents)});totals(data,updated);costs=updated;dirty=true;active=null;dialog.close();offset=0}
  catch(e){formError=(e as Error).message}
 }
 async function undo(){
  if(!await askEditor('¿Descartar los cambios de costos de esta consulta?',{titleText:'Cierre anual',accept:'Descartar'}))return;
  costs=stored;dirty=false;offset=0;
 }
 let stored:Costs=Object.create(null);
 function save(name:string,blob:Blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Bonaire-'+year+'-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 function download(json=false){
  if(!data)return;error='';
  try{
   if(json){save('costos-privados.json',new Blob([fileCosts(data,costs,year,generation)],{type:'application/json'}));stored=costs;dirty=false}
   else save('resultado-USD.xlsx',new Blob([new Uint8Array(workbook(data,costs,year)).buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  }catch(e){error=(e as Error).message}
 }
 async function readFile(input:HTMLInputElement){
  const f=input.files?.[0];input.value='';if(!f||!data||dirty)return;
  try{
   busy=true;error='';progress='Revisando copia privada…';
   if(f.size>5000000)throw Error('La copia de costos supera 5 MB.');
   costs=restoreCosts(JSON.parse(await f.text()),data,year,generation);stored=costs;offset=0;
  }catch(e){error=(e as Error).message}finally{busy=false;progress=''}
 }
</script>
<section class="annual" aria-label="Resultados anuales en USD">
 <div class="toolbar">
  <label>Año<select disabled={busy||dirty} bind:value={year} onchange={()=>{data=null;stored=Object.create(null);costs=stored;error=''}}>
   {#each Array.from({length:+current-1999},(_,i)=>String(+current-i)) as y}<option>{y}</option>{/each}
  </select></label>
  <button class="primary" disabled={busy||dirty||!generation} onclick={()=>{stored=Object.create(null);void run()}}>{data?'Volver a consultar':'Consultar año'}</button>
  {#if busy}<span role="status">{progress}</span><button onclick={()=>controller?.abort()}>Cancelar consulta</button>{/if}
  {#if data}
   <button disabled={busy} onclick={()=>download()}>Exportar Excel</button>
   <button disabled={busy} onclick={()=>download(true)}>Guardar costos en archivo</button>
   <label class="file">Abrir costos<input type="file" disabled={dirty||busy} accept=".json" onchange={e=>readFile(e.currentTarget)}/></label>
  {/if}
 </div>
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
  <h2>Costos informados · USD</h2>
  <div class="breakdown">{#each fields as f,i}<div><span>{f}</span><strong>{money(t.expenses[i])}</strong></div>{/each}<div><span>Total</span><strong>{money(t.expenses.reduce((a,b)=>a+b,0))}</strong></div></div>
  {#if t.missing+t.incomplete}<p class="warn">{t.missing+t.incomplete} proyectos aprobados o cobrados necesitan una revisión de costos. El resultado queda pendiente.</p>{/if}
  <p>{data.length} proyectos consultados · {t.count} con cobros o costos · {t.unlinked} sin vínculo comercial. Los proyectos sin vínculo no aportan cobros a este informe.</p>
  <div class="toolbar"><input type="search" aria-label="Buscar trabajo" placeholder="Expediente o proyecto" bind:value={query} oninput={()=>offset=0}/>
   <select aria-label="Mostrar proyectos" bind:value={filter} onchange={()=>offset=0}><option value="all">Todos</option><option value="cash">Con cobros</option><option value="missing">Revisar costos</option><option value="unlinked">Sin vínculo</option></select>
   <span>El filtro solo afecta la tabla.</span>
  </div>
  <div class="scroll"><table><thead><tr><th>Expediente / proyecto</th><th>Presupuesto</th><th>Aprobado</th><th>Cobrado</th><th>Costos</th><th>Resultado</th><th>Acción</th></tr></thead>
   <tbody>{#each visible.slice(offset,offset+25) as r (r.id)}
    {@const cost=Object.hasOwn(costs,r.id)?costs[r.id].reduce((a,b)=>a+b,0):null}
    <tr><td>{r.client}<strong>{r.project}</strong><small>{r.request?r.status:'Sin vínculo comercial'}</small></td>
     <td>{money(r.budget)}</td><td>{money(r.approved)}</td><td>{r.request?money(r.received):'—'}{#if r.pending}<small>Por verificar · {money(r.pending)}</small>{/if}</td>
     <td>{money(cost)}</td><td>{cost===null?'—':money(r.received-cost)}</td>
     <td><button disabled={busy} onclick={()=>edit(r)}>{cost===null?'Anotar costos':'Revisar costos'}</button></td></tr>
   {:else}<tr><td colspan="7">Sin proyectos para esta selección</td></tr>{/each}</tbody>
  </table></div>
  {#if visible.length>25}<div class="toolbar"><button disabled={!offset} onclick={()=>offset-=25}>Anterior</button>{offset+1}–{Math.min(offset+25,visible.length)} de {visible.length}<button disabled={offset+25>=visible.length} onclick={()=>offset+=25}>Siguiente</button></div>{/if}
 {/if}
 <details open={!data}><summary>Qué incluye el cierre</summary>
  <p>Se revisan los proyectos del directorio de Studio, incluidos los archivados disponibles. Se toma la última versión de presupuesto creada en el año que no esté rechazada y la última aprobada internamente en el año por solicitud. Solo se suman cobros verificados manualmente, según la fecha informada del pago.</p>
  <p>Registra lo que pagaste en USD durante el año por cada trabajo, incluso si cobraste en otro año. Los importes de presupuesto son estimaciones. El resultado de caja depende de los costos registrados y no determina la utilidad contable.</p>
  <p>Los costos de este cierre se conservan en tu archivo privado. Vuelve a abrirlo después de consultar el año. No se modifica el presupuesto del cliente.</p>
 </details>
</section>
<dialog bind:this={dialog} class="annual" aria-label="Costos reales en USD" oncancel={()=>active=null}>
 {#if active}<form onsubmit={apply}><h2>{active.project} · {year}</h2><p>Pagos efectivos en USD. Introduce 0 cuando no hubo gastos. Registra cada pago una sola vez.</p>
 {#each fields as f,i}<label>{f}<input required type="text" inputmode="decimal" bind:value={form[i]}/></label>{/each}
 {#if formError}<p role="alert" class="warn">{formError}</p>{/if}
 <div class="toolbar"><button type="button" onclick={()=>{dialog.close();active=null}}>Cancelar</button><button class="primary">Aplicar al cierre</button></div></form>{/if}
</dialog>
<style>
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
