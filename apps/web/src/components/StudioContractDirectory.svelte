<script lang="ts">
 import {onMount,onDestroy} from 'svelte';
 import {indexPath,validatePage,validateProject,projectPath} from '../lib/studio-v2-editor.js';
 import StudioContracts from './StudioContracts.svelte';
 import {askEditor} from '../lib/proview/dialog.js';
 let {request,generation,token,locked=$bindable(false)}:{token:string;generation:string;request:(path:string,method?:string,payload?:unknown,signal?:AbortSignal)=>Promise<any>;locked?:boolean}=$props();
 let dossier=$state(''),company=$state(''),query=$state(''),applied=$state(''),rows=$state.raw<any[]>([]),busy=$state(false),error=$state('');
 let cursor=$state(''),next=$state(''),back=$state<string[]>([]),indexRevision=$state<number|null>(null);
 let project=$state(''),revision=$state('');
 const controller=new AbortController();
 $effect(()=>{locked=busy||!!project;return()=>{locked=false}});
 async function list(after='',term=query,history:string[]=[]){
  if(busy)return;
  busy=true;error='';
  try{
   const expected=after||history.length?indexRevision:null;
   const r=validatePage(await request(indexPath({generation,dossier,q:term,after,indexRevision:expected}),'GET',undefined,controller.signal),{generation,projects:!!dossier});
   if(expected!==null&&r.indexRevision!==expected)throw Error('Cambió el directorio. Repite la búsqueda.');
   rows=r.items;next=r.next||'';cursor=after;applied=term;back=history;indexRevision=r.indexRevision??null
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 function directory(id='',name=''){
  dossier=id;company=name;rows=[];cursor=next=query=applied='';back=[];indexRevision=null;void list()
 }
 async function choose(id:string){
  if(!dossier||busy)return;
  busy=true;error='';
  try{
   const {company:owner,...response}=await request(projectPath(dossier,id,generation)+'&view=commercial','GET',undefined,controller.signal);
   if(owner?.id!==dossier)throw Error('El proyecto pertenece a otro expediente.');
   revision=validateProject(response,dossier,id,generation).revision;project=id
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
 async function close(){
  if(await askEditor('Comprueba que hayas guardado el borrador. Los cambios sin guardar se perderán.',{titleText:'Volver a los proyectos',accept:'Volver'})){project='';revision=''}
 }
 onMount(()=>{void list()});onDestroy(()=>controller.abort());
</script>
<section class="ev-module-card space-y-3" aria-label="Contratos por expediente">
 {#if project}
  <button class="border rounded-lg px-3 py-2" onclick={close}>← Proyectos de {company}</button>
  <StudioContracts {token} projectId={project} qaScope={{dossier,generation,revision}}/>
 {:else}
  {#if dossier}<button class="border rounded-lg px-3 py-2" disabled={busy} onclick={()=>directory()}>← Expedientes</button>{/if}
  <h2 class="text-lg font-bold">{dossier?company:'Selecciona un expediente'}</h2>
  <form class="flex flex-wrap gap-2" onsubmit={e=>{e.preventDefault();void list()}}>
   <input class="border rounded-lg px-3 py-2 min-w-0 flex-1" type="search" aria-label="Buscar para contrato" placeholder={dossier?'Buscar proyecto':'Buscar cliente o expediente'} maxlength="80" bind:value={query}/>
   <button class="border rounded-lg px-3 py-2" disabled={busy}>Buscar</button>
  </form>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if busy}<p role="status">Consultando…</p>{:else if !rows.length&&!error}<p>Sin resultados.</p>{/if}
  {#each rows as row (row.id)}
   <button class="flex flex-wrap gap-2 items-center justify-between text-left w-full border rounded-xl p-4" disabled={busy||(!dossier&&!row.projectCount)} onclick={()=>dossier?choose(row.id):directory(row.id,row.name)}>
    <strong>{row.name}</strong><span>{dossier?'Abrir contrato →':row.projectCount+' proyectos →'}</span>
   </button>
  {/each}
  {#if back.length||next}<div class="flex gap-3"><button disabled={busy||!back.length} onclick={()=>list(back.at(-1),applied,back.slice(0,-1))}>Anterior</button><button disabled={busy||!next} onclick={()=>list(next,applied,[...back,cursor])}>Siguiente</button></div>{/if}
 {/if}
</section>
