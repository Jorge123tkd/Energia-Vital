<script lang="ts">
 import {onMount} from 'svelte';
 import {checkout,confirmShop,modal} from '../lib/shop';
 let {token}:{token:string}=$props();
 const labels={paypal:'PayPal',stripe:'Stripe / tarjetas',applepay:'Apple Pay'};
 type Provider=keyof typeof labels;
 type Connection={provider:Provider;revision:number;configured:boolean;connected:boolean;changed:string};
 type State={enabled:boolean;providers:Connection[]};
 let connections=$state<State|null>(null),current=$state<Connection|null>(null);
 let busy=$state(false),message=$state(''),error=$state(''),editError=$state('');
 const path='admin/checkout/connections';
 async function refresh(){
  if(busy)return;
  busy=true;message='';error='';
  try{connections=await checkout(path,undefined,token)}
  catch{connections=null;error='Para editar credenciales hace falta habilitar la gestión de conexiones en la API.'}
  finally{busy=false}
 }
 onMount(()=>{void refresh()});
 async function change(row:Connection,form?:HTMLFormElement){
  if(busy)return;
  if(!form&&!await confirmShop('¿Quitar las credenciales guardadas de '+labels[row.provider]+'?','Quitar credenciales'))return;
  busy=true;error='';editError='';message='';
  try{
   const body={provider:row.provider,revision:row.revision,action:form?'replace':'remove',
    ...(form?{identifier:String(new FormData(form).get('identifier')).trim(),secret:String(new FormData(form).get('secret')).trim()}:{})};
   form?.reset();
   connections=await checkout(path,body,token,'PUT');current=null;
   message=form?'El conector verificó las nuevas credenciales. Los métodos activos no han cambiado.':'Credenciales retiradas.';
  }catch(e){if(form)editError=(e as Error).message;else error=(e as Error).message}
  finally{busy=false}
 }
</script>
<section class="connections" aria-label="Conexiones de pago">
 <div class="shop-heading"><h3>Conexiones de pago</h3><button type="button" class="shop-link" disabled={busy} onclick={refresh}>Actualizar</button></div>
 <small>Conecta una cuenta de comercio admitida por cada proveedor.</small>
 {#if error}<p role="alert" class="shop-warning">{error}</p>{/if}
 {#if message}<p role="status" class="shop-instructions">{message}</p>{/if}
 {#if connections&&!connections.enabled}<p class="shop-warning">Falta configurar la clave privada del servidor para guardar credenciales.</p>{/if}
 {#each Object.keys(labels).map(provider=>connections?.providers.find(row=>row.provider===provider)??({provider:provider as Provider,revision:0,configured:false,connected:false,changed:''})) as row (row.provider)}
  <article>
   <strong>{labels[row.provider]}</strong>
   <small>{row.configured?'Clave guardada · revisión '+row.revision:'Sin credenciales guardadas'}{row.connected?'':' · Conector pendiente'}</small>
   <small>Cobro directo pendiente de integración y autorización comercial.</small>
   {#if row.provider==='applepay'}<small>Requiere procesador compatible, comercio autorizado y verificación del dominio. El ID y la clave corresponderán a ese procesador.</small>{/if}
   <div class="shop-heading">
    <button type="button" class="shop-btn" disabled={busy} onclick={()=>{editError='';current=row}}>{row.configured?'Cambiar credenciales':'Configurar API'}</button>
    {#if row.configured}<button type="button" class="shop-btn danger" disabled={busy} onclick={()=>void change(row)}>Quitar clave</button>{/if}
   </div>
  </article>
 {/each}
</section>
{#if current}
 {@const row=current}
 <dialog use:modal class="bonaire-modal" aria-label="Configurar API" oncancel={e=>{if(busy)e.preventDefault();else current=null}}>
  <h2>API de {labels[row.provider]}</h2>
  {#if row.provider==='applepay'}<p>Se necesita un procesador compatible, un comercio autorizado y la verificación del dominio. Aquí se usa la conexión del procesador.</p>{/if}
  {#if !connections?.enabled||!row.connected}
   {#if !connections}<p>Actualiza la conexión con el servidor para comprobar los requisitos.</p>
   {:else}
    <p>{connections.enabled?'Clave privada lista.':'Falta configurar BONAIRE_PAYMENT_MASTER en el servidor de Bonaire.'}</p>
    <p>{row.connected?'Conector disponible.':'Falta vincular el servicio privado BONAIRE_'+row.provider.toUpperCase()+'.'}</p>
   {/if}
   <p>Cuando el servidor pueda validar y proteger las credenciales, aparecerá el formulario.</p>
   <button type="button" class="shop-btn" onclick={()=>current=null}>Cerrar</button>
  {:else}
  <p>Introduce únicamente las credenciales del comercio. Las claves anteriores permanecen ocultas.</p>
  <form autocomplete="off" onsubmit={e=>{e.preventDefault();void change(row,e.currentTarget)}}>
   <label>{row.provider==='paypal'?'ID de cliente':row.provider==='stripe'?'Clave pública':row.provider==='applepay'?'Identificador del procesador / comercio':'Identificador del comercio'}<input autocomplete="off" name="identifier" required minlength="2" maxlength="256" spellcheck="false"/></label>
   <label>Clave secreta nueva<input name="secret" type="password" required minlength="8" maxlength="2048" autocomplete="new-password" spellcheck="false"/></label>
   {#if editError}<p role="alert" class="shop-warning">{editError}</p>{/if}
   <div class="shop-heading"><button type="button" class="shop-btn" disabled={busy} onclick={()=>current=null}>Cancelar</button>
    <button type="submit" class="shop-btn solid" disabled={busy}>{busy?'Validando…':'Validar y guardar'}</button></div>
  </form>
  {/if}
 </dialog>
{/if}
<style>
 .connections,article,form{display:grid;gap:10px;min-width:0}
 .connections,article{border-top:1px solid #dbe5e5;padding-top:16px}
 article small{color:#476465}
 form label{display:grid;gap:6px;font-weight:600}
 input{min-width:0;max-width:100%;border-radius:10px;border:1px solid #c5d9d6;padding:11px}
</style>
