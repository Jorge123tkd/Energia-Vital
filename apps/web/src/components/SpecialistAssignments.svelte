<script lang="ts">
 import {onMount} from 'svelte';
 import {specialistApi,workLabels,professionalRoles,taskStates,type ProfessionalRole} from '../lib/specialists';
 import Pagination from './Pagination.svelte';
 let {token,member,onClose}:{token:string;member:{id:string;display_name:string;role:ProfessionalRole;is_active:number};onClose:()=>void}=$props();
 let tasks=$state<any[]>([]),title=$state(''),brief=$state(''),due=$state(''),requestId=$state(''),busy=$state(false),error=$state(''),page=$state(1);
 const endpoint=()=>'/admin/users/'+encodeURIComponent(member.id)+'/work';
 async function refresh(){tasks=(await specialistApi(token,endpoint())).items||[];page=Math.min(page,Math.max(1,Math.ceil(tasks.length/5)))}
 onMount(()=>{busy=true;refresh().catch(e=>error=e.message).finally(()=>busy=false)});
 async function create(e:SubmitEvent){e.preventDefault();if(busy)return;busy=true;error='';try{await specialistApi(token,endpoint(),'POST',{title,brief,due_date:due,request_id:requestId});title='';brief='';due='';requestId='';page=1;await refresh()}catch(e){error=(e as Error).message}finally{busy=false}}
 async function review(id:string){busy=true;error='';try{await specialistApi(token,'/admin/work/'+encodeURIComponent(id)+'/review','POST');await refresh()}catch(e){error=(e as Error).message}finally{busy=false}}
</script>
<div class="fixed inset-0 z-[190] bg-slate-950/70 flex items-center justify-center p-4">
 <dialog open aria-label="Tareas del profesional" class="relative m-0 bg-white w-full max-w-3xl max-h-[92vh] overflow-auto rounded-3xl p-5 space-y-4">
  <header class="flex justify-between gap-3"><div><h2 class="font-bold text-xl">{member.display_name}</h2><p class="text-sm text-slate-600">{professionalRoles[member.role]} · {workLabels[member.role]}</p></div><button type="button" class="rounded-lg bg-slate-100 px-3 py-1" onclick={onClose}>Cerrar</button></header>
  {#if error}<p role="alert" class="bg-red-50 rounded-lg text-red-800 p-3">{error}</p>{/if}
  {#if member.is_active}
  <form class="rounded-xl bg-slate-50 border p-3 space-y-3" onsubmit={create}>
   <h3 class="font-bold">Asignar tarea</h3>
   <label class="block text-sm font-semibold">Título<input class="field" required maxlength="160" bind:value={title}/></label>
   <label class="block text-sm font-semibold">Indicaciones<textarea class="field" maxlength="4000" bind:value={brief}></textarea></label>
   <label class="block text-sm font-semibold">Fecha de entrega (opcional)<input type="date" class="field max-w-xs" bind:value={due}/></label>
   {#if member.role==='manager'}<label class="block text-sm font-semibold">ID de solicitud asignada (opcional)<input class="field" maxlength="128" bind:value={requestId}/></label>{/if}
   <button class="bg-teal-700 text-white rounded-xl px-4 py-2 font-semibold" disabled={busy}>Asignar</button>
  </form>
  {/if}
  <h3 class="font-bold">Tareas y entregas</h3>
  {#each tasks.slice((page-1)*5,page*5) as t (t.id)}
   <article class="border rounded-xl p-3 space-y-2 min-w-0"><div class="flex justify-between gap-3"><strong class="break-words">{t.title}</strong><span class="text-sm text-teal-800">{taskStates[t.status]}</span></div>
    <p class="text-xs text-slate-500">{t.due_date||'Sin fecha'}{#if t.request_id} · Solicitud {t.request_id}{/if}{#if t.draft_product_id} · Producto sin publicar {t.draft_product_id}{/if}</p><p class="text-sm whitespace-pre-wrap break-words">{t.brief}</p>
    {#if t.result}<p class="text-sm bg-slate-50 rounded p-2 whitespace-pre-wrap break-words">{t.result}</p>{/if}
    {#if t.draft_product_id}<a class="text-sm font-semibold text-teal-800 underline" href="/admin/productos">Revisar catálogo en administración</a>{/if}
    {#if t.status==='submitted'}<button class="rounded-lg border px-3 py-2 text-sm font-semibold text-teal-800" type="button" disabled={busy} onclick={()=>review(t.id)}>Marcar revisada</button>{/if}
   </article>
  {:else}<p class="text-sm text-slate-500">Todavía no hay tareas.</p>{/each}
  <Pagination {page} total={tasks.length} perPage={5} label="tareas" onPage={n=>page=n}/>
 </dialog>
</div>
<style>.field{display:block;width:100%;border:1px solid #cbd5e1;border-radius:.7rem;padding:.6rem;margin-top:.35rem;background:white;font-weight:400}</style>
