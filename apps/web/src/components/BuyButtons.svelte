<script lang="ts">
 import {cart,quantity,modal,type Product} from '../lib/shop';
 let {product}:{product:Product}=$props();
 let count=$derived($cart.find(r=>r.id===product.id)?.qty||0);
 let capped=$derived(count>=99||(product.stock_status==='in_stock'&&product.stock_quantity!=null&&count>=product.stock_quantity));
 let sold=$derived(product.stock_status==='out_of_stock'||product.stock_status==='in_stock'&&product.stock_quantity===0);
 let problem=$state('');
 function add(go=false){
  if(sold)return;
  if((!go||!count)&&!quantity(product.id,count+1)){problem='El carrito admite hasta 20 productos y 99 unidades de cada uno.';return}
  if(go){history.pushState(null,'','/carrito');window.dispatchEvent(new PopStateEvent('popstate'));window.scrollTo(0,0)}
 }
</script>
<div class="purchase-buttons">
 <button type="button" disabled={sold||capped} onclick={()=>add()}>{sold?'Agotado':count?'Añadir otro ('+count+')':'Añadir al carrito'}</button>
 <button class="buy" type="button" disabled={sold} onclick={()=>add(true)}>{count?'Ver carrito':product.price&&product.stock_status==='in_stock'?'Comprar':'Consultar'}</button>
</div>
{#if problem}<dialog use:modal onclose={()=>problem=''} aria-label="Límite del carrito" class="bonaire-modal"><p>{problem}</p><button type="button" onclick={()=>problem=''}>Cerrar</button></dialog>{/if}
<style>
 .purchase-buttons{position:relative;z-index:20;display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 0}
 .purchase-buttons button{flex:1 1 auto;min-height:42px;border-radius:11px;border:1px solid #8ec8be;color:#095d53;background:#f0fdfa;padding:8px;font-size:12px;font-weight:750}
 .purchase-buttons .buy{background:#123f43;border-color:#123f43;color:white}
 .purchase-buttons button:hover{filter:brightness(.95)}.purchase-buttons button:disabled{opacity:.5;cursor:not-allowed}
</style>
