<script lang="ts">
 import {askEditor as bnDecision} from '../lib/proview/dialog.js';
 const confirmAction=(message:string)=>bnDecision(message,{titleText:'Bonaire',accept:'Confirmar'});
  import { onMount } from 'svelte';
  import { api } from '../lib/api';
  import Pagination from './Pagination.svelte';
  import {specialistApi,isProfessional,professionalRoles,teamRoles,type TeamRole,taskStates,workLabels} from '../lib/specialists';
  import SpecialistAssignments from './SpecialistAssignments.svelte';
  let { token, ownId, initialCustomer = '' }: { token: string; ownId: string; initialCustomer?: string } = $props();
  let users: any[] = $state([]);
  let page = $state(1);
  const perPage = 10;
  let pageCount = $derived(Math.max(1, Math.ceil(users.length / perPage)));
  let pageRows = $derived(users.slice((Math.min(page,pageCount)-1)*perPage,Math.min(page,pageCount)*perPage));
  let loading = $state(false);
  let busy = $state(false);
  let error = $state('');
  let success = $state('');
  let showCreate = $state(false),fromCustomer=$state(false),customerId=$state(''),customerQuery=$state(''),customerRows=$state<any[]>([]),customerPage=$state(1),customerTotal=$state(0),customerBusy=$state(false);
  async function findCustomers(p=1){customerBusy=true;try{const res=await api.adminCustomers(token,customerQuery,p,10);customerRows=res.customers||[];customerTotal=res.total||0;customerPage=p}catch(e){error=(e as Error).message}finally{customerBusy=false}}
  function openCreate(){showCreate=true;fromCustomer=false;customerId='';customerQuery='';error=''}
  let email = $state('');
  let password = $state('');
  let role = $state<TeamRole>('operator');
  let displayName=$state(''),professionalReady=$state(false),professionalError=$state(''),assigning=$state<any>(null);
  async function refresh() {
    loading = true;
    try { users = (await api.listStaff(token)).users || [];
      try{const result=await specialistApi(token,'/admin/users');users=[...users,...(result.users||[])];professionalReady=true;professionalError=''}catch(e){professionalReady=false;professionalError='No se pudo cargar el personal profesional. '+(e as Error).message;} }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudo obtener el personal'; }
    finally { loading = false; }
  }
  onMount(() => { void refresh(); if(initialCustomer){showCreate=true;fromCustomer=true;customerId=initialCustomer;customerQuery=initialCustomer;void findCustomers()} });
  async function create(e: SubmitEvent) {
    e.preventDefault(); if (busy) return;
    error = ''; success = ''; busy = true;
    try {
      if(fromCustomer&&!customerId)throw Error('Selecciona un cliente.');
      if(!await confirmAction('¿Crear acceso de '+teamRoles[role]+'? El cliente conservará su cuenta independiente.'))return;
      const identity=fromCustomer?{customerId}:{email:email.trim().toLowerCase()};
      if(isProfessional(role))await specialistApi(token,'/admin/users','POST',{...identity,display_name:displayName.trim(),password,role});
      else await api.createStaff(token, { ...identity, password, role });
      password = ''; email = ''; displayName=''; role = 'operator'; showCreate = false;
      success = 'Cuenta creada. Comparte sus credenciales por un canal privado; recomendamos cambiarlas al acceder.';
      await refresh();
    } catch (e) { error = e instanceof Error ? e.message : 'No se pudo crear la cuenta'; }
    finally { busy = false; }
  }
  async function change(u: any, nextRole: TeamRole | null, nextActive: boolean | null) {
    if (busy) return;
    const description = nextRole ? 'cambiar el rol de ' + u.email : nextActive ? 'reactivar ' + u.email : 'desactivar ' + u.email;
    if (!await confirmAction('¿Confirmas ' + description + '? Se cerrarán sus sesiones existentes.')) return;
    error = ''; success = ''; busy = true;
    try {
      if(isProfessional(u.role))await specialistApi(token,'/admin/users/'+encodeURIComponent(u.id),'PATCH',nextRole?{role:nextRole}:{is_active:Boolean(nextActive)});
      else {
        if(nextRole&&isProfessional(nextRole))throw Error('El cambio entre tipos de acceso requiere revisión administrativa.');
        await api.updateStaff(token, u.id, nextRole ? { role: nextRole } : { is_active: Boolean(nextActive) });
      }
      success = 'Permisos actualizados. Las sesiones anteriores se han cerrado.';
      await refresh();
    } catch (e) { error = e instanceof Error ? e.message : 'No se pudieron cambiar los permisos'; }
    finally { busy = false; }
  }
</script>
<section class="space-y-5 max-w-7xl mx-auto w-full">
  <header class="flex flex-wrap items-center justify-between gap-3">
    <div><h2 class="text-2xl font-extrabold text-slate-900">Equipo y permisos</h2>
      <p class="text-sm text-slate-500 mt-1">Gestiona los accesos del personal, sus cargos y tareas.</p></div>
    <button onclick={openCreate} class="px-4 py-3 bg-teal-700 text-white rounded-xl font-semibold">+ Crear miembro</button>
  </header>
  <div class="rounded-xl bg-teal-50 border border-teal-100 text-teal-950 text-sm p-4">
    <strong>Permisos:</strong> el administrador configura la empresa, los clientes y el personal. El moderador revisa solicitudes y citas, pero no puede gestionar roles, eliminar clientes ni modificar el sitio.
    Los cargos profesionales tienen agenda compartida sin datos personales y tareas asignadas según su especialidad. No reciben privilegios de administración. Puedes contratar un cliente conservando su cuenta de comprador. <a href="/admin/equipo" class="font-bold underline">Acceso profesional</a>.
  </div>
  {#if professionalError}<p role="status" class="rounded-xl bg-amber-50 p-3 text-amber-900">{professionalError}</p>{/if}
  {#if error}<p role="alert" class="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl">{error}</p>{/if}
  {#if success}<p role="status" class="bg-emerald-50 text-emerald-800 p-4 rounded-xl">{success}</p>{/if}
  {#if loading}<p class="text-slate-500 text-sm">Cargando miembros…</p>{/if}
  <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
    {#each pageRows as u (u.id)}
      <article class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3 min-w-0">
        <p class="text-sm font-bold text-slate-900 break-all">{u.display_name||u.email}</p>{#if u.display_name&&u.display_name!==u.email}<p class="text-xs break-all">{u.email}</p>{/if}{#if u.customer_id}<p class="text-xs text-slate-500">Cliente vinculado: {u.customer_name||u.customer_id}</p>{/if}
        <div class="flex gap-2 items-center justify-between">
          <span class="text-xs font-semibold px-2 py-1 rounded-full {u.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}">{u.is_active ? 'Activo' : 'Inactivo'}</span>
          <span class="text-xs text-slate-600">{teamRoles[u.role as TeamRole]||u.role}</span>
        </div>
        <label class="block text-xs font-semibold text-slate-600">Rol
          <select class="block mt-1 w-full rounded-lg border border-slate-300 p-2 bg-white" value={u.role} disabled={busy || u.id === ownId}
            onchange={e => change(u, e.currentTarget.value as TeamRole, null)}>
            {#if isProfessional(u.role)}{#each Object.entries(professionalRoles) as [key,label]}<option value={key}>{label}</option>{/each}{:else}<option value="operator">Moderador</option><option value="admin">Administrador</option>{/if}
          </select>
        </label>
        <button type="button" disabled={busy || u.id === ownId}
          class="w-full border rounded-xl px-3 py-2 text-sm font-semibold {u.is_active ? 'border-red-200 text-red-700' : 'border-teal-200 text-teal-800'} disabled:opacity-40"
          onclick={() => change(u, null, !u.is_active)}>{u.is_active ? 'Desactivar cuenta' : 'Reactivar cuenta'}</button>
        {#if isProfessional(u.role)}<button type="button" class="w-full border border-teal-200 rounded-xl px-3 py-2 text-sm font-semibold text-teal-800" onclick={()=>assigning=u}>Gestionar tareas</button>{/if}
        {#if u.id === ownId}<p class="text-xs text-slate-500">Tu cuenta está protegida contra auto-bloqueo.</p>{/if}
      </article>
    {/each}
  </div>
  <Pagination page={Math.min(page,pageCount)} total={users.length} perPage={perPage}
    label="miembros del equipo" onPage={n => page = n} />
  {#if !users.length && !loading}<p class="text-sm text-slate-500">No hay usuarios del personal que mostrar.</p>{/if}
</section>
{#if showCreate}
  <div class="fixed inset-0 z-[180] bg-slate-950/70 flex justify-center items-center p-4">
    <dialog open aria-label="Crear cuenta de personal" class="relative m-0 bg-white rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 shadow-2xl">
      <div class="flex justify-between items-center mb-5">
        <h2 class="font-bold text-2xl text-slate-900">Nueva cuenta del equipo</h2>
        <button type="button" onclick={() => { showCreate = false; password = ''; }} aria-label="Cerrar" class="p-2 bg-slate-100 rounded-lg">✕</button>
      </div>
      {#if error}<p class="mb-4 text-red-700 text-sm" role="alert">{error}</p>{/if}
      <form onsubmit={create} class="space-y-4">
        <div class="flex gap-2"><button type="button" class="rounded-lg border p-2" aria-pressed={!fromCustomer} onclick={()=>{fromCustomer=false;customerId=''}}>Nuevo acceso</button><button type="button" class="rounded-lg border p-2" aria-pressed={fromCustomer} onclick={()=>{fromCustomer=true;void findCustomers()}}>Contratar cliente</button></div>
        {#if fromCustomer}
        <label class="block text-sm font-semibold">Buscar cliente por ID, nombre o correo<input class="staff-input" bind:value={customerQuery} oninput={()=>customerId=''}/></label><button type="button" class="rounded-lg border p-2" disabled={customerBusy} onclick={()=>void findCustomers()}>Buscar</button>
        <div class="max-h-44 overflow-auto space-y-1">{#each customerRows as c (c.id)}<label class="flex items-center gap-2 p-2 border rounded-lg"><input type="radio" name="staff-customer" value={c.id} bind:group={customerId} disabled={!c.is_active||!c.email}/><span class="min-w-0 break-all">{c.name} · {c.email||'Sin correo'}<small class="block">{c.id}</small></span></label>{/each}</div>
        <Pagination page={customerPage} total={customerTotal} perPage={10} label="clientes" onPage={findCustomers} disabled={customerBusy}/>
        {:else}<label class="block text-sm font-semibold">Correo de acceso<input type="email" required class="staff-input" autocomplete="off" bind:value={email}/></label>{/if}
        <label class="block text-sm font-semibold">Contraseña provisional (mínimo 12 caracteres)<input type="password" required minlength="12" maxlength="128" class="staff-input" autocomplete="new-password" bind:value={password}/></label>
        <label class="block text-sm font-semibold">Permiso
          <select bind:value={role} class="staff-input"><option value="operator">Moderador</option><option value="admin">Administrador</option>{#each Object.entries(professionalRoles) as [key,label]}<option value={key} disabled={!professionalReady}>{label}</option>{/each}</select>
        </label>
        {#if isProfessional(role)&&!fromCustomer}<label class="block text-sm font-semibold">Nombre del trabajador<input class="staff-input" maxlength="120" required bind:value={displayName}/></label>{/if}
        {#if isProfessional(role)}<p class="text-xs text-teal-800">{workLabels[role]}. Acceso profesional separado.</p>{/if}
        <p class="text-xs text-slate-500">Si vinculas un cliente, no cambias su identidad de comprador. Usa una contraseña distinta y entrégala por un canal privado.</p>
        <button disabled={busy||(fromCustomer&&!customerId)} class="w-full rounded-xl p-3 bg-teal-700 text-white font-semibold">{busy ? 'Creando…' : 'Crear cuenta segura'}</button>
      </form>
    </dialog>
  </div>
{/if}
{#if assigning}<SpecialistAssignments {token} member={assigning} onClose={()=>assigning=null}/>{/if}
<style>
  .staff-input { display:block; margin-top:.45rem; width:100%; padding:.8rem; border-radius:.75rem; border:1px solid #cbd5e1; background:white; }
</style>
