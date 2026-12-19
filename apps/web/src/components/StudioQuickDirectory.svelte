<script lang="ts">
 import {onMount} from 'svelte';
 import {apiRequest,ADMIN_TOKEN_KEY} from '../lib/api';
 import {buildDirectory,directoryPage} from '../lib/studio-directory.js';
 let {token,account,onOpen,onExit,onLogout}:{token:string;account:{email:string;role:string};onOpen:()=>void;onExit:()=>void;onLogout:()=>Promise<void>}=$props();
 type Entry={id:string;name:string;type:string;projects:{id:string;name:string;status:string}[]};
 let rows=$state.raw<Entry[]>([]),busy=$state(true),loaded=$state(false),error=$state(''),search=$state(''),query=$state(''),offset=$state(0),selected=$state<Entry|null>(null),projectOffset=$state(0);
 let revision=0;
 let result=$derived(directoryPage(rows,query,offset));
 async function refresh(){
  const run=++revision;busy=true;loaded=false;error='';rows=[];selected=null;offset=0;projectOffset=0;
  try{
   if(!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token||account.role!=='admin')throw Error('Sesión no autorizada.');
   const response=await apiRequest('/api/studio/v1/engineering/manifest',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(30000)});
   if(run!==revision)return;
   if(sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Error('La sesión cambió. Vuelve a iniciar sesión.');
   if(typeof response.rev!=='string'||!Object.hasOwn(response,'snapshot'))throw Error('Respuesta de ingeniería inválida.');
   rows=buildDirectory(response.snapshot);loaded=true;
  }catch(e){if(run===revision)error=(e as Error).message||'No se pudo consultar el directorio.'}
  finally{if(run===revision)busy=false}
 }
 onMount(()=>{void refresh();return()=>{revision++}});
</script>
<section class="ev-studio-business h-full overflow-auto" aria-label="Directorio rápido de ingeniería">
 <header class="ev-business-header-common sticky top-0 z-10 px-4 sm:px-6 py-3"><span class="ev-business-context"><img src="/studio-engineering/favicon.svg" alt=""/>Studio / Expedientes</span><div class="ev-business-session"><span class="ev-business-identity"><small>Administrador</small>{account.email}</span><button data-bn-action="back" type="button" class="border rounded-lg px-3 py-2" onclick={onExit}>Volver a Bonaire</button><button data-bn-action="back" type="button" class="border rounded-lg px-3 py-2" onclick={onLogout}>Cerrar sesión</button></div></header>
 <main class="max-w-[1540px] mx-auto p-4 sm:p-8 space-y-4">
 <div class="ev-business-title"><p>ENERGÍA VITAL · INGENIERÍA</p><h1 class="text-2xl font-bold">Expedientes</h1><p class="text-sm">Consulta rápida de solo lectura. No se descargan adjuntos ni se abre la edición hasta que lo solicites.</p></div>
 <div class="flex flex-wrap gap-2"><button type="button" class="bg-teal-800 text-white rounded-lg px-4 py-2" disabled={busy} onclick={onOpen}>Abrir editor completo</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={refresh}>Actualizar directorio</button></div>
 <p class="text-xs text-slate-600">El editor completo todavía recupera todos los datos y adjuntos para guardar con seguridad. El directorio no modifica expedientes.</p>
 {#if busy}<p role="status">Consultando estructura sin adjuntos…</p>{:else if error}<p role="alert" class="bg-amber-50 p-3 rounded-lg">{error}</p>{:else if loaded}
 <form class="flex flex-wrap gap-2" onsubmit={e=>{e.preventDefault();query=search;offset=0;selected=null;projectOffset=0}}><input aria-label="Buscar expediente" class="min-w-0 flex-1 border rounded-lg p-2" bind:value={search} placeholder="Nombre, tipo o referencia"/><button type="submit" class="border rounded-lg px-3">Buscar</button></form>
 <p role="status" class="text-sm">{result.total} expedientes · {result.total?offset+1:0}–{Math.min(offset+result.items.length,result.total)}</p>
 <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{#each result.items as r (r.id)}<article class="bg-white border rounded-xl p-3 min-w-0 break-words"><h2 class="font-bold">{r.name}</h2><p class="text-sm">{r.type||'Sin tipo'} · {r.projects.length} proyectos</p><button type="button" class="border rounded-lg px-3 py-2 mt-2" onclick={()=>{selected=r;projectOffset=0}}>Consultar proyectos</button></article>{/each}</div>
 <div class="flex gap-2"><button type="button" class="border rounded-lg px-3 py-2" disabled={offset===0} onclick={()=>{offset=Math.max(0,offset-50);selected=null}}>Anterior</button><button type="button" class="border rounded-lg px-3 py-2" disabled={offset+50>=result.total} onclick={()=>{offset+=50;selected=null}}>Siguiente</button></div>
 {#if selected}<section class="bg-white border rounded-xl p-4 space-y-2" aria-label="Proyectos del expediente"><h2 class="font-bold">{selected.name}</h2>{#each selected.projects.slice(projectOffset,projectOffset+50) as p (p.id)}<p class="border-t pt-2 break-words">{p.name} · {p.status||'Sin estado'}</p>{/each}{#if !selected.projects.length}<p>Sin proyectos.</p>{/if}<div class="flex gap-2"><button type="button" class="border rounded-lg px-3 py-2" disabled={!projectOffset} onclick={()=>projectOffset=Math.max(0,projectOffset-50)}>Anterior proyecto</button><button type="button" class="border rounded-lg px-3 py-2" disabled={projectOffset+50>=selected.projects.length} onclick={()=>projectOffset+=50}>Más proyectos</button></div></section>{/if}
 {/if}
 </main>
</section>
