<script lang="ts">
 import {onMount,untrack} from 'svelte';
 import {dossierOutput,dossierBackupZip,dossierPath,validateDossier,validateProject,projectPath} from '../lib/studio-v2-editor.js';
 import {unpack} from '../lib/engineering-assets.js';
 import {askEditor} from '../lib/proview/dialog.js';
 import StudioContracts from './StudioContracts.svelte';
 type Mode='rfq'|'summary'|'supplier'|'integral'|'contracts';
 type Supplier={id:string;name:string;country:string;contact:string|null;active:number};
 let {token,snapshot,revision,generation,initial,mode,request,onClose}:{token:string;snapshot:any;revision:string;generation:string;initial:string[];mode:Mode;request:(path:string,method?:string,payload?:unknown)=>Promise<any>;onClose:()=>void}=$props();
 const titles={rfq:'Solicitud conjunta a proveedor',summary:'Resumen integral ZIP',supplier:'Proveedores',integral:'Respaldo integral del expediente',contracts:'Contratos con clientes'};
 const projects:any[]=untrack(()=>snapshot.projects);
 const key=(p:any,s:any)=>p.id+'|'+s.id;
 const keys=(p:any):string[]=>p.sites.map((s:any)=>key(p,s));
 let selected=$state<string[]>(untrack(()=>projects.filter(p=>initial.includes(p.id)).flatMap(keys)));
 let count=$derived(projects.filter(p=>keys(p).some(k=>selected.includes(k))).length);
 let dialog:HTMLDialogElement,output=$state.raw<ReturnType<typeof dossierOutput>|null>(null);
 let busy=$state(false),error=$state(''),info=$state(''),progress=$state(''),group=$state(false),agreed=$state(false);
 let code=$state('RFQ_'+new Date().toISOString().slice(0,10).replaceAll('-','')),recipient=$state(''),supplier=$state(''),suppliers=$state.raw<Supplier[]>([]);
 let name=$state(''),country=$state('Cuba'),contact=$state(''),registration=$state(untrack(()=>mode==='supplier')),unavailable=$state(''),pending=$state.raw<any>(null);
 let pid=$state(untrack(()=>initial[0]||projects[0]?.id||'')),scope=$state.raw<{dossier:string;generation:string;revision:string}|null>(null),locked=$state(false);
 const base='/api/warehouse/procurement/suppliers';
 function report(e:unknown){error=e instanceof Error?e.message:'No se completó la operación.'}
 async function current(){
  const result=validateDossier(await request(dossierPath(snapshot.company.id,generation)),snapshot.company.id,generation);
  if(result.revision!==revision)throw Error('El expediente cambió. Vuelve a abrirlo antes de preparar la entrega.');
  return result.snapshot;
 }
 async function list(){
  let cursor='';const rows:Supplier[]=[];
  try{
   for(let i=0;i<20;i++){
    const batch=await request(base+(cursor?'?after='+encodeURIComponent(cursor):''));
    rows.push(...batch.suppliers.filter((r:Supplier)=>Number(r.active)===1));
    if(!batch.next)break;cursor=batch.next;
   }
   suppliers=rows;
  }catch{unavailable='No se pudo consultar el registro de proveedores. Puedes escribir el destinatario de esta solicitud.'}
 }
 onMount(()=>{dialog.showModal();if(['rfq','supplier'].includes(mode))void list()});
 function selectProject(p:any,on:boolean){
  const k=keys(p);selected=on?[...new Set([...selected,...k])]:selected.filter(x=>!k.includes(x));
 }
 async function register(e:SubmitEvent){
  e.preventDefault();if(busy)return;
  if(!pending&&!await askEditor('¿Registrar este proveedor en el directorio de compras de Bonaire?',{titleText:'Proveedores',accept:'Registrar'}))return;
  busy=true;error='';info='';
  try{
   if(!pending)pending={id:crypto.randomUUID(),name:name.trim(),country:country.trim(),contact:contact.trim()||null};
   const r=(await request(base,'POST',pending)).supplier;
   if(!r||r.id!==pending.id)throw Error('El registro no se confirmó.');
   suppliers=[r,...suppliers.filter(a=>a.id!==r.id)];supplier=r.id;recipient=r.name;pending=null;registration=false;
   name='';contact='';info='Proveedor registrado.';unavailable='';
  }catch(e){if([400,401,403,409].includes((e as any).status))pending=null;report(e)}
  finally{busy=false}
 }
 async function prepare(){
  if(busy)return;busy=true;error='';info='';agreed=false;
  try{
   const latest=await current();
   if(mode==='contracts'){
    const result=validateProject(await request(projectPath(snapshot.company.id,pid,generation)),snapshot.company.id,pid,generation);
    scope={dossier:snapshot.company.id,revision:result.revision,generation};return;
   }
   if(mode==='integral'){
    if(!await askEditor('El respaldo incluye datos privados y adjuntos de todos los proyectos. Guárdalo en un lugar protegido.',{titleText:'Respaldo privado',accept:'Descargar'}))return;
    const full:any=await unpack(latest,async h=>(await request('/api/studio/v1/engineering/assets/'+h)).data,(n,total)=>progress='Recuperando adjuntos · '+n+' de '+total);
    await current();
    const bytes=dossierBackupZip(new TextEncoder().encode(JSON.stringify({kind:'company',companies:[full.company],projects:full.projects,library:[],templates:[],revision,generation})));
    saveFile(fileOf(bytes,'expediente-privado.zip'));return;
   }
   if(mode==='rfq'||mode==='summary')output=dossierOutput(latest,selected,{kind:mode,code,recipient,group});
  }catch(e){report(e)}finally{busy=false;progress=''}
 }
 function fileOf(bytes:Uint8Array,name:string){
  return new File([new Uint8Array(bytes).buffer],name,{type:name.endsWith('.zip')?'application/zip':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }
 function saveFile(file:File){const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
 let shareFile=$state.raw<File|null>(null);
 async function deliver(kind:'share'|'xlsx'|'zip'){
  if(!output||busy||!agreed)return;busy=true;error='';info='';shareFile=null;
  try{
   await current();const name=mode==='summary'?'resumen-integral':'solicitud-proveedor';
   const file=kind==='xlsx'&&output.xlsx?fileOf(output.xlsx,name+'.xlsx'):fileOf(output.bytes,name+'.zip');
   if(kind==='share'){
    if(!navigator.canShare?.({files:[file]})){saveFile(file);info='ZIP descargado. Adjunta este archivo en el chat o correo del proveedor.'}
    else shareFile=file;
   }else saveFile(file);
  }catch(e){report(e);output=null}finally{busy=false}
 }
 async function share(){
  if(!shareFile||!agreed)return;
  try{await navigator.share({files:[shareFile],title:mode==='rfq'?'Solicitud de cotización':'Resumen integral'});shareFile=null}
  catch(e){if((e as Error).name!=='AbortError')error='Usa Descargar ZIP para adjuntarlo desde tu dispositivo.'}
 }
 function close(){if(!busy&&!locked&&!pending){dialog.close();onClose()}}
</script>
<dialog class="packet" bind:this={dialog} aria-label={titles[mode]} oncancel={e=>{e.preventDefault();close()}}>
 <header><div><small>EV PRO STUDIO · EXPEDIENTE</small><h2>{titles[mode]}</h2></div>
  <button data-bn-action="back" type="button" onclick={close} disabled={busy||locked||!!pending}>Cerrar</button></header>
 {#if error}<p class="shop-warning" role="alert">{error}</p>{/if}
 {#if info}<p role="status">{info}</p>{/if}
 {#if busy}<progress aria-label="Consultando datos"></progress><p>{progress}</p>{/if}
 {#if output}
  <div class="row"><button type="button" disabled={busy} onclick={()=>{output=null;shareFile=null;agreed=false;info=''}}>Editar selección</button>
  <b>{count} proyecto(s) · {selected.length} instalación(es){mode==='rfq'?' · '+output.count+' partidas':''}</b></div>
  {#if output.missing}<p class="shop-warning">{output.missing} instalaciones sin materiales guardados. No se añadieron sugerencias.</p>{/if}
  <iframe sandbox="" title="Revisión de la entrega" srcdoc={output.html}></iframe>
  <label class="check"><input type="checkbox" bind:checked={agreed}/>Revisé los proyectos y el contenido de la entrega.</label>
  <div class="row"><button type="button" class="main" disabled={!agreed||busy} onclick={()=>deliver('zip')}>Descargar ZIP</button>
   {#if output.xlsx}<button type="button" disabled={!agreed||busy} onclick={()=>deliver('xlsx')}>Descargar Excel</button>{/if}
   {#if shareFile}<button type="button" class="main" disabled={!agreed||busy} onclick={share}>Elegir aplicación y destinatario</button>
   {:else}<button type="button" disabled={!agreed||busy} onclick={()=>deliver('share')}>{mode==='rfq'?'Compartir con proveedor':'Compartir resumen'}</button>{/if}
  </div>
 {:else if mode==='integral'}
  <p>Incluye los datos y adjuntos de los {projects.length} proyectos de este expediente. La copia es privada.</p>
  <button type="button" class="main" disabled={busy} onclick={prepare}>Preparar respaldo privado</button>
 {:else if mode==='contracts'}
  {#if projects.length}
   <p>Selecciona el proyecto al que corresponde el contrato. Cada uno conserva sus aprobaciones.</p>
   <div class="row"><label>Proyecto<select disabled={busy||locked} bind:value={pid} onchange={()=>scope=null}>{#each projects as p}<option value={p.id}>{p.name}</option>{/each}</select></label>
    <button type="button" class="main" disabled={busy||!pid||locked} onclick={prepare}>Consultar contrato</button></div>
   {#if scope}{#key pid}<StudioContracts {token} projectId={pid} qaScope={scope} onTeamLock={v=>locked=v}/>{/key}{/if}
  {:else}<p>El expediente todavía no tiene proyectos.</p>{/if}
 {:else}
  {#if mode==='rfq'||mode==='supplier'}
   {#if unavailable}<p>{unavailable}</p>{/if}
   <div class="row">
    <label>Proveedor registrado<select bind:value={supplier} disabled={busy} onchange={()=>recipient=suppliers.find(r=>r.id===supplier)?.name||''}>
     <option value="">Seleccionar proveedor</option>{#each suppliers as r}<option value={r.id}>{r.name} · {r.country}</option>{/each}
    </select></label>
    <button type="button" disabled={busy||!!pending} onclick={()=>registration=!registration}>{registration?'Ocultar formulario':'Registrar proveedor'}</button>
   </div>
   {#if supplier}<p>{suppliers.find(r=>r.id===supplier)?.contact||'Sin contacto registrado'}</p>{/if}
   {#if registration}
    <form onsubmit={register}><fieldset class="row" disabled={busy||!!pending}><label>Nombre del proveedor<input required maxlength="200" bind:value={name}/></label><label>País<input required maxlength="100" bind:value={country}/></label><label>Contacto<input maxlength="300" bind:value={contact}/></label></fieldset>
     <button class="main" disabled={busy}>{pending?'Reintentar mismo registro':'Guardar proveedor'}</button>
     {#if pending}<button type="button" disabled={busy} onclick={()=>{pending=null;void list()}}>Consultar registro antes de repetir</button>{/if}
    </form>
   {/if}
  {/if}
  {#if mode!=='supplier'}
   {#if mode==='rfq'}
    <div class="row"><label>Código de solicitud<input maxlength="35" bind:value={code}/></label>
     <label>Destinatario<input maxlength="200" bind:value={recipient}/></label></div>
    <label class="check"><input type="checkbox" bind:checked={group}/>Consolidar partidas idénticas, incluidas sus unidades</label>
    <p>Los lotes se numeran sin identificar al cliente. Solo se incluyen materiales guardados. Comprueba las alternativas antes de sumar cantidades.</p>
   {/if}
   <div class="row"><b>{count} de {projects.length} proyectos · {selected.length} instalaciones</b>
    <button type="button" disabled={busy} onclick={()=>selected=projects.flatMap(keys)}>Marcar todos</button>
    <button type="button" disabled={busy} onclick={()=>selected=[]}>Desmarcar todos</button></div>
   <fieldset class="sublist" disabled={busy}>
   {#each projects as p (p.id)}
    <section><label class="check"><input type="checkbox" checked={!!p.sites.length&&keys(p).every(k=>selected.includes(k))} indeterminate={keys(p).some(k=>selected.includes(k))&&!keys(p).every(k=>selected.includes(k))} onchange={e=>selectProject(p,e.currentTarget.checked)}/><b>{p.name}</b> · {p.status}</label>
     {#each p.sites as site (site.id)}<label class="check sub"><input type="checkbox" checked={selected.includes(key(p,site))} onchange={e=>selected=e.currentTarget.checked?[...selected,key(p,site)]:selected.filter(v=>v!==key(p,site))}/>{site.name} · {site.materials?.length||0} partidas</label>{/each}</section>
   {/each}
   </fieldset>
   <button class="main" type="button" disabled={!selected.length||busy||!!pending} onclick={prepare}>Revisar entrega</button>
  {/if}
 {/if}
</dialog>
<style>
 .packet{margin:auto;width:min(900px,96vw);max-height:92dvh;overflow:auto;color:#153c40;background:#fff;border:1px solid #d1e3df;border-radius:18px;padding:0 22px 22px;overflow-wrap:anywhere}
 .packet::backdrop{background:#12343c91}
 .packet>*+*{margin-top:14px}.packet header,.packet .row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
 .packet header{position:sticky;top:0;background:white;padding:16px 0;border-bottom:1px solid #deebe8;z-index:2}
 .packet h2{font-size:20px;font-weight:780}.packet small{font-size:11px;color:#09685d;font-weight:800;letter-spacing:.1em}
 .packet button{border-radius:10px;border:1px solid #b5ccc8;min-height:42px;padding:9px 14px;font-size:14px;font-weight:700;color:#09685d;background:white}
 .packet button.main{background:#09685d;color:white;border-color:#09685d}
 .packet .row label{display:grid;gap:4px;flex:1 1 180px;font-size:14px;font-weight:650;min-width:0}
 .packet input:not([type=checkbox]),.packet select{font-size:16px;font-weight:400;border:1px solid #bad2cd;border-radius:10px;min-height:42px;padding:7px;width:100%;min-width:0}
 .packet .check{display:flex;gap:9px;align-items:center;min-height:38px;flex-wrap:wrap}.packet .check.sub{padding-left:27px;font-size:14px}.packet input[type=checkbox]{width:17px;height:17px;accent-color:#09685d}
 .sublist{max-height:36vh;overflow:auto;overscroll-behavior:contain}.sublist section,.packet form{background:#f3f8f7;border:1px solid #d9e8e5;border-radius:12px;padding:10px 14px;margin-bottom:9px}
 .packet form button{margin-top:10px}.packet iframe{border:1px solid #d6e1e0;width:100%;height:45vh;border-radius:10px}.packet p{font-size:14px}
 @media(max-width:550px){.packet{padding:0 13px 14px}.packet header{padding:11px 0}.packet h2{font-size:16px}}
</style>
