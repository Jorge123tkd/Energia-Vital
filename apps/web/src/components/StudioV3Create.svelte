<script lang="ts">
 import {apiRequest} from '../lib/api';
 import type {Kind} from '../lib/studio-v3-reader';
 let {token,kind,generation,companyId,companyName,onClose,onCreated,onLock}:{token:string;kind:Kind;generation:string;companyId:string;companyName:string;onClose:()=>void;onCreated:()=>void;onLock:(locked:boolean)=>void}=$props();
 const types=['Residencial','Empresa estatal','Empresa privada'];
 const projectTypes=['Solar híbrido','Conectado a red','Aislado','Respaldo energético','BESS industrial','Estaciones de carga','Modernización eléctrica','Personalizado'];
 const allModules=['Fotovoltaica','Baterías','ATS y respaldo','Generador','Carga EV','Obra civil','Monitorización','Climatización','Modernización eléctrica'];
 let name=$state(''),type=$state(kind==='companies'?'':'Solar híbrido'),phone=$state(''),email=$state(''),address=$state(''),province=$state(''),municipality=$state(''),notes=$state(''),objective=$state(''),siteName=$state('Instalación principal'),modules=$state(allModules.slice(0,3)),busy=$state(false),error=$state('');
 let pending=$state.raw<{generation:string;operationId:string;fields:Record<string,unknown>}|null>(null);
 let changed=$derived(!!(name||phone||email||address||province||municipality||notes||objective));
 $effect(()=>onLock(changed||busy||!!pending));
 function close(){if(busy||pending)return;if(changed&&!window.confirm('¿Descartar los datos del nuevo registro?'))return;onClose()}
 async function submit(){
  if(busy)return;
  try{
   if(!pending){
    if(!name.trim()||!type||(kind==='projects'&&(!companyId||!siteName.trim()||!modules.length)))throw Error('Completa los campos requeridos.');
    pending={generation,operationId:crypto.randomUUID(),fields:kind==='companies'?{name,type,phone,email,address,province,municipality,notes}:{name,type,companyId,objective,siteName,modules:[...modules]}};
   }
   busy=true;error='';
   const v=await apiRequest('/api/studio/v1/engineering/v3/'+kind,{method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(30000),body:JSON.stringify(pending)});
   if(v?.ok!==true||v.mode!=='qa-create'||v.generation!==generation||v.kind!==kind||typeof v.id!=='string'||!/^v3-[a-f0-9]{64}$/.test(v.id)||v.revision!=='v3-'+pending.operationId)throw Error('Alta no confirmada.');
   pending=null;onCreated();
  }catch(e){
   const status=(e as Error&{status?:number}).status;
   if([400,403,404,405,409,413].includes(status||0))pending=null;
   error=(e as Error).message+(pending?' · Reintenta la misma operación.':'');
  }finally{busy=false}
 }
 function exportPending(){if(!pending)return;const u=URL.createObjectURL(new Blob([JSON.stringify({format:'evpro-qa-create',kind,pending},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='EVPro-alta-QA.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
</script>
<form class="rounded-2xl border border-teal-200 bg-white p-5 space-y-3" onsubmit={e=>{e.preventDefault();void submit()}}>
 <div class="flex justify-between gap-2 items-center"><h2 class="font-bold text-lg">{kind==='companies'?'Nuevo expediente':'Nuevo proyecto'}</h2><button type="button" disabled={busy||!!pending} class="text-sm underline" onclick={close}>Cerrar</button></div>
 <p class="text-xs text-slate-600">Alta en una copia de pruebas. No registra solicitudes, contratos ni clientes en producción.</p>
 <fieldset disabled={busy||!!pending} class="space-y-3">
 <label class="block text-sm">Nombre<input required maxlength="200" class="block w-full border rounded-lg p-2" bind:value={name}/></label>
 <label class="block text-sm">Tipo<select required class="block w-full border rounded-lg p-2" bind:value={type}>{#if kind==='companies'}<option value="">Selecciona un tipo</option>{#each types as v}<option value={v}>{v}</option>{/each}{:else}{#each projectTypes as v}<option value={v}>{v}</option>{/each}{/if}</select></label>
 {#if kind==='companies'}
 <div class="grid sm:grid-cols-2 gap-3">
 <label class="text-sm">Teléfono<input maxlength="500" class="block w-full border rounded-lg p-2" bind:value={phone}/></label><label class="text-sm">Correo<input type="email" maxlength="500" class="block w-full border rounded-lg p-2" bind:value={email}/></label>
 <label class="text-sm">Provincia<input maxlength="500" class="block w-full border rounded-lg p-2" bind:value={province}/></label><label class="text-sm">Municipio<input maxlength="500" class="block w-full border rounded-lg p-2" bind:value={municipality}/></label></div>
 <label class="block text-sm">Dirección<input maxlength="500" class="block w-full border rounded-lg p-2" bind:value={address}/></label>
 <label class="block text-sm">Observaciones<textarea maxlength="4000" class="block w-full border rounded-lg p-2" bind:value={notes}></textarea></label>
 {:else}
 <p class="text-sm">Expediente: <strong>{companyName}</strong></p><label class="block text-sm">Instalación inicial<input required maxlength="200" class="block w-full border rounded-lg p-2" bind:value={siteName}/></label>
 <label class="block text-sm">Objetivo<textarea maxlength="4000" class="block w-full border rounded-lg p-2" bind:value={objective}></textarea></label>
 <div class="grid sm:grid-cols-2 gap-2">{#each allModules as v}<label class="flex items-center gap-2 text-sm"><input type="checkbox" value={v} bind:group={modules}/>{v}</label>{/each}</div>
 <p class="text-xs text-slate-600">Borrador con parámetros iniciales. Las preferencias centrales y las plantillas de ingeniería todavía no se aplican en esta alta de prueba.</p>
 {/if}
 </fieldset>
 {#if error}<p role="alert" class="text-sm text-red-800">{error}</p>{/if}
 <div class="flex gap-2 flex-wrap"><button type="submit" disabled={busy} class="bg-teal-800 text-white rounded-lg px-4 py-2 font-semibold">{busy?'Guardando…':pending?'Reintentar alta':'Crear borrador'}</button>{#if pending}<button type="button" onclick={exportPending} class="border rounded-lg px-3 py-2 text-sm">Descargar datos pendientes</button>{/if}</div>
</form>
