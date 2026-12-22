<script lang="ts">
 import EconomyFiles from './EconomyFiles.svelte';
 import {onMount} from 'svelte';
 import AdminContent from './AdminContent.svelte';
 import {pages} from '../lib/studio-economy.js';
 import {api,apiRequest} from '../lib/api';
 let {token,locked=$bindable(false),downloads=false}:{token:string;locked?:boolean;downloads?:boolean}=$props();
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
 let search=$state(''),group=$state(''),store=$state('');
 const warehouses=$derived([...new Set(products.map(p=>p.warehouse).filter(Boolean))].sort());
 const subset=$derived(products.filter(p=>(!group||p.category_id===group)&&(!store||p.warehouse===store)&&
  [p.sku,p.name,p.model,p.brand].some(v=>String(v??'').toLowerCase().includes(search.trim().toLowerCase()))));
 onMount(()=>{void refresh()});
</script>
<section aria-label="Productos y categorías de Bonaire">
 {#if busy}<p role="status">Consultando el catálogo…</p>{/if}
 {#if error}<p role="alert">{error} <button onclick={refresh}>Volver a consultar</button></p>{/if}
 {#if costError}<p role="status">{costError} <button disabled={locked||busy} onclick={refresh}>Reintentar</button></p>{/if}
 {#if downloads&&loaded}
  <section class="ev-module-card grid gap-4 p-5 bg-white rounded-2xl border">
   <div class="flex flex-wrap items-center justify-between gap-3"><h2 class="text-xl font-bold">Inventario y fichas de costo</h2><button disabled={busy} type="button" class="admin-secondary" onclick={refresh}>Actualizar inventario</button></div>
   <p class="text-sm text-slate-600">Incluye productos publicados y ocultos, existencias y costos privados. Elige un producto por su código para descargar su ficha.</p>
   <div class="grid gap-4 md:grid-cols-3">
    <label class="admin-label">Buscar producto<input class="admin-input" type="search" bind:value={search} placeholder="Código, nombre, marca o modelo"/></label>
    <label class="admin-label">Categoría<select class="admin-input" bind:value={group}><option value="">Todas</option>{#each categories as c}<option value={c.id}>{c.name}</option>{/each}</select></label>
    <label class="admin-label">Almacén<select class="admin-input" bind:value={store}><option value="">Todos</option>{#each warehouses as w}<option value={w}>{w}</option>{/each}</select></label>
   </div>
   <p role="status">{subset.length} de {products.length} referencias · {subset.filter(p=>!costCards?.has(p.id)||p.stock_quantity==null).length} pendientes de costo o cantidad</p>
   <EconomyFiles expanded disabled={busy||!subset.length||!costCards||!!error} label="inventario" name="Inventario" build={t=>t.inventory(subset,categories,costCards)}/>
  </section>
 {:else if loaded}
  <AdminContent {token} tab="products" {products} {categories} services={[]} onRefresh={refresh} {costCards} {updateCost} bind:editorLocked={locked} studio />
 {/if}
</section>
