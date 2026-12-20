<script lang="ts">
 import PaymentConnections from './PaymentConnections.svelte';
 import {onMount} from 'svelte';
 import {checkout,confirmShop,money,modal,orderState,type Order,type Settings} from '../lib/shop';
 let {token}:{token:string}=$props();
 let settings=$state<Settings|null>(null),orders=$state.raw<Order[]>([]),busy=$state(false),loading=$state(true);
 type Summary={groups:{method:string;currency:string;status:string;count:number;total:number}[];checks:{order_id:string;state:string;checked_at:string;method:string;currency:string;amount:number}[]};
 let summary=$state<Summary|null>(null),summaryError=$state(''),section=$state<'orders'|'config'|'diagnostics'>('orders');
 let page=$state(1),more=$state(false),past=$state(false),error=$state(''),notice=$state('');
 let selected=$state<Order|null>(null),reference=$state(''),checked=$state(false),reviewError=$state('');
 async function fetchOrders(p=1,history=past){
  const data=await checkout('admin/orders?page='+p+'&history='+(history?1:0),undefined,token);
  orders=data.orders;more=data.more;page=p;past=history;
 }
 async function refreshSummary(){
  summaryError='';
  try{summary=await checkout('admin/orders/summary',undefined,token)}catch{summary=null;summaryError='Diagnóstico detallado pendiente de actualización del servicio.'}
 }
 async function load(p=1,history=past){
  if(loading&&settings)return;
  loading=true;error='';
  try{
   if(!settings)settings=await checkout('admin/checkout',undefined,token);
   await Promise.all([fetchOrders(p,history),refreshSummary()]);
  }catch(e){error=settings?(e as Error).message:'La gestión de pedidos requiere actualizar la API y la base de datos de Bonaire. Los métodos de cobro permanecen desactivados.'}
  finally{loading=false}
 }
 onMount(()=>{void load()});
 async function save(){
  if(!settings||busy||!await confirmShop('Los cambios se aplicarán a los pedidos nuevos. Los anteriores conservan sus instrucciones originales.','Guardar configuración'))return;
  busy=true;error='';
  try{
   const {manual,online,currency,instructions,version}=settings;
   const res=await checkout('admin/checkout',{manual,online,currency,instructions,version},token,'PUT');
   settings.version=res.version;notice='Métodos de pago guardados.';
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 async function decide(status:'paid'|'cancelled'|'status'){
  const o=selected;if(!o||busy)return;
  if(status!=='status'&&(!checked||!await confirmShop(status==='paid'?'¿Confirmas que el abono de '+money(o.amount,o.currency)+' figura en el banco?':'¿Cancelar y devolver al inventario las unidades reservadas? Confirma que no se haya recibido dinero.','Confirmar')))return;
  busy=true;reviewError='';
  try{
   const response=await checkout('admin/orders/'+o.id+(status==='status'?'/bank':'/decision'),
    status==='status'?{action:'status'}:{status,observed:o.status,checked,reference,amount:o.amount,currency:o.currency},token);
   const verified:Order=response.order;if(verified?.id!==o.id||!Object.hasOwn(orderState,verified.status))throw Error('Pedido no confirmado');
   selected=null;notice=orderState[verified.status];
   try{await Promise.all([fetchOrders(1,false),refreshSummary()])}catch{error='Actualiza la lista de pedidos.'}
  }catch(e){reviewError=(e as Error).message}finally{busy=false}
 }
</script>
<section class="shop-page shop-admin" aria-label="Cobros de Bonaire">
 <div class="shop-heading"><div><p class="shop-kicker">Tienda · Administración</p><h2>Pedidos y pagos</h2></div>
  <button class="shop-btn" disabled={busy||loading} onclick={()=>load(page)}>Actualizar pedidos</button></div>
 {#if error}<p role="alert" class="shop-warning">{error}</p>{/if}
 {#if loading}<progress aria-label="Consultando pedidos"></progress>{/if}
 <nav class="shop-tabs" aria-label="Gestión de pedidos y pagos">
  {#each [['orders','Pedidos e historial'],['config','Configuración y API'],['diagnostics','Diagnóstico']] as item}
   <button class="shop-btn" aria-pressed={section===item[0]} onclick={()=>section=item[0] as typeof section}>{item[1]}</button>
  {/each}
 </nav>
 {#if section==='orders'}
 <div class="shop-counts">{#each summary?.groups||[] as group}
  <article class="shop-card"><small>{group.method==='bank'?'Banco':'Transferencia'} · {orderState[group.status as keyof typeof orderState]||group.status}</small>
   <strong>{group.count} pedidos</strong><span>{money(group.total,group.currency)}</span></article>
 {/each}</div>
 <div class="shop-layout payment-layout">
  <section class="shop-card">
   <div class="shop-heading"><h3>{past?'Historial de pedidos':'Por verificar'}</h3>
    <button class="shop-link" disabled={!settings||loading||busy} onclick={()=>load(1,!past)}>{past?'Ver pendientes':'Ver historial'}</button></div>
   {#if !orders.length&&!loading}<p>{settings?'No hay pedidos en esta lista.':'Los pedidos aparecerán aquí cuando se conecte el servicio.'}</p>{/if}
   {#each orders as o (o.id)}
    <article class="order-row"><div class="shop-heading"><b>{o.name}</b><b>{money(o.amount,o.currency)}</b></div>
     <small>{o.method==='bank'?'Banco en línea':'Transferencia'} · {orderState[o.status]} · {new Date(o.created_at).toLocaleDateString('es-CU')}</small>
     <button class="shop-btn" disabled={busy} onclick={()=>{selected=o;reference='';checked=false;reviewError=''}}>{past?'Ver detalle':'Revisar pedido'}</button>
    </article>
   {/each}
   {#if page>1||more}<div class="shop-heading"><button class="shop-btn" disabled={loading||page===1} onclick={()=>load(page-1)}>Anterior</button><span>{page}</span><button class="shop-btn" disabled={loading||!more} onclick={()=>load(page+1)}>Siguiente</button></div>{/if}
  </section>
 </div>
 {:else if section==='config'}
 <div class="shop-layout payment-layout">
  <section class="shop-card">
   <h3>Formas de pago</h3>
   {#if settings}
    <form onsubmit={e=>{e.preventDefault();void save()}}>
     <fieldset disabled={busy||loading}>
      <label class="shop-check"><input type="checkbox" bind:checked={settings.manual}/>Transferencia bancaria</label>
      {#if settings.manual}
       <label>Moneda<select bind:value={settings.currency}><option>CUP</option><option>USD</option><option>MLC</option></select></label>
       <label>Instrucciones para el comprador<textarea rows="4" required minlength="10" maxlength="500" bind:value={settings.instructions} placeholder="Beneficiario, banco y referencia que debe indicar el cliente"></textarea></label>
       <small>Se muestran al titular del pedido. No escribas contraseñas, PIN ni claves privadas.</small>
      {/if}
      <label class="shop-check"><input type="checkbox" disabled={!settings.connected} bind:checked={settings.online}/>Banco en línea · CUP</label>
      <small>{settings.connected?'La confirmación se consulta en el servicio bancario.':'Pendiente de conexión al servicio bancario del comercio.'}</small>
     </fieldset>
     <button class="shop-btn solid" disabled={busy||loading}>Guardar métodos de pago</button>
     <button class="shop-link" type="button" disabled={busy||loading} onclick={()=>{settings=null;void load()}}>Recargar configuración</button>
    </form>
   {:else}
    <label class="shop-check"><input type="checkbox" disabled/>Transferencia bancaria</label>
    <label class="shop-check"><input type="checkbox" disabled/>Banco en línea · CUP</label>
   {/if}
   </section><section class="shop-card"><PaymentConnections {token}/>
  </section>
 </div>
 {:else}
  <section class="shop-card">
   <div class="shop-heading"><h3>Últimas comprobaciones automáticas</h3><button class="shop-btn" disabled={loading} onclick={()=>void refreshSummary()}>Consultar</button></div>
   {#if summaryError}<p role="status" class="shop-warning">{summaryError}</p>{/if}
   {#if summary&&!summary.checks.length}<p>No hay comprobaciones automáticas registradas.</p>{/if}
   {#each summary?.checks||[] as check (check.order_id)}
    <article class="order-row"><div class="shop-heading"><b>{check.state==='error'?'Error de consulta':orderState[check.state as keyof typeof orderState]||check.state}</b><b>{money(check.amount,check.currency)}</b></div><small>{new Date(check.checked_at).toLocaleString('es-CU')} · Pedido {check.order_id}</small></article>
   {/each}
   <small>Un error de consulta no confirma un rechazo ni libera inventario. Se conserva la última verificación real por pedido.</small>
  </section>
 {/if}
 {#if selected}{@const o=selected}
  <dialog class="bonaire-modal" use:modal aria-label="Revisar pago" oncancel={e=>{if(busy)e.preventDefault();else selected=null}}>
   <div class="shop-heading"><h2>{o.name}</h2><button class="shop-link" disabled={busy} onclick={()=>selected=null}>Cerrar</button></div>
   <small>Pedido {o.id}</small>
   {#each o.lines as line}<p>{line.qty} × {line.name} · {money(line.unit*line.qty,o.currency)}</p>{/each}
   <h3>{money(o.amount,o.currency)} · {orderState[o.status]}</h3>
   {#if o.customer_ref}<p>Referencia del cliente · {o.customer_ref}</p>{/if}
   {#if o.bank_ref}<p>Referencia bancaria · {o.bank_ref}</p>{/if}
   {#if reviewError}<p class="shop-warning" role="alert">{reviewError}</p>{/if}
   {#if !past}
    {#if o.method==='bank'}<button class="shop-btn solid" disabled={busy} onclick={()=>decide('status')}>Comprobar con el banco</button>
    {:else}
     {#if o.status==='review'}<label>Referencia verificada en el banco<input bind:value={reference} autocomplete="off" maxlength="48"/></label>{/if}
     <label class="shop-check"><input type="checkbox" bind:checked={checked}/>Comprobé el estado de cuenta, el importe y la moneda.</label>
     {#if o.status==='review'}<button class="shop-btn solid" disabled={!checked||busy||reference.trim().length<5} onclick={()=>decide('paid')}>Confirmar ingreso</button>{/if}
     <button class="shop-btn danger" disabled={!checked||busy} onclick={()=>decide('cancelled')}>Cancelar pedido sin ingreso</button>
    {/if}
   {/if}
  </dialog>
 {/if}
 {#if notice}<dialog class="bonaire-modal" use:modal onclose={()=>notice=''} aria-label="Resultado"><h2>Bonaire</h2><p>{notice}</p><button class="shop-btn solid" onclick={()=>notice=''}>Aceptar</button></dialog>{/if}
</section>

<style>
.shop-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.shop-tabs button[aria-pressed="true"]{background:#0f766e;color:white;border-color:#0f766e}
.shop-counts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}
.shop-counts article{display:grid;gap:6px}
.payment-layout{grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
</style>
