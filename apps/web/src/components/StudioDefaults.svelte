<script lang="ts">
 import {onMount} from 'svelte';
 import {defaultTerms} from '../lib/studio-economy.js';
 let {request,locked=$bindable(false)}:{request:(url:string,method?:string,body?:unknown)=>Promise<any>;locked?:boolean}=$props();
 let busy=$state(false),error=$state(''),notice=$state(''),version=$state(0),ready=$state(false),dirty=$state(false);
 let form=$state<Record<string,string>>({}),saved=$state<Record<string,string>>({});
 const url='/api/admin/economy/defaults';
 $effect(()=>{locked=busy||dirty;return()=>{locked=false}});
 function use(item:any){
  saved=Object.fromEntries(defaultTerms.map(([k])=>[k,item?.payload?.[k]||'']));
  version=item?.revision||0;form={...saved};dirty=false;ready=true
 }
 async function load(){
  busy=true;error='';
  try{const value=await request(url);if(!Array.isArray(value.items))throw Error('Respuesta no válida.');use(value.items[0])}
  catch(e){error=(e as Error).message}finally{busy=false}
 }
 async function save(e:SubmitEvent){
  e.preventDefault();if(!dirty||busy)return;
  busy=true;error='';notice='';
  try{use(await request(url,'POST',{entity:'company',expected:version,payload:form}));notice='Valores guardados · revisión '+version}
  catch(e){error=(e as Error).message}finally{busy=false}
 }
 onMount(()=>{void load()});
</script>
<section class="ev-module-card space-y-4" aria-label="Valores predeterminados">
 <h2 class="text-lg font-bold">Contratos · Revisión {version}</h2>
 <p>Deja vacías las condiciones que varían por cliente. En un contrato nuevo se completarán los campos vacíos después de aplicar los datos del expediente y del presupuesto. Los documentos existentes conservan su texto.</p>
 {#if error}<p role="alert">{error} <button disabled={busy||dirty} onclick={load}>Actualizar</button></p>{/if}
 {#if notice}<p role="status">{notice}</p>{/if}
 {#if ready}<form onsubmit={save} class="space-y-4">
 <fieldset class="grid md:grid-cols-2 gap-4" disabled={busy}>
 {#each defaultTerms as [key,label]}<label class="grid gap-1 text-sm font-semibold">{label}<textarea class="rounded-xl border p-3 font-normal" maxlength="1000" rows="3" bind:value={form[key]} oninput={()=>{dirty=true;notice=''}}></textarea></label>{/each}
 </fieldset>
 <div class="flex gap-3"><button class="rounded-lg bg-teal-800 text-white px-4 py-2" disabled={busy||!dirty}>Guardar ajustes</button><button disabled={busy||!dirty} type="button" onclick={()=>{dirty=false;form={...saved};error=''}}>Descartar cambios</button></div>
 </form>{:else if busy}<p>Consultando ajustes…</p>{/if}
</section>
