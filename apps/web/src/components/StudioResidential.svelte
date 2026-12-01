<script lang="ts">
 import {onMount} from 'svelte';
 import {apiRequest} from '../lib/api';
 import DossierPanel from './DossierPanel.svelte';
 let {token}:{token:string}=$props();
 type Entry={id:string;title:string;status:string;customer_type:string;customer_name?:string;phone?:string;location?:string;created_at:string};
 type Customer={id:string;name:string;phone?:string;is_active:number};
 let rows=$state<Entry[]>([]),customers=$state<Customer[]>([]),page=$state(1),total=$state(0),q=$state(''),applied=$state(''),busy=$state(false),error=$state(''),selected=$state(''),creating=$state(false),saving=$state(false),uncertain=$state(false),notice=$state('');
 let customerSearch=$state(''),customerBusy=$state(false),customerId=$state(''),contactName=$state(''),contactPhone=$state(''),title=$state(''),description=$state(''),location=$state(''),payment=$state(''),currency=$state('USD'),budget=$state(''),kind=$state('installation');
 const size=20,base='/api/admin-customers';
 const call=(path:string,body?:unknown)=>apiRequest(base+path,{headers:{Authorization:'Bearer '+token},...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
 const status:Record<string,string>={pending:'Pendiente',quoted:'Presupuestado',approved:'Aprobado',scheduled:'Programado',completed:'Entregado / completado',cancelled:'Cancelado'};
 let generation=0;
 async function load(p=1){
  const run=++generation;busy=true;error='';
  try{
   const r=await call('/requests?'+new URLSearchParams({customer_type:'persona',page:String(p),page_size:String(size),q:applied}));
   if(run!==generation)return;
   if(!Array.isArray(r.requests)||r.requests.some((x:Entry)=>x.customer_type!=='persona')||!Number.isSafeInteger(r.total))throw Error('El servidor no confirma el filtro residencial. Actualiza Bonaire antes de continuar.');
   rows=r.requests;page=p;total=r.total;
  }catch(e){if(run===generation){rows=[];total=0;error=(e as Error).message}}
  finally{if(run===generation)busy=false}
 }
 async function findCustomer(){
  customerBusy=true;error='';
  try{const r=await call('/customers?'+new URLSearchParams({q:customerSearch.trim(),page:'1',page_size:'30'}));customers=(r.customers||[]).filter((c:Customer)=>c.is_active===1);customerId='';}
  catch(e){error=(e as Error).message}finally{customerBusy=false}
 }
 async function create(e:SubmitEvent){
  e.preventDefault();if(saving||uncertain)return;
  if(!window.confirm('¿Registrar una nueva solicitud residencial? Confirma que no existe ya para este trabajo y cliente.'))return;
  saving=true;error='';notice='';
  try{
   const r=await call('/requests',{customer_type:'persona',customer_id:customerId,contact_name:customerId?'':contactName,contact_phone:customerId?'':contactPhone,title,description,location,type:kind,status:'pending',payment_method:payment,payment_currency:currency,available_budget_usd:budget});
   if(typeof r.id!=='string'||!r.id)throw Error('No se confirmó la referencia creada.');
   creating=false;selected=r.id;notice='Expediente registrado en Bonaire con su solicitud original.';q='';applied='';title='';description='';location='';payment='';budget='';contactName='';contactPhone='';customerId='';await load();
  }catch(e){const x=e as Error&{status?:number};error=x.message;uncertain=![400,401,403,404,413,422].includes(x.status||0);if(uncertain)error+=' Resultado no confirmado: consulta el listado antes de volver a crear.'}
  finally{saving=false}
 }
 function search(e:SubmitEvent){e.preventDefault();applied=q.trim();void load(1)}
 onMount(()=>{void load();return()=>{generation++}});
</script>
<section class="space-y-4">
 <div class="rounded-2xl border bg-white p-4 space-y-3"><div class="flex flex-wrap justify-between gap-3"><div><h2 class="text-lg font-bold">Expedientes residenciales</h2><p class="text-sm text-slate-600">Viviendas y personas naturales. Cada expediente conserva la solicitud original de Bonaire.</p></div><button type="button" class="rounded-lg bg-teal-800 px-4 py-2 text-white" disabled={saving||uncertain} onclick={()=>creating=!creating}>{creating?'Cerrar formulario':'+ Nuevo expediente residencial'}</button></div>
 <form class="flex gap-2 flex-wrap" onsubmit={search}><input aria-label="Buscar expediente residencial" placeholder="Cliente, teléfono, asunto o referencia" bind:value={q} maxlength="120" class="flex-1 border rounded-lg p-2"/><button disabled={busy} class="border rounded-lg px-3">Buscar</button><button type="button" disabled={busy} onclick={()=>load(page)} class="border rounded-lg px-3">Actualizar</button></form>
 {#if error}<p role="alert" class="bg-amber-50 p-3 rounded-lg">{error}</p>{/if}{#if notice}<p role="status" class="bg-teal-50 p-3 rounded-lg">{notice}</p>{/if}
 {#if uncertain}<button type="button" class="border rounded-lg p-2" onclick={()=>{if(window.confirm('¿Has comprobado que la solicitud no se creó?'))uncertain=false}}>Confirmar revisión antes de reintentar</button>{/if}
 {#if busy}<p role="status">Consultando expedientes…</p>{:else}<p class="text-sm text-slate-600">{total} expedientes residenciales</p>{/if}
 {#each rows as row (row.id)}<article class="border-t pt-3 flex flex-wrap justify-between gap-2"><div><h3 class="font-semibold">{row.title}</h3><p class="text-sm">{row.customer_name||'Contacto sin cuenta'} · {row.phone||''} · {row.location||'Ubicación pendiente'}</p><p class="text-xs text-slate-600">{status[row.status]||row.status} · {row.id}</p></div><button type="button" class="border rounded-lg px-3 py-2 text-teal-800" onclick={()=>selected=row.id}>Abrir expediente</button></article>{:else}{#if !busy&&!error}<p class="text-sm">Sin expedientes en esta búsqueda.</p>{/if}{/each}
 <div class="flex items-center gap-3"><button type="button" disabled={busy||page<=1} onclick={()=>load(page-1)}>Anterior</button><span>Página {page}</span><button type="button" disabled={busy||page*size>=total} onclick={()=>load(page+1)}>Siguiente</button></div></div>
 {#if creating}<form class="rounded-xl border bg-white p-4 space-y-3" onsubmit={create}><h3 class="font-bold">Registrar solicitud residencial</h3><div class="flex gap-2"><input aria-label="Buscar cliente existente" placeholder="Nombre, correo o teléfono" bind:value={customerSearch} maxlength="120"/><button type="button" disabled={customerBusy||saving} onclick={findCustomer}>Buscar cliente</button></div><label>Cuenta existente<select bind:value={customerId} disabled={saving||uncertain}><option value="">Contacto sin cuenta</option>{#each customers as c (c.id)}<option value={c.id}>{c.name} · {c.phone||''}</option>{/each}</select></label>
 {#if !customerId}<div class="grid gap-2 md:grid-cols-2"><label>Nombre<input required minlength="3" maxlength="120" bind:value={contactName}/></label><label>Teléfono / WhatsApp<input required pattern="[+]?[0-9 ()\\-]{8,22}" bind:value={contactPhone}/></label></div>{/if}
 <div class="grid gap-2 md:grid-cols-2"><label>Asunto<input required minlength="3" maxlength="180" bind:value={title}/></label><label>Tipo<select bind:value={kind}><option value="installation">Instalación</option><option value="maintenance">Mantenimiento</option><option value="repair">Reparación</option><option value="consultation">Consulta</option></select></label><label>Ubicación<input maxlength="500" bind:value={location}/></label><label>Presupuesto disponible (USD)<input inputmode="decimal" bind:value={budget} placeholder="Por declarar"/></label><label>Forma de pago prevista<input maxlength="160" bind:value={payment}/></label><label>Moneda prevista<input maxlength="30" bind:value={currency}/></label></div><label>Necesidad concreta<textarea required minlength="6" maxlength="3000" bind:value={description}/></label>
 <p class="text-xs text-slate-600">No se crea una cuenta ficticia, ni se solicita anticipo o saldo en el primer contacto. Busca primero solicitudes y cuentas existentes.</p><button type="submit" disabled={saving||uncertain} class="rounded bg-teal-800 text-white px-4 py-2">{saving?'Guardando…':'Crear expediente'}</button></form>{/if}
</section>
{#if selected}{#key selected}<DossierPanel {token} requestId={selected} canReviewQuotes={true} onClose={()=>{selected='';void load(page)}}/>{/key}{/if}
<style>label{display:block;font-size:.875rem;font-weight:600}input,select,textarea{display:block;width:100%;border:1px solid #cbd5e1;border-radius:.5rem;padding:.5rem;font-weight:400}button:disabled{opacity:.5}</style>
