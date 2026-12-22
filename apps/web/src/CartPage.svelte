<script lang="ts">
 import {onMount} from 'svelte';
 import {api} from './lib/api';
 import {cart,ephemeral,quantity,money,clearMatching,confirmShop,checkout,orderState,modal,type Settings,type Order,type Product} from './lib/shop';
 import {parseSalesManagers,type SalesManager} from './lib/sales';
 let {user,navigate}:{user:any;navigate:(path:string)=>void}=$props();
 let customer=$derived(!!user&&user.account_type!=='admin'&&!['admin','operator'].includes(user.role));
 let products=$state.raw<Product[]>([]),orders=$state.raw<Order[]>([]),sales=$state.raw<SalesManager[]>([]);
 let cfg=$state.raw<Settings|null>(null),method=$state(''),error=$state(''),busy=$state(false),loading=$state(true),notice=$state('');
 let reference=$state(''),historyOpen=$state(false),stale=$state(false),unknownRequest=$state(false);
 let waiting=$derived(orders.find(o=>o.status==='pending'||o.status==='review'));
 let rows=$derived.by(()=>{
  const index=new Map(products.map(p=>[p.id,p]));
  return $cart.map(item=>{
   const p=index.get(item.id),unit=Math.round((p?.price||0)*100),currency=p?.currency||'USD';
   const reason=!p?'Fuera de catálogo':p.stock_status==='out_of_stock'?'Agotado':p.stock_status!=='in_stock'?'Bajo pedido':
    p.stock_quantity!=null&&p.stock_quantity<item.qty?'Existencias insuficientes':unit<=0?'Precio a consultar':'';
   return {...item,p,unit,currency,reason};
  });
 });
 let totals=$derived.by(()=>{
  const t=new Map<string,number>();
  for(const r of rows)if(r.unit>0)t.set(r.currency,(t.get(r.currency)||0)+r.unit*r.qty);
  return [...t.entries()];
 });
 let currency=$derived(totals[0]?.[0]||'');
 let possible=$derived(totals.length===1&&rows.every(r=>!r.reason)&&!!cfg&&!waiting&&!stale);
 let transfer=$derived(possible&&cfg?.simulated&&cfg.manual&&cfg.currency===currency);
 let online=$derived(possible&&cfg?.simulated&&cfg.online&&currency==='CUP');
 let chosen=$derived(method==='transfer'&&transfer||method==='bank'&&online);
 let summary=$derived(rows.map(r=>r.qty+' × '+(r.p?.name||r.id).slice(0,75)+' · '+r.id).join('\n'));
 const message=(m:SalesManager)=>'https://wa.me/'+m.phone.replace(/\D/g,'')+'?text='+encodeURIComponent('Hola, me interesa este carrito de Bonaire. ¿Me confirman disponibilidad y precio?\n'+summary);
 function showIssue(e:unknown){error=e instanceof Error?e.message:'La operación no se confirmó.'}
 async function reload(){
  loading=true;error='';method='';cfg=null;stale=false;
  try{
   const [p,s,c]=await Promise.all([api.getProducts(),api.getSettings().catch(()=>({})),checkout('public/checkout').catch(()=>null)]);
   products=p.products||[];sales=parseSalesManagers(s.settings?.sales_managers);
   if(c&&Number.isInteger(c.version))cfg=c;
   if(customer&&cfg){
    orders=(await checkout('private/orders')).orders;
    const pending=orders.find(o=>o.method==='bank'&&o.status==='pending');
    if(pending)await bank(pending,'status');
   }
  }catch(e){stale=true;showIssue(e)}finally{loading=false}
 }
 onMount(()=>{void reload()});
 function update(o:Order){orders=[o,...orders.filter(r=>r.id!==o.id)];if(o.status==='paid'||o.status==='cancelled'){notice=orderState[o.status]+' · '+o.id;stale=true;historyOpen=true}}
 async function bank(o:Order,action:'start'|'status'){
  if(busy||!customer)return;busy=true;error='';
  try{
   const response=await checkout('private/orders/'+o.id+'/bank',{action});
   update(response.order);
   if(action==='start'&&response.order.status==='pending'){
    if(!response.payUrl||new URL(response.payUrl).protocol!=='https:')throw Error('El banco aún no entregó un enlace. Revisa de nuevo el pedido.');
    window.location.assign(response.payUrl);
   }
  }catch(e){showIssue(e)}finally{busy=false}
 }
 async function report(o:Order){
  if(busy||!customer||!reference.trim())return;
  if(!await confirmShop('Se enviará la referencia al equipo de Bonaire para comprobar el ingreso.','Enviar referencia'))return;
  busy=true;error='';
  try{const res=await checkout('private/orders/'+o.id+'/transfer',{reference:reference.trim()});update(res.order);reference='';notice='Recibimos tu referencia. El pago queda en revisión.'}
  catch(e){showIssue(e)}finally{busy=false}
 }
 let attempt='',attemptKey='';
 async function submit(quote=false){
  if(!customer||busy||loading||!rows.length||!quote&&!chosen||quote&&unknownRequest)return;
  const snapshot=JSON.stringify($cart),items=rows.map(({id,qty,unit})=>({id,qty,unit}));
  const text=quote?'Enviarás una consulta de disponibilidad y precio. No genera un cobro ni reserva unidades.':
   'Confirmas '+money(totals[0][1],currency)+' por '+(method==='bank'?'pago bancario en línea':'transferencia bancaria')+'. Las unidades quedarán reservadas. Coordina la entrega con Bonaire.';
  if(!await confirmShop(text,quote?'Enviar solicitud':'Confirmar pedido')||busy||snapshot!==JSON.stringify($cart))return;
  busy=true;error='';
  try{
   if(quote){
    if(summary.length>2850)throw Error('Divide el carrito para enviar todos los artículos.');
    const r=await api.createRequest({type:'consultation',title:'Consulta de compra · Carrito Bonaire',description:'Confirmar precio, disponibilidad y entrega.\n'+summary});
    if(!r.id)throw Error('Comprueba Mis solicitudes antes de volver a enviar.');
    notice='Solicitud registrada con la referencia '+r.id+'. Puedes verla en Mis solicitudes.';
   }else{
    const key=JSON.stringify([user.id,items,currency,method,cfg!.version]);
    if(attemptKey!==key){attempt=crypto.randomUUID();attemptKey=key}
    const response=await checkout('private/orders',{attempt,method,currency,items,version:cfg!.version});
    update(response.order);method='';attemptKey='';reference='';
    notice='Pedido registrado. Consulta los datos de pago en esta página.';
   }
   clearMatching(snapshot);
  }catch(e){
   const code=(e as {status?:number}).status;
   if(quote&&(!code||code>=500)){unknownRequest=true;error='No se recibió confirmación. Revisa Mis solicitudes antes de volver a enviar.'}
   else{showIssue(e);if(!quote){stale=true;error+=' Actualiza para ver si ya se registró tu pedido.'}}
  }finally{busy=false}
 }
</script>
<section class="shop-page">
 <div class="shop-heading"><div><p class="shop-kicker">Bonaire · Tienda</p><h1>Tu carrito</h1></div>
 <button class="shop-btn" onclick={()=>navigate('/catalogo')}>Seguir comprando</button></div>
 {#if $ephemeral}<p role="status">El carrito solo estará disponible en esta pestaña mientras permanezca abierta.</p>{/if}
 {#if error}<p class="shop-warning" role="alert">{error}</p>{/if}
 {#if loading}<progress aria-label="Consultando catálogo"></progress>{:else}
 {#if waiting}{@const o=waiting}
  <section class="shop-card order-summary">
   <div class="shop-heading"><h2>{orderState[o.status]}</h2><b>{money(o.amount,o.currency)}</b></div>
   <small>Pedido {o.id}</small>
   {#each o.lines as line}<p>{line.qty} × {line.name}</p>{/each}
   {#if o.status==='review'}
    <p>Referencia {o.customer_ref}. Espera la verificación antes de realizar otra transferencia.</p>
   {:else if o.method==='transfer'}
    <p class="shop-instructions">{o.instructions}</p>
    <form onsubmit={e=>{e.preventDefault();void report(o)}}>
     <label>Referencia de la transferencia<input required minlength="5" maxlength="48" autocomplete="off" bind:value={reference} placeholder="Identificador de la operación"/></label>
     <small>Nunca incluyas datos de tarjeta, PIN ni contraseña.</small>
     <button class="shop-btn solid" disabled={busy}>Enviar referencia</button>
    </form>
   {:else}
    <p>El banco procesa el cobro en su página segura. El pedido se confirma cuando el banco verifica el importe.</p>
    <button class="shop-btn solid" disabled={busy||!cfg?.online} onclick={()=>bank(o,'start')}>Ir al banco</button>
   {/if}
   <button class="shop-btn" disabled={busy} onclick={reload}>Actualizar estado</button>
  </section>
 {/if}
 {#if rows.length}
  <div class="shop-layout">
   <section class="shop-card">
    <div class="shop-heading"><h2>Productos</h2><button class="shop-link" disabled={busy} onclick={reload}>Actualizar precios</button></div>
    {#each rows as r (r.id)}
     <article class="shop-item">
      {#if r.p?.primary_image_url}<img src={r.p.primary_image_url} alt=""/>{/if}
      <div class="item-text"><h3>{r.p?.name||r.id}</h3><small>{r.unit?money(r.unit,r.currency)+' por unidad':'Consultar precio'}</small>
       {#if r.reason}<p class="stock-note">{r.reason}</p>{/if}
       <div class="qty"><button type="button" disabled={busy||r.qty<=1} aria-label={'Restar '+r.p?.name} onclick={()=>quantity(r.id,r.qty-1)}>−</button>
        <output>{r.qty}</output><button type="button" disabled={busy||r.qty>=99||r.p?.stock_quantity!=null&&r.qty>=r.p.stock_quantity} aria-label={'Sumar '+r.p?.name} onclick={()=>quantity(r.id,r.qty+1)}>+</button>
        <button class="shop-link" disabled={busy} onclick={()=>quantity(r.id,0)}>Quitar</button></div>
      </div><strong>{r.unit?money(r.unit*r.qty,r.currency):'—'}</strong>
     </article>
    {/each}
   </section>
   <aside class="shop-card">
    <h2>Resumen del pedido</h2>
    {#each totals as [code,total]}<div class="shop-heading"><span>Subtotal {code}</span><b>{money(total,code)}</b></div>{/each}
    {#if totals.length>1}<p>Separa los artículos por moneda para pagar.</p>{/if}
    {#if rows.some(r=>r.reason)}<p>Las partidas sin precio o bajo pedido requieren consulta.</p>{/if}
    {#if !user}
     <p>{cfg?.simulated?'Inicia sesión para confirmar el pedido. Tu carrito se conserva.':'Compra por WhatsApp o inicia sesión para pedir una cotización.'}</p>
     <button class="shop-btn solid" onclick={()=>navigate('/entrar?next=%2Fcarrito')}>Entrar para comprar</button>
     <button class="shop-btn" onclick={()=>navigate('/registro?next=%2Fcarrito')}>Crear cuenta</button>
    {:else if !customer}<p>Para comprar utiliza una cuenta de cliente.</p>
    {:else}
     {#if transfer||online}
      <fieldset><legend>Forma de pago</legend>
       {#if transfer}<label class="shop-check"><input type="radio" bind:group={method} value="transfer"/>Transferencia con verificación</label>{/if}
       {#if online}<label class="shop-check"><input type="radio" bind:group={method} value="bank"/>Banco en línea</label>{/if}
      </fieldset>
      <button class="shop-btn solid" disabled={!chosen||busy} onclick={()=>submit()}>Confirmar pedido</button>
     {:else if waiting}<p>Tienes un pedido en curso. Puedes consultar otros productos mientras tanto.</p>
     {:else}<p>El cobro directo no está disponible para este carrito. Puedes solicitar una cotización sin pagar.</p>{/if}
     <button class="shop-btn" disabled={busy||unknownRequest} onclick={()=>submit(true)}>Solicitar cotización</button>
     <button class="shop-link" onclick={()=>navigate('/mis-solicitudes')}>Mis solicitudes</button>
    {/if}
    {#each sales as rep}<a class="shop-btn wa" href={message(rep)} target="_blank" rel="noopener noreferrer">Comprar por WhatsApp · {rep.name}</a>{/each}
   </aside>
  </div>
 {:else if !waiting}
  <div class="shop-card"><h2>El carrito está vacío</h2><p>Añade productos desde el catálogo o los destacados de Inicio.</p>
   <button class="shop-btn solid" onclick={()=>navigate('/catalogo')}>Explorar productos</button></div>
 {/if}
 {#if customer&&orders.length}
  <details class="shop-card" bind:open={historyOpen}><summary>Mis pedidos recientes ({orders.length})</summary>
   {#each orders as order}<article class="order-row"><strong>{orderState[order.status]} · {money(order.amount,order.currency)}</strong>
    <small>{new Date(order.created_at).toLocaleDateString('es-CU')} · {order.id}</small>
    {#each order.lines as row}<p>{row.qty} × {row.name}</p>{/each}</article>{/each}
  </details>
 {/if}
 {#if stale||error}<button class="shop-btn" disabled={busy} onclick={reload}>Actualizar carrito y pedidos</button>{/if}
 {/if}
 {#if notice}<dialog class="bonaire-modal" use:modal aria-label="Estado del pedido" onclose={()=>notice=''}><h2>Bonaire</h2><p>{notice}</p><button class="shop-btn solid" onclick={()=>notice=''}>Aceptar</button></dialog>{/if}
</section>
