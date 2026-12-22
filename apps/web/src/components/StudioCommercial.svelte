<script lang="ts">
 import {onMount} from 'svelte';
 import AdminContent from './AdminContent.svelte';
 import {pages} from '../lib/studio-economy.js';
 import {api,apiRequest} from '../lib/api';
 let {token,locked=$bindable(false)}:{token:string;locked?:boolean}=$props();
 let products=$state.raw<any[]>([]),categories=$state.raw<any[]>([]),loaded=$state(false),busy=$state(false),error=$state('');
 let costCards=$state.raw<Map<string,any>|undefined>(),costError=$state('');
 function updateCost(item:any){costCards=new Map(costCards).set(item.entity,item)}
 async function refresh(){
  busy=true;error='';
  try{
   const [p,c]=await Promise.all([api.getAdminProducts(token),api.getAdminCategories(token)]);
   if(!Array.isArray(p?.products)||!Array.isArray(c?.categories))throw Error('Respuesta de catálogo incompleta.');
   products=p.products;categories=c.categories;costError='';costCards=undefined;
   try{
    const cards=await pages(path=>apiRequest(path,{headers:{Authorization:'Bearer '+token},cache:'no-store'}),'/api/admin/economy/product');
    costCards=new Map(cards.map(row=>[row.entity,row]))
   }catch(e){if([401,403].includes((e as any).status))throw e;costError='No se pudieron consultar las fichas de costo. El catálogo sigue disponible.'}
   loaded=true
  }catch(e){
   error=(e as Error).message;
   if([401,403].includes((e as any).status)){loaded=false;products=[];categories=[]}
  }finally{busy=false}
 }
 onMount(()=>{void refresh()});
</script>
<section aria-label="Productos y categorías de Bonaire">
 {#if busy}<p role="status">Consultando el catálogo…</p>{/if}
 {#if error}<p role="alert">{error} <button onclick={refresh}>Volver a consultar</button></p>{/if}
 {#if costError}<p role="status">{costError} <button disabled={locked||busy} onclick={refresh}>Reintentar</button></p>{/if}
 {#if loaded}
  <AdminContent {token} tab="products" {products} {categories} services={[]} onRefresh={refresh} {costCards} {updateCost} bind:editorLocked={locked} studio />
 {/if}
</section>
