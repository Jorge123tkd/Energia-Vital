<script lang="ts">
 import {onMount} from 'svelte';
 import {specialistApi,professionalRoles,workLabels,type ProfessionalRole,taskStates} from '../lib/specialists';
 import Pagination from './Pagination.svelte';
 type Member={id:string;display_name:string;email:string;role:ProfessionalRole};
 type Work={id:string;title:string;brief:string;due_date:string|null;status:string;result:string;updated_at:string;request_title?:string;request_description?:string;request_status?:string;draft_product_id?:string};
 const tokenKey='bonaire_specialist_session';
 let token=$state(''),user=$state<Member|null>(null),email=$state(''),password=$state(''),error=$state(''),busy=$state(false),loading=$state(true);
 let work=$state<Work[]>([]),calendar=$state<any>(null),page=$state(1),view=$state<'work'|'calendar'|'catalog'>('work');
 let categories=$state<{id:string;name:string}[]>([]),productName=$state(''),productCategory=$state(''),productDescription=$state(''),productPrice=$state<number|undefined>(undefined),success=$state('');
 const dateFmt=new Intl.DateTimeFormat('es-CU',{timeZone:'America/Havana',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
 const currentMonth=()=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'America/Havana'}).format(new Date());
 let changePassword=$state(false),oldPassword=$state(''),newPassword=$state('');
 let month=$state(currentMonth()),editing=$state<Work|null>(null),draft=$state('');
 function clear(){changePassword=false;oldPassword='';newPassword='';success='';view='work';categories=[];sessionStorage.removeItem(tokenKey);token='';user=null;work=[];calendar=null;editing=null;draft='';}
 function failure(e:unknown){error=(e as Error).message;if((e as {status?:number}).status===401)clear()}
 async function refresh(){
   const res=await specialistApi(token,'/workspace/work');work=res.items||[];page=Math.min(page,Math.max(1,Math.ceil(work.length/8)));
 }
 async function loadCalendar(){
   const result=await specialistApi(token,'/workspace/calendar?month='+encodeURIComponent(month));calendar=result;
 }
 async function restore(){
   loading=true;error='';
   try{if(token){const res=await specialistApi(token,'/workspace/me');user=res.user;await refresh()}}catch(e){failure(e)}finally{loading=false}
 }
 onMount(()=>{token=sessionStorage.getItem(tokenKey)||'';void restore()});
 async function login(e:SubmitEvent){
   e.preventDefault();if(busy)return;busy=true;error='';
   try{const res=await specialistApi('','/login','POST',{email:email.trim(),password});token=res.token;sessionStorage.setItem(tokenKey,token);password='';user=res.user;await refresh()}
   catch(e){failure(e)}finally{busy=false}
 }
 async function updatePassword(e:SubmitEvent){e.preventDefault();if(busy)return;busy=true;error='';try{await specialistApi(token,'/workspace/password','POST',{current_password:oldPassword,new_password:newPassword});clear();success='Contraseña actualizada. Inicia sesión nuevamente.'}catch(e){failure(e)}finally{busy=false}}
 async function logout(){
   busy=true;error='';try{await specialistApi(token,'/workspace/logout');clear()}catch(e){failure(e)}finally{busy=false}
 }
 async function reload(){
   busy=true;error='';try{if(view==='work')await refresh();else if(view==='calendar')await loadCalendar();else categories=(await specialistApi(token,'/workspace/catalog/categories')).categories||[]}catch(e){failure(e)}finally{busy=false}
 }
 async function switchView(next:'work'|'calendar'|'catalog'){if(busy)return;view=next;editing=null;await reload()}
 async function save(status:'in_progress'|'submitted'){
  if(!editing||busy)return;busy=true;error='';
  try{await specialistApi(token,'/workspace/work/'+encodeURIComponent(editing.id),'PATCH',{status,result:draft,version:editing.updated_at});editing=null;draft='';await refresh()}
  catch(e){failure(e)}finally{busy=false}
 }
 async function createDraft(e:SubmitEvent){
  e.preventDefault();if(busy)return;busy=true;error='';success='';
  try{await specialistApi(token,'/workspace/catalog/drafts','POST',{name:productName,category_id:productCategory,description:productDescription,price:productPrice??null});productName='';productCategory='';productDescription='';productPrice=undefined;success='Producto guardado sin publicar. El administrador debe revisarlo.'}
  catch(e){failure(e)}finally{busy=false}
 }
 function format(v:string){const d=new Date(v);return Number.isFinite(d.getTime())?dateFmt.format(d):v}
</script>
<div class="min-h-screen bg-slate-50 p-4 sm:p-8 text-slate-900">
 <header class="max-w-6xl mx-auto flex justify-between items-center gap-3 mb-6">
  <a href="/admin" class="font-extrabold text-xl text-teal-900">Bonaire <span class="text-sm font-semibold text-slate-500">Equipo</span></a>
  {#if user}<div class="flex flex-wrap justify-end gap-2"><button class="secondary" disabled={busy} onclick={()=>{error='';changePassword=true}}>Contraseña</button><button class="secondary" disabled={busy} onclick={logout}>Cerrar sesión</button></div>{:else}<a class="text-sm font-semibold text-teal-800" href="/admin">Administración</a>{/if}
 </header>
 <main class="max-w-6xl mx-auto">
  {#if success}<p role="status" class="rounded-xl bg-teal-50 p-3 mb-4 text-teal-900">{success}</p>{/if}
  {#if error}<p role="alert" class="rounded-xl bg-red-50 border border-red-200 p-3 mb-4 text-red-800">{error}</p>{/if}
  {#if loading}<p role="status">Comprobando sesión…</p>
  {:else if !user}
   <form class="max-w-md mx-auto rounded-3xl bg-white border p-6 sm:p-9 space-y-5 shadow-sm" onsubmit={login}>
    <h1 class="text-2xl font-bold">Acceso profesional</h1>
    <p class="text-sm text-slate-500">Gestores, marketing, diseño, ingeniería y operarios.</p>
    <label class="block font-semibold text-sm">Correo de trabajo<input class="field" type="email" autocomplete="username" required bind:value={email}/></label>
    <label class="block font-semibold text-sm">Contraseña<input class="field" type="password" autocomplete="current-password" required bind:value={password}/></label>
    <button class="primary w-full" disabled={busy}>{busy?'Entrando…':'Iniciar sesión'}</button>
   </form>
  {:else}
   <div class="flex flex-wrap justify-between gap-4 items-center mb-5"><div><h1 class="text-2xl font-bold">{user.display_name}</h1><p class="text-sm text-slate-600">{professionalRoles[user.role]} · {workLabels[user.role]}</p></div><button class="secondary" disabled={busy} onclick={reload}>Actualizar</button></div>
   <nav class="flex gap-2 border-b pb-3 mb-5" aria-label="Área de trabajo">
    <button class={view==='work'?'primary':'secondary'} disabled={busy} onclick={()=>switchView('work')}>Mis tareas</button>
    <button class={view==='calendar'?'primary':'secondary'} disabled={busy} onclick={()=>switchView('calendar')}>Calendario</button>
    {#if user.role==='marketing'}<button class={view==='catalog'?'primary':'secondary'} disabled={busy} onclick={()=>switchView('catalog')}>Productos</button>{/if}
   </nav>
   {#if view==='work'}
    {#if !work.length}<p class="bg-white border rounded-xl p-5 text-slate-500">No tienes tareas asignadas.</p>{/if}
    <div class="grid gap-3 sm:grid-cols-2">
    {#each work.slice((page-1)*8,page*8) as item (item.id)}
     <article class="rounded-2xl border bg-white p-4 space-y-3 min-w-0">
      <div class="flex justify-between gap-2"><h2 class="font-bold break-words">{item.title}</h2><span class="text-xs font-semibold text-teal-800">{taskStates[item.status]}</span></div>
      {#if item.due_date}<p class="text-sm text-slate-500">Entrega: {item.due_date}</p>{/if}
      <p class="text-sm whitespace-pre-wrap break-words">{item.brief}</p>
      {#if item.request_title}<div class="rounded-lg bg-slate-50 p-3 text-sm"><strong>Solicitud asignada: {item.request_title}</strong><p class="whitespace-pre-wrap break-words">{item.request_description||''}</p></div>{/if}
      {#if item.result}<p class="text-sm border-t pt-2 whitespace-pre-wrap break-words">{item.result}</p>{/if}
      {#if ['pending','in_progress'].includes(item.status)}<button class="secondary" onclick={()=>{editing=item;draft=item.result}}>Trabajar en tarea</button>{/if}
     </article>
    {/each}
    </div>
    <Pagination {page} total={work.length} perPage={8} label="tareas" onPage={n=>page=n}/>
   {:else if view==='catalog'&&user.role==='marketing'}
    <form class="max-w-xl rounded-2xl border bg-white p-5 space-y-4" onsubmit={createDraft}>
     <h2 class="font-bold text-lg">Nuevo producto</h2>
     <label class="block text-sm font-semibold">Nombre<input class="field" required maxlength="150" bind:value={productName}/></label>
     <label class="block text-sm font-semibold">Categoría<select aria-label="Categoría" class="field" required bind:value={productCategory}><option value="">Seleccionar</option>{#each categories as c}<option value={c.id}>{c.name}</option>{/each}</select></label>
     <label class="block text-sm font-semibold">Descripción<textarea class="field" required maxlength="4000" bind:value={productDescription}></textarea></label>
     <label class="block text-sm font-semibold">Precio propuesto (USD, opcional)<input type="number" class="field" min="0" max="100000000" step="0.01" bind:value={productPrice}/></label>
     <button disabled={busy} class="primary">Guardar borrador de producto</button>
    </form>
   {:else}
    <label class="block font-semibold text-sm mb-4">Mes de trabajo<input class="field max-w-xs" type="month" bind:value={month} onchange={reload}/></label>
    {#if calendar}
     <p class="text-xs text-slate-500 mb-3">Hora de Cuba. Las citas y solicitudes generales no revelan datos de clientes.</p>
     {#if calendar.truncated}<p role="status" class="text-sm text-amber-900">Este mes tiene más registros de los que se muestran.</p>{/if}
     <div class="grid gap-3 lg:grid-cols-3">
      <section class="bg-white border rounded-xl p-4"><h2 class="font-bold mb-3">Citas ({calendar.appointments.length})</h2>{#each calendar.appointments as a}<p class="text-sm border-t py-2">{format(a.starts_at)} · {a.status==='confirmed'?'Confirmada':a.status==='pending'?'Pendiente':a.status==='completed'?'Completada':'En curso'}</p>{:else}<p class="text-sm text-slate-500">Sin citas.</p>{/each}</section>
      <section class="bg-white border rounded-xl p-4"><h2 class="font-bold mb-3">Solicitudes con fecha ({calendar.requests.length})</h2>{#each calendar.requests as r}<p class="text-sm border-t py-2">{r.preferred_date} · {r.status==='completed'?'Completada':r.status==='scheduled'?'Programada':r.status==='approved'?'Aprobada':r.status==='quoted'?'Presupuestada':'Pendiente'}</p>{:else}<p class="text-sm text-slate-500">Sin solicitudes fechadas.</p>{/each}</section>
      <section class="bg-white border rounded-xl p-4"><h2 class="font-bold mb-3">Mis entregas ({calendar.tasks.length})</h2>{#each calendar.tasks as t}<p class="text-sm border-t py-2 break-words">{t.due_date} · {t.title} · {taskStates[t.status]}</p>{:else}<p class="text-sm text-slate-500">Sin entregas.</p>{/each}</section>
     </div>
    {/if}
   {/if}
  {/if}
 </main>
</div>
{#if changePassword}
 <div class="fixed inset-0 z-[200] bg-slate-900/70 flex items-center justify-center p-4">
  <dialog open aria-label="Cambiar contraseña" class="relative m-0 max-w-md w-full bg-white rounded-2xl p-5">
   <form class="space-y-4" onsubmit={updatePassword}><h2 class="font-bold text-xl">Cambiar contraseña</h2>
   <label class="block font-semibold text-sm">Contraseña actual<input class="field" required type="password" autocomplete="current-password" bind:value={oldPassword}/></label>
   <label class="block font-semibold text-sm">Nueva contraseña<input class="field" required minlength="12" maxlength="128" type="password" autocomplete="new-password" bind:value={newPassword}/></label>
   {#if error}<p role="alert" class="text-red-800">{error}</p>{/if}
   <div class="flex gap-2"><button type="button" class="secondary" disabled={busy} onclick={()=>{changePassword=false;oldPassword='';newPassword=''}}>Cancelar</button><button class="primary" disabled={busy}>Cambiar y cerrar sesiones</button></div></form>
  </dialog>
 </div>
{/if}
{#if editing}
 <div class="fixed inset-0 z-[200] bg-slate-900/70 p-4 flex items-center justify-center">
  <dialog open class="relative m-0 w-full max-w-xl p-6 rounded-2xl bg-white space-y-4" aria-label="Entregable de trabajo">
   <h2 class="font-bold text-lg">{editing.title}</h2><p class="text-sm whitespace-pre-wrap">{editing.brief}</p>
   <label class="block text-sm font-semibold">Avance o entregable<textarea class="field min-h-36" maxlength="8000" bind:value={draft}></textarea></label>
   <p class="text-xs text-slate-500">La entrega queda pendiente de revisión. No modifica ni publica registros comerciales o técnicos.</p>
   {#if error}<p role="alert" class="text-red-800 bg-red-50 p-2 rounded">{error}</p>{/if}
   <div class="flex flex-wrap gap-2"><button class="secondary" disabled={busy} onclick={()=>editing=null}>Cancelar</button><button class="secondary" disabled={busy} onclick={()=>save('in_progress')}>Guardar avance</button><button class="primary" disabled={busy||!draft.trim()} onclick={()=>save('submitted')}>Entregar</button></div>
  </dialog>
 </div>
{/if}
<style>
 .field{display:block;width:100%;margin-top:.45rem;padding:.7rem;border:1px solid #cbd5e1;border-radius:.75rem;background:white;font-weight:400}
 .primary,.secondary{padding:.65rem 1rem;border-radius:.75rem;font-weight:600;font-size:.875rem}
 .primary{background:#0f766e;color:white}.secondary{border:1px solid #cbd5e1;background:white;color:#115e59}button:disabled{opacity:.5}
</style>
