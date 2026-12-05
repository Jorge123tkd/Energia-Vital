<script lang="ts">
 import {onMount} from 'svelte';
 import '../lib/studio-visual.css';
 import {apiRequest,ADMIN_TOKEN_KEY} from '../lib/api';
 import {fields,dossierPath,indexPath,validatePage,validateDossier,updateSite,attachmentRefs,loadAttachment,prepareWrite,confirmedWrite} from '../lib/studio-v2-editor.js';
 let {token,account,onExit,onLogout}:{token:string;account:{email:string;role:string};onExit:()=>void;onLogout:()=>Promise<void>}=$props();
 type Row={id:string;name:string;type:string;archived:number;projectCount:number};
 let rows=$state.raw<Row[]>([]),generation=$state(''),cursor=$state(''),next=$state<string|null>(null),previous=$state<string[]>([]),search=$state(''),query=$state(''),busy=$state(false),error=$state(''),notice=$state(''),denied=$state(false);
 let selected=$state<Row|null>(null),snapshot=$state.raw<any>(null),revision=$state(''),projectId=$state(''),siteId=$state(''),dirty=$state(false),pending=$state.raw<any>(null),conflict=$state(false);
 let active=true;
 let project=$derived(snapshot?.projects?.find((p:any)=>p.id===projectId));
 let site=$derived(project?.sites?.find((s:any)=>s.id===siteId));
 let refs=$derived(project?attachmentRefs(project):[]);
 function verify(){if(!active||account.role!=='admin'||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambiada.'),{status:401})}
 async function request(path:string,method='GET',payload?:unknown){verify();const result=await apiRequest(path,{method,headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(30000),...(payload===undefined?{}:{body:JSON.stringify(payload)})});verify();return result}
 function clearEditor(){selected=null;snapshot=null;revision='';projectId='';siteId='';dirty=false;pending=null;conflict=false}
 function report(e:unknown){if(!active)return;const err=e as Error&{status?:number};if([401,403].includes(err.status||0)){clearEditor();rows=[];generation='';cursor='';next=null;previous=[];denied=true;}error=err.message||'Operación no confirmada.'}
 async function page(after='',expected='',q=query,back:string[]=[]){
  if(busy||selected)return;busy=true;error='';notice='';rows=[];next=null;
  try{const r=validatePage(await request(indexPath({after,generation:expected,q})),{generation:expected});rows=r.items;generation=r.generation;cursor=after;next=r.next;previous=back;query=q;denied=false}
  catch(e){report(e)}
  finally{if(active)busy=false}
 }
 async function open(row:Row){
  if(busy||denied)return;busy=true;error='';notice='';clearEditor();
  try{const r=validateDossier(await request(dossierPath(row.id,generation)),row.id,generation);selected=row;snapshot=r.snapshot;revision=r.revision;projectId=snapshot.projects[0]?.id||'';siteId=snapshot.projects[0]?.sites[0]?.id||'';attachmentRefs(snapshot)}
  catch(e){clearEditor();report(e)}
  finally{if(active)busy=false}
 }
 function change(key:string,value:string){if(busy||pending||conflict||!snapshot)return;try{snapshot=updateSite(snapshot,projectId,siteId,key,value);dirty=true;error='';notice=''}catch(e){report(e)}}
 async function save(){
  if(busy||!selected||!dirty||conflict)return;busy=true;error='';notice='';
  try{if(!pending)pending=prepareWrite(snapshot,revision);const result=confirmedWrite(await request(dossierPath(selected.id,generation),'PUT',pending),pending);revision=result.revision;pending=null;dirty=false;conflict=result.conflict;notice=conflict?'Guardado confirmado, pero existe una revisión posterior. Vuelve a consultar antes de editar.':'Expediente guardado correctamente.'}
  catch(e){const err=e as Error&{status?:number};if(err.status===409){conflict=true;pending=null;}else if([400,413,422].includes(err.status||0)){pending=null;}report(e)}
  finally{if(active)busy=false}
 }
 function download(name:string,blob:Blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 async function asset(h:string){if(busy||!snapshot)return;busy=true;error='';try{const data=await loadAttachment(snapshot,h,path=>request(path));if(typeof data!=='string')throw Error('Adjunto inválido');const raw=atob(data.slice(data.indexOf(',')+1));download('adjunto-'+h.slice(0,12)+'.bin',new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:'application/octet-stream'}));notice='Adjunto verificado y descargado.'}catch(e){report(e)}finally{if(active)busy=false}}
 function leave(action:()=>void){if(busy||dirty||pending){error='Hay cambios pendientes. Guarda o conserva una copia antes de salir.';return}action()}
 function discard(){if(busy||!selected)return;if((dirty||pending)&&!window.confirm('¿Salir del expediente sin confirmar los cambios? Conserva primero una copia privada.'))return;clearEditor();error='';notice=''}
 function backup(){if(!snapshot||busy)return;try{verify();download('expediente-v2-'+selected?.id+'.json',new Blob([JSON.stringify({generation,revision,snapshot,pending},null,2)],{type:'application/json'}));notice='Copia de datos y referencias descargada; no incluye archivos adjuntos.'}catch(e){report(e)}}
 onMount(()=>{const guard=(e:BeforeUnloadEvent)=>{if(dirty||pending||busy){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',guard);void page();return()=>{active=false;window.removeEventListener('beforeunload',guard);clearEditor()}});
</script>
<section class="ev-studio-business h-full min-h-screen overflow-auto" aria-label="Editor selectivo V2">
 <header class="ev-business-header-common sticky top-0 z-10 px-4 sm:px-6 py-3"><span class="ev-business-context"><img src="/studio-engineering/favicon.svg" alt=""/>Studio / Expedientes V2</span><div class="ev-business-session"><span class="ev-business-identity"><small>Administrador · QA</small>{account.email}</span><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={()=>leave(onExit)}>Volver a Bonaire</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={()=>leave(()=>void onLogout())}>Cerrar sesión</button></div></header>
 <main class="max-w-[1540px] mx-auto p-4 sm:p-8 space-y-4">
 <div class="ev-business-title"><p>ENERGÍA VITAL · INGENIERÍA</p><h1 class="text-2xl font-bold">{selected?selected.name:'Expedientes V2'}</h1><p class="text-sm">Piloto de edición técnica selectiva. No modifica la biblioteca, los metadatos del índice ni el espacio global.</p></div>
 {#if error}<p role="alert" class="bg-amber-50 p-3 rounded-lg break-words">{error}</p>{/if}
 {#if notice}<p role="status" class="bg-teal-50 p-3 rounded-lg">{notice}</p>{/if}
 {#if busy}<p role="status">Consultando o guardando expediente…</p>{/if}
 {#if !selected}
 <form class="flex flex-wrap gap-2" onsubmit={e=>{e.preventDefault();void page('','',search,[])}}><input aria-label="Buscar expediente V2" maxlength="80" class="min-w-0 flex-1 border rounded-lg p-2" bind:value={search} disabled={busy}/><button class="border rounded-lg px-3 py-2" type="submit" disabled={busy}>Buscar</button><button class="border rounded-lg px-3 py-2" type="button" disabled={busy} onclick={()=>page('','',query,[])}>Actualizar directorio</button></form>
 <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{#each rows as r (r.id)}<article class="bg-white border rounded-xl p-3 min-w-0 break-words"><h2 class="font-bold">{r.name}</h2><p>{r.type} · {r.projectCount} proyectos</p><button class="border rounded-lg px-3 py-2 mt-2" type="button" disabled={busy||denied} onclick={()=>open(r)}>Abrir expediente</button></article>{/each}</div>
 {#if !rows.length&&!busy&&!error}<p>No hay expedientes en esta página.</p>{/if}
 <div class="flex gap-2"><button type="button" class="border rounded-lg px-3 py-2" disabled={busy||!previous.length} onclick={()=>page(previous.at(-1)||'',generation,query,previous.slice(0,-1))}>Anterior</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy||!next} onclick={()=>next&&page(next,generation,query,[...previous,cursor])}>Siguiente</button></div>
 {:else}
 <div class="flex flex-wrap gap-2 items-center"><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={discard}>Volver al directorio</button><button type="button" class="bg-teal-800 text-white rounded-lg px-3 py-2" disabled={busy||!dirty||conflict} onclick={save}>{pending?'Reintentar mismo guardado':'Guardar expediente'}</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={backup}>Descargar copia de datos</button><span class="text-sm">{conflict?'Conflicto · volver a consultar':pending?'Guardado sin confirmar':dirty?'Cambios pendientes':'Revisión confirmada: '+revision}</span></div>
 <section class="bg-white border rounded-xl p-4 space-y-3"><div class="grid gap-3 sm:grid-cols-2"><label>Proyecto<select aria-label="Proyecto V2" class="block w-full border rounded p-2" value={projectId} disabled={busy||!!pending} onchange={e=>{projectId=e.currentTarget.value;siteId=snapshot.projects.find((p:any)=>p.id===projectId)?.sites[0]?.id||''}}>{#each snapshot.projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label><label>Instalación<select aria-label="Instalación V2" class="block w-full border rounded p-2" bind:value={siteId} disabled={busy||!!pending}>{#each project?.sites||[] as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select></label></div>
 {#if site}<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{#each Object.entries(fields) as [key,rule]}<label class="text-sm font-semibold">{rule.label}<input aria-label={rule.label} type="number" min={rule.min} max={rule.max} step={rule.integer?1:'any'} value={site[key]??''} disabled={busy||!!pending||conflict} class="block w-full border rounded-lg p-2" onchange={e=>change(key,e.currentTarget.value)}/></label>{/each}</div>{:else}<p>No hay instalaciones disponibles.</p>{/if}</section>
 <section class="bg-white border rounded-xl p-4 space-y-2"><h2 class="font-bold">Adjuntos del proyecto · {refs.length}</h2><p class="text-sm">Se descargan solamente al solicitarlos; se verifica su integridad antes de guardarlos.</p>{#each refs as h (h)}<div class="flex flex-wrap gap-2 items-center"><span class="text-sm break-all">{h.slice(0,16)}…</span><button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={()=>asset(h)}>Descargar adjunto</button></div>{/each}</section>
 {/if}
 </main>
</section>
