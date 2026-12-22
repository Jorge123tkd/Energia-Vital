<script lang="ts">
 import {apiRequest} from '../lib/api';
 let {token,product,record,updated,lock}:{token:string;product:any;record?:any;updated:(row:any)=>void;lock:(value:boolean)=>void}=$props();
 let modal=$state<HTMLDialogElement>(),cost=$state(''),note=$state(''),busy=$state(false),error=$state('');
 const usd=(n:number)=>new Intl.NumberFormat('es-CU',{style:'currency',currency:'USD'}).format(n/100);
 const sale=$derived(product.price!=null&&product.currency==='USD'?Math.round(Number(product.price)*100):null);
 const raw=$derived(cost.trim().replace(',','.'));
 const cents=$derived(/^\d{1,9}(\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):null);
 function edit(){
  error='';cost=record?(record.payload.cost/100).toFixed(2):'';note=record?.payload.note||'';
  modal?.showModal();lock(true)
 }
 async function save(e:SubmitEvent){
  e.preventDefault();if(busy||cents===null)return;
  busy=true;error='';
  try{
   const data=await apiRequest('/api/admin/economy/product',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({entity:product.id,expected:record?.revision||0,payload:{cost:cents,note}})});
   updated(data);modal?.close()
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
</script>
<div class="rounded-lg bg-teal-50 p-3 text-sm">
 <p>Existencias · {product.stock_quantity??'Sin dato'}</p>
 <p>Costo unitario · {record?usd(record.payload.cost):'Pendiente'}</p>
 {#if record&&sale!==null}<p>Diferencia por unidad · {usd(sale-record.payload.cost)}</p>{/if}
 <button type="button" class="font-bold text-teal-800 mt-2" onclick={edit}>Ficha de costo</button>
</div>
<dialog class="bonaire-modal" bind:this={modal} aria-label="Ficha de costo" onclose={()=>lock(false)} oncancel={e=>{if(busy)e.preventDefault()}}>
 <form onsubmit={save} class="space-y-4">
  <h2 class="text-xl font-bold">Ficha de costo · {product.name}</h2>
  <p>Revisión {record?.revision||0} · El costo interno solo se consulta en administración. Edita el producto para cambiar el precio de venta.</p>
  <label class="block">Costo por unidad en USD<input class="w-full rounded-lg border p-2" required inputmode="decimal" bind:value={cost}/></label>
  <label class="block">Proveedor o referencia de compra<textarea class="w-full rounded-lg border p-2" maxlength="500" bind:value={note}></textarea></label>
  {#if sale!==null}<p>Precio de venta · {usd(sale)}{#if cents!==null} · Margen bruto unitario · {usd(sale-cents)}{/if}</p>{:else}<p>Para calcular el margen, registra la venta en USD.</p>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="flex gap-2"><button class="admin-primary" disabled={busy||cents===null}>Guardar ficha</button><button type="button" disabled={busy} onclick={()=>modal?.close()}>Cancelar</button></div>
 </form>
</dialog>
