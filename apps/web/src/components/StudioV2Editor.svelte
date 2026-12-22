<script lang="ts">
 import {askEditor as askStudioDialog} from '../lib/proview/dialog.js';
 const askStudio=(text:string)=>askStudioDialog(text,{titleText:'Bonaire · Confirmación',accept:'Confirmar'});
 import StudioDefaults from './StudioDefaults.svelte';
 import StudioCommercial from './StudioCommercial.svelte';
 import StudioContractDirectory from './StudioContractDirectory.svelte';
 import StudioAnnual from './StudioAnnual.svelte';
 import StudioTariffs from './StudioTariffs.svelte';
 import DossierPacket from './DossierPacket.svelte';
 import {onMount,tick} from 'svelte';
 import '../lib/studio-visual.css';
 import {provinces,municipalities,withExisting,sectors} from '../lib/cuba-territories';
 import StudioV2Catalog from './StudioV2Catalog.svelte';
 import {apiRequest,ADMIN_TOKEN_KEY} from '../lib/api';
 import {fields,dossierPath,projectPath,validateProject,prepareProjectWrite,indexPath,validatePage,validateDossier,updateSite,attachmentRefs,loadAttachment,prepareWrite,confirmedWrite,mutationPath,prepareMutation,newDossier,newScopedProject,copyTechnicalProject,copyTechnicalDossier,historyPath,prepareRestore} from '../lib/studio-v2-editor.js';
 type TechnicalTarget={dossier:string;generation:string;project:string;companyName:string;startView?:'export'|'projectBackup'};
 let {activeProject='',token,account,onExit,onLogout,business,onCatalog,catalogQa=false,onOpenTechnical,production=false}:{activeProject?:string;token:string;account:{email:string;role:string};onExit:()=>void;onLogout:()=>Promise<void>;business?:import("svelte").Snippet<[string,string]>;onCatalog?:()=>Promise<void>;catalogQa?:boolean;production?:boolean;onOpenTechnical?:(target:TechnicalTarget)=>void}=$props();
 let catalogOpen=$state(false);
 let catalogNavigationLocked=$state(false);
 let navigation=$state<'home'|'dossiers'|'projects'|'library'|'templates'|'retired'|'tariffs'|'annual'|'products'|'economy'|'contracts'|'downloads'|'defaults'>('home');
 let navigationOpen=$state(false);
 let catalogKind=$state<'library'|'templates'>('library');
 const workspaceMenu=[{id:'home',label:'Panel principal',icon:'⌂'},{id:'dossiers',label:'Expedientes',icon:'▦'},{id:'projects',label:'Proyectos',icon:'▤'},{id:'library',label:'Biblioteca técnica',icon:'▥'},{id:'templates',label:'Plantillas',icon:'▧'},{id:'economy',label:'Gestión económica',icon:'$'}] as const;
 const financeMenu=[{id:'economy',label:'Resumen económico',icon:'▦'},{id:'products',label:'Catálogo comercial',icon:'▤'},{id:'tariffs',label:'Tarifas y precios',icon:'$'},{id:'annual',label:'Resultados anuales',icon:'▥'},{id:'contracts',label:'Contratos',icon:'▧'},{id:'downloads',label:'Descargas',icon:'↓'},{id:'defaults',label:'Configuración',icon:'⚙'},{id:'home',label:'Volver a Studio',icon:'←'}] as const;
 const inFinance=$derived(account.role==='admin'&&financeMenu.some(item=>item.id===navigation&&item.id!=='home'));
 const displayedMenu=$derived(inFinance?financeMenu:workspaceMenu.filter(item=>item.id!=='projects'&&(item.id!=='economy'||account.role==='admin')));
 const economicDescription:Record<string,string>={downloads:'Descarga inventarios, fichas de costo y resultados por proyecto.',defaults:'Define las condiciones que se repiten en los contratos de la empresa.',products:'Gestiona productos, precios, categorías y publicación en Bonaire.',tariffs:'Define el precio de venta y el costo interno de cada servicio o material.',annual:'Revisa los cobros verificados y los gastos de cada proyecto.',contracts:'Retoma un contrato desde el expediente y el proyecto correspondientes.',economy:'Elige el área que necesitas consultar.'};
 type Row={id:string;name:string;type:string;archived:number;projectCount:number};
 type ProjectRow={id:string;name:string;status:string};
 let projectDirectory=$state<Row|null>(null),projectRows=$state.raw<ProjectRow[]>([]),projectNext=$state<string|null>(null),projectCursor=$state(''),projectPrevious=$state<string[]>([]),projectIndexRevision=$state<number|null>(null),projectQuery=$state(''),projectSearch=$state(''),projectDirectoryError=$state('');
 let rows=$state.raw<Row[]>([]),generation=$state(''),cursor=$state(''),next=$state<string|null>(null),previous=$state<string[]>([]),search=$state(''),query=$state(''),busy=$state(false),error=$state(''),notice=$state(''),denied=$state(false);
 let selected=$state<Row|null>(null),snapshot=$state.raw<any>(null),revision=$state(''),projectId=$state(''),siteId=$state(''),dirty=$state(false),pending=$state.raw<any>(null),conflict=$state(false);
 let individualProject=$state(false);
 let online=$state(true),autoSave=$state(false),autoBlocked=$state(false),autoRetryable=$state(false),reconnectUsed=$state(false),fieldFocused=$state(false);
 function clearAutoAttempt(){autoBlocked=false;autoRetryable=false;reconnectUsed=false}
 function networkChanged(){
  const wasOnline=online;online=navigator.onLine;
  if(!wasOnline&&online&&autoSave&&individualProject&&pending&&autoRetryable&&!reconnectUsed&&!conflict){reconnectUsed=true;autoBlocked=false}
 }
 $effect(()=>{
  if(!autoSave||!individualProject||!online||!dirty||busy||assetLoading||historyOpen||conflict||autoBlocked||fieldFocused||previewName||denied)return;
  const timer=setTimeout(()=>{void save()},1000);
  return()=>clearTimeout(timer);
 });
 let indexRevision=$state<number|null>(null),needsRefresh=$state(false),checked=$state<string[]>([]),mutationPending=$state.raw<{dossier:string;payload:any}|null>(null);
 type Mode='create'|'rename'|'archive'|'project-add'|'project-edit'|'project-remove'|'delete'|'project-copy'|'project-variant'|'dossier-copy';
 let modal=$state<HTMLDialogElement>(undefined!),mode=$state<Mode>('create'),formName=$state(''),formType=$state('Residencial'),formStatus=$state('Borrador'),formProject=$state(''),formError=$state('');
 const contactFields=[['commercial','Nombre comercial'],['category','Categoría empresarial'],['tax','Identificación fiscal'],['contact','Representante'],['role','Cargo'],['phone','Teléfono / WhatsApp'],['email','Correo'],['province','Provincia'],['municipality','Municipio'],['address','Dirección'],['notes','Observaciones internas']] as const;
 let formContact=$state<Record<string,string>>({});
 type Contact={name:string;role:string;contact:string};
 let formContacts=$state<Contact[]>([]);
 const businessKeys=['commercial','category','tax','contact','role'];
 let sameName=$state(false),showNotes=$state(false);
 function changeProvince(value:string){
  if(value===formContact.province)return;
  formContact.province=value;
  formContact.municipality=value==='Isla de la Juventud'?value:'';
 }

 const projectTypes=['Solar híbrido','Conectado a red','Aislado','Respaldo energético','BESS industrial','Estaciones de carga','Modernización eléctrica','Personalizado'];
 const solutionModules=['Fotovoltaica','Baterías','ATS y respaldo','Generador','Carga EV','Obra civil','Monitorización','Climatización','Modernización eléctrica'];
 let formProjectType=$state('Solar híbrido'),formObjective=$state(''),formSite=$state('Instalación principal'),formBranches=$state<string[]>([]),formModules=$state<string[]>([]);
 let formElectrical=$state(true),formCivil=$state(true),formDevelopment=$state(true);
 let historyOpen=$state(false),historyDossier=$state(''),historyList=$state.raw<any>(null),historyDetail=$state.raw<any>(null),historyChecked=$state<string[]>([]),historyError=$state('');
 let active=true;
 let previewDialog:HTMLDialogElement,previewSequence=0;
 let previewName=$state(''),previewData=$state(''),previewError=$state(''),previewLoading=$state(false),previewZoom=$state(1);
 let modalTitle=$derived(({create:'Nuevo expediente',rename:'Editar expediente',archive:'Cambiar archivo del expediente','project-add':'Nuevo proyecto','project-edit':'Editar proyecto','project-remove':'Eliminar proyectos seleccionados',delete:'Eliminar expediente completo','project-copy':'Duplicar diseño técnico','project-variant':'Crear alternativa técnica','dossier-copy':'Duplicar diseños del expediente'})[mode]);
 let project=$derived(snapshot?.projects?.find((p:any)=>p.id===projectId));
 let site=$derived(project?.sites?.find((s:any)=>s.id===siteId));
 let refs=$derived(project?attachmentRefs(project):[]);
 let documents=$derived((Array.isArray(site?.files)?site.files:[]).filter((a:any)=>typeof a?.data?.__evAsset==='string'&&typeof a.name==='string'&&a.name.trim()));
 let otherRefs=$derived(refs.filter(h=>!documents.some((a:any)=>a.data.__evAsset===h)));
 let assetLoading=$state(false),assetError=$state(''),assetNotice=$state('');
 let visualImages=$derived((Array.isArray(site?.images)?site.images:[]).filter((a:any)=>['Propuesta','Plano','Evidencia','Original','Inspección'].includes(a?.type)&&typeof a?.data?.__evAsset==='string'));
 let canManage=$derived(!individualProject&&indexRevision!==null&&!historyOpen&&!busy&&!assetLoading&&!dirty&&!pending&&!conflict&&!mutationPending&&!denied);
 let assetSequence=0,assetController:AbortController|null=null;
 function verify(){if(!active||account.role!=='admin'||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambiada.'),{status:401})}
 async function request(path:string,method='GET',payload?:unknown,signal?:AbortSignal){verify();const result=await apiRequest(path,{method,headers:{Authorization:'Bearer '+token},cache:'no-store',signal:signal||AbortSignal.timeout(path.startsWith('/api/studio/v1/engineering/assets/')?120000:30000),...(payload===undefined?{}:{body:JSON.stringify(payload)})});verify();return result}
 function closePreview(){previewSequence++;previewData='';previewError='';previewName='';previewLoading=false;previewZoom=1;if(previewDialog?.open)previewDialog.close()}
 async function previewImage(image:any){
  if(!active||busy||assetLoading||denied||historyOpen||!project||!visualImages.includes(image))return;
  closePreview();const sequence=previewSequence,source=project;previewName=typeof image.name==='string'?image.name:'Imagen del proyecto';previewLoading=true;
  await tick();if(!active||sequence!==previewSequence)return;previewDialog.showModal();
  try{const data=await loadAttachment(source,image.data.__evAsset,path=>request(path));if(!active||sequence!==previewSequence)return;
   if(typeof data!=='string'||!/^data:image\/(png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(data))throw Error('El archivo no es una imagen compatible.');previewData=data;
  }catch(e){if(!active||sequence!==previewSequence)return;const err=e as Error&{status?:number};if([401,403].includes(err.status||0)){report(e);return}previewError=err.message||'No se pudo recuperar la imagen. Comprueba tu conexión y vuelve a abrirla.'}
  finally{if(active&&sequence===previewSequence)previewLoading=false}
 }
 function resetAsset(){assetSequence++;assetController?.abort();assetController=null;assetLoading=false;assetError='';assetNotice=''}
 function closeProjectDirectory(){projectDirectory=null;projectRows=[];projectNext=null;projectCursor='';projectPrevious=[];projectIndexRevision=null;projectQuery='';projectSearch='';projectDirectoryError=''}
 function clearEditor(){closePreview();resetAsset();closeProjectDirectory();clearAutoAttempt();fieldFocused=false;individualProject=false;selected=null;snapshot=null;revision='';projectId='';siteId='';dirty=false;pending=null;conflict=false;checked=[]}
 function report(e:unknown){if(!active)return;const err=e as Error&{status?:number};if([401,403].includes(err.status||0)){clearEditor();rows=[];generation='';cursor='';next=null;previous=[];indexRevision=null;mutationPending=null;needsRefresh=false;modal?.close();formName='';formError='';denied=true;historyOpen=false;historyList=null;historyDetail=null;historyChecked=[];}error=err.message||'Operación no confirmada.'}
 async function page(after='',expected='',q=query,back:string[]=[]){
  if(busy||selected||mutationPending)return;closeProjectDirectory();historyOpen=false;historyList=null;historyDetail=null;historyChecked=[];busy=true;error='';notice='';rows=[];next=null;
  try{const r=validatePage(await request(indexPath({after,generation:expected,q,indexRevision:expected?indexRevision:null})),{generation:expected});rows=r.items;generation=r.generation;cursor=after;next=r.next;previous=back;query=q;indexRevision=r.indexRevision??null;needsRefresh=false;denied=false}
  catch(e){report(e)}
  finally{if(active)busy=false}
 }
 async function projectPage(row:Row,after='',q='',back:string[]=[],fresh=false){
  if(busy||selected||denied||historyOpen||mutationPending||!generation)return;
  if(fresh||projectDirectory?.id!==row.id){closeProjectDirectory();projectDirectory=row;projectSearch=q}
  busy=true;error='';notice='';projectDirectoryError='';projectRows=[];projectNext=null;
  try{
   const r=validatePage(await request(indexPath({dossier:row.id,generation,after,q,indexRevision:after||back.length?projectIndexRevision:null})),{generation,projects:true});
   if(projectIndexRevision!==null&&(after||back.length)&&r.indexRevision!==projectIndexRevision)throw Error('El índice cambió. Actualiza los proyectos.');
   projectRows=r.items;projectNext=r.next;projectCursor=after;projectPrevious=back;projectIndexRevision=r.indexRevision??null;projectQuery=q;
  }catch(e){const err=e as Error&{status?:number};if([401,403].includes(err.status||0)){report(e);return}projectDirectoryError=err.message||'No se pudo consultar los proyectos.'}
  finally{if(active)busy=false}
 }
 function openFromDirectory(row:Row,p:ProjectRow){
  if(busy||denied||historyOpen||mutationPending||dirty||pending||!generation||projectDirectory?.id!==row.id||!projectRows.some(v=>v.id===p.id))return;
  if(onOpenTechnical){onOpenTechnical({dossier:row.id,generation,project:p.id,companyName:row.name});return}
  void open(row,p.id);
 }
 function navigateWorkspace(next:typeof navigation){
  if(busy||dirty||pending||mutationPending||modal?.open||catalogNavigationLocked||historyOpen||assetLoading)return;
  catalogOpen=false;
  if(selected)clearEditor();else closeProjectDirectory();
  navigation=next;navigationOpen=false;
  if(next==='library'||next==='templates'){if(!generation||denied)return;catalogKind=next;catalogOpen=true}
  else if(next==='retired')void showHistory();
 }
 function openSavedProject(p:ProjectRow,startView?:'export'|'projectBackup'){
  if(!selected||!snapshot||!onOpenTechnical||!generation||!canManage||!snapshot.projects.some((x:any)=>x.id===p.id))return;
  onOpenTechnical({dossier:selected.id,generation,project:p.id,companyName:selected.name,startView});
 }
 async function open(row:Row,requestedProject=''){
  if(busy||denied||mutationPending||historyOpen)return;closeHistory();busy=true;error='';notice='';clearEditor();
  try{
   if(requestedProject){
    const r=validateProject(await request(projectPath(row.id,requestedProject,generation)),row.id,requestedProject,generation);
    individualProject=true;selected=row;snapshot={company:{id:row.id,name:row.name},projects:[r.project]};revision=r.revision;projectId=r.project.id;siteId=r.project.sites[0]?.id||'';
   }else{
    const r=validateDossier(await request(dossierPath(row.id,generation)),row.id,generation);attachmentRefs(r.snapshot);selected=row;snapshot=r.snapshot;revision=r.revision;projectId=snapshot.projects[0]?.id||'';siteId=snapshot.projects[0]?.sites[0]?.id||'';
   }
  }
  catch(e){clearEditor();report(e)}
  finally{if(active)busy=false}
 }
 export async function refreshAfterTechnical(){const row=selected;if(row&&!busy&&!dirty&&!pending&&!mutationPending)await open(row);}
 function change(key:string,value:string){if(busy||historyOpen||pending||conflict||!snapshot)return;try{snapshot=updateSite(snapshot,projectId,siteId,key,value);clearAutoAttempt();dirty=true;error='';notice=''}catch(e){report(e)}}
 async function save(){
  if(busy||assetLoading||historyOpen||!selected||!dirty||conflict||!online)return;busy=true;error='';notice='';
  try{
   const path=individualProject?projectPath(selected.id,projectId,generation):dossierPath(selected.id,generation);
   if(!pending)pending=individualProject?prepareProjectWrite(project,selected.id,revision):prepareWrite(snapshot,revision);
   const result=confirmedWrite(await request(path,'PUT',pending),pending);revision=result.revision;pending=null;dirty=false;clearAutoAttempt();conflict=result.conflict;notice=conflict?'Guardado confirmado, pero existe una revisión posterior. Vuelve a consultar antes de editar.':individualProject?'Proyecto guardado correctamente.':'Expediente guardado correctamente.';
  }
  catch(e){const err=e as Error&{status?:number};autoBlocked=true;autoRetryable=!!pending&&(!err.status||err.status===408||err.status===429||err.status>=500);if(err.status===409){conflict=true;pending=null;}else if([400,413,422].includes(err.status||0)){pending=null;}report(e)}
  finally{if(active)busy=false}
 }
 function download(name:string,blob:Blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 function attachmentName(name:string,h:string){
  const safe=name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,'_').trim().replace(/^[. ]+|[. ]+$/g,'');
  return safe&&safe.length<=180?safe:'adjunto-'+h.slice(0,12)+'.bin';
 }
 async function asset(h:string,name=''){
  if(busy||assetLoading||!active||denied||historyOpen||!project)return;
  resetAsset();const sequence=assetSequence,source=project,controller=new AbortController();assetController=controller;assetLoading=true;
  const timer=setTimeout(()=>controller.abort(),120000);
  try{const data=await loadAttachment(source,h,path=>request(path,'GET',undefined,controller.signal));
   if(!active||sequence!==assetSequence)return;verify();
   if(!project||project.id!==source.id||!attachmentRefs(project).includes(h))throw Error('El adjunto ya no pertenece al proyecto abierto.');
   if(typeof data!=='string')throw Error('Adjunto inválido');
   const raw=atob(data.slice(data.indexOf(',')+1));download(attachmentName(name,h),new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:'application/octet-stream'}));assetNotice='Adjunto verificado y descargado.';
  }catch(e){if(!active||sequence!==assetSequence)return;const err=e as Error&{status?:number};if([401,403].includes(err.status||0)){report(e);return}assetError=err.message||'No se pudo consultar el archivo. Comprueba tu conexión y vuelve a intentarlo.'}
  finally{clearTimeout(timer);if(active&&sequence===assetSequence){assetController=null;assetLoading=false}}
 }
 function leave(action:()=>void){if(catalogNavigationLocked||busy||dirty||pending||mutationPending||modal?.open||historyOpen){error='Hay cambios pendientes. Guarda o conserva una copia antes de salir.';return}action()}
 async function discard(){if(busy||!selected||mutationPending||historyOpen)return;closeHistory();if((dirty||pending)&&!await askStudio('¿Salir sin confirmar los cambios? Conserva primero una copia privada.'))return;const back=individualProject?selected:null;clearEditor();error='';notice='';if(needsRefresh)void page('','',query,[]);else if(back)void projectPage(back,'','',[],true)}
 type PacketMode='rfq'|'summary'|'supplier'|'integral'|'contracts';
 let packet=$state<{mode:PacketMode;projects:string[]}|null>(null);
 function openPacket(mode:PacketMode,id?:string){
  if(!canManage||!selected||!snapshot)return;
  packet={mode,projects:id?[id]:checked.length?[...checked]:snapshot.projects.map((p:any)=>p.id)};
 }
 let actions:HTMLDialogElement,actionRow=$state.raw<Row|null>(null),actionProject=$state.raw<any>(null),summaryText=$state(''),shareResult=$state('');
 function openActions(row:Row,p:any=null){
  if(busy||mutationPending||pending||dirty||historyOpen)return;
  actionRow=row;actionProject=p;summaryText='';shareResult='';actions.showModal();
 }
 async function dossierAction(action:Mode|'open'|'share'|'backup'|'history'|'export'|'projectBackup'|'rfq'|'summary'|'contracts'|'supplier'|'integral'|'projectArchive'){
  const row=actionRow,p=actionProject;if(!row||busy)return;
  actions.close();
  if(!selected){navigation='dossiers';await open(row)}
  if(!active||selected?.id!==row.id||!snapshot||busy||dirty||pending||mutationPending)return;
  if(action==='open'||action==='export'||action==='projectBackup'){if(p)openSavedProject(p,action==='open'?undefined:action);return}
  if(action==='rfq'||action==='summary'||action==='supplier'||action==='integral'||action==='contracts'){openPacket(action,p?.id);return}
  if(action==='projectArchive'&&p){await showManagement('project-edit',p.id);formStatus=p.status==='Archivado'?'Borrador':'Archivado';return}
  if(action==='projectArchive')return;
  if(action==='history'){await showHistory(row.id);return}
  if(action==='backup'){backup();return}
  if(action==='share'){
   // Never give a sharing app the private project, links, contacts or budgets.
   const list=p?[p]:snapshot.projects;
   summaryText=[p?'Proyecto · '+p.name:'Expediente · '+snapshot.company.name,...list.map((item:any)=>(p?'':item.name+' · ')+(item.status||'Borrador')+' · '+item.sites.length+' instalación(es)')].join('\n');
   actions.showModal();return;
  }
  if(action==='project-remove'&&p)checked=[p.id];
  await showManagement(action,p?.id||'');
 }
 async function shareSummary(copy=false){
  try{
   if(!copy&&navigator.share){await navigator.share({title:'Energía Vital',text:summaryText});shareResult='Se cerró el menú de envío.'}
   else{await navigator.clipboard.writeText(summaryText);shareResult='Resumen copiado.'}
  }catch(err){shareResult=(err as Error).name==='AbortError'?'Envío cancelado.':'Selecciona el texto para copiarlo manualmente.'}
 }
 async function manualSave(){
  if(!await askStudio('¿Guardar los cambios en '+(individualProject?'el proyecto':'el expediente')+' seleccionado?'))return;
  await save();
  if(!error&&notice)await askStudioDialog(notice,{infoOnly:true,titleText:'Guardado',accept:'Aceptar'});
 }
 function backup(){if(!snapshot||busy)return;try{verify();download((individualProject?'proyecto-v2-'+projectId:'expediente-v2-'+selected?.id)+'.json',new Blob([JSON.stringify(individualProject?{generation,revision,dossier:selected?.id,project,pending}:{generation,revision,snapshot,pending,mutationPending},null,2)],{type:'application/json'}));notice='Copia de datos y referencias descargada; no incluye archivos adjuntos.'}catch(e){report(e)}}

 function toggleProject(id:string,checkedValue:boolean){checked=checkedValue?[...new Set([...checked,id])]:checked.filter(x=>x!==id)}
 async function showManagement(nextMode:Mode,id=''){
  if(!canManage)return;
  verify();mode=nextMode;formError='';formProject=id;
  formName=nextMode==='rename'?snapshot.company.name:nextMode==='dossier-copy'?snapshot.company.name.slice(0,165)+' · copia':['project-edit','project-copy','project-variant'].includes(nextMode)?(snapshot.projects.find((p:any)=>p.id===id)?.name||'').slice(0,165)+(nextMode==='project-copy'?' · copia':nextMode==='project-variant'?' · alternativa':''):'';
  formType=['rename','dossier-copy'].includes(nextMode)?snapshot.company.type||'Residencial':'Residencial';
  formContact=Object.fromEntries(contactFields.map(([key])=>[key,nextMode==='rename'&&typeof snapshot?.company?.[key]==='string'?snapshot.company[key]:'']));
  sameName=!!formName&&formContact.commercial===formName;
  showNotes=!!formContact.notes;
  formContacts=nextMode==='rename'&&Array.isArray(snapshot?.company?.contacts)?structuredClone(snapshot.company.contacts):[];
  formProjectType='Solar híbrido';formObjective='';formSite='Instalación principal';formBranches=[];formModules=solutionModules.slice(0,3);
  formElectrical=true;formCivil=true;formDevelopment=true;
  formStatus=nextMode==='project-edit'?snapshot.projects.find((p:any)=>p.id===id)?.status||'Borrador':'Borrador';
  await tick();modal.showModal();
 }
 function closeManagement(){if(busy||mutationPending)return;modal.close();formError='';formName='';formProject=''}
 function managementCopy(){
  if(!mutationPending)return;try{verify();download('operacion-v2-'+mutationPending.dossier+'.json',new Blob([JSON.stringify({generation,...mutationPending},null,2)],{type:'application/json'}))}catch(e){report(e)}
 }
 async function applyManagement(){
  if(busy||(!mutationPending&&!canManage))return;busy=true;formError='';error='';notice='';
  try{
   verify();
   if(!mutationPending){
    let next:any=null,action:'create'|'update'|'delete'='update',dossier=selected?.id||'';
    if(mode==='create'||mode==='dossier-copy'){action='create';next=mode==='create'?newDossier(formName,formType):copyTechnicalDossier(snapshot,formName,formType);dossier=next.company.id}
    else{
     if(!snapshot||!selected)throw Error('Expediente no disponible');
     next=structuredClone(snapshot);
     if(mode==='rename'){if(!formName.trim()||formName.trim().length>180||!formType)throw Error('Completa nombre y tipo');next.company.name=formName.trim();next.company.type=formType}
     if(mode==='archive')next.company.archived=!next.company.archived;
     if(mode==='project-add'){if(next.projects.length>=500)throw Error('Límite de proyectos alcanzado');const newProject=newScopedProject(dossier,formName);const names=production?[formSite,...formBranches].map(n=>n.trim()):['Instalación principal'];if(names.some(n=>!n||n.length>160)||names.length>50||new Set(names.map(n=>n.toLocaleLowerCase('es'))).size!==names.length)throw Error('Revisa los nombres de las instalaciones; deben ser distintos y no estar vacíos');if(production){newProject.type=formProjectType;newProject.objective=formObjective.trim();newProject.created=new Date().toISOString();newProject.updated=newProject.created;newProject.sites=names.map((name,i)=>({...structuredClone(newProject.sites[0]),id:i===0?newProject.sites[0].id:crypto.randomUUID(),name,modules:[...formModules]}))}for(const site of newProject.sites)site.disciplineScope={electrical:formElectrical,civil:formCivil,development:formDevelopment};next.projects.push(newProject)}
     if(mode==='project-copy'||mode==='project-variant'){if(next.projects.length>=500)throw Error('Límite de proyectos alcanzado');next.projects.push(copyTechnicalProject(snapshot.projects.find((p:any)=>p.id===formProject),dossier,formName,mode==='project-variant'))}
     if(mode==='project-edit'){const p=next.projects.find((p:any)=>p.id===formProject);if(!p||!formName.trim()||formName.trim().length>180||!formStatus.trim()||formStatus.length>100)throw Error('Completa los datos del proyecto');p.name=formName.trim();p.status=formStatus}
     if(mode==='project-remove'){if(!checked.length)throw Error('Selecciona proyectos');next.projects=next.projects.filter((p:any)=>!checked.includes(p.id))}
     if(mode==='delete'){action='delete';next=null}
    }
    if(production&&['create','rename'].includes(mode)){for(const [key] of contactFields){if(formType==='Residencial'&&businessKeys.includes(key))continue;const value=key==='commercial'&&sameName?formName:formContact[key]||'';if(value.length>(key==='notes'?4000:500))throw Error('Campo de contacto demasiado largo');if(mode==='create'||value!==String(snapshot.company[key]??''))next.company[key]=value.trim()}if(formContacts.length>100||formContacts.some(c=>!c.name.trim()||[c.name,c.role,c.contact].some(v=>typeof v!=='string'||v.length>500)))throw Error('Revisa los contactos adicionales');next.company.contacts=$state.snapshot(formContacts).map(c=>({...c,name:c.name.trim(),role:c.role.trim(),contact:c.contact.trim()}))}
    mutationPending={dossier,payload:prepareMutation({action,expected:action==='create'?'':revision,original:action==='create'?null:snapshot,snapshot:next})};
   }
   const attempt=mutationPending;
   const receipt=await request(mutationPath(attempt.dossier,generation),'POST',attempt.payload);
   const result=confirmedWrite(receipt,attempt.payload);
   if(receipt.deleted!==(attempt.payload.action==='delete'))throw Error('Resultado de operación no confirmado');
   mutationPending=null;modal.close();needsRefresh=true;checked=[];
   if(attempt.payload.action==='delete'||attempt.payload.action==='create'){
    clearEditor();busy=false;await page('','',query,[]);notice=result.conflict?'Operación confirmada; existe una revisión posterior.':'Operación confirmada correctamente.';return;
   }
   snapshot=attempt.payload.snapshot;revision=result.revision;conflict=result.conflict;
   selected={id:snapshot.company.id,name:snapshot.company.name,type:snapshot.company.type||'',archived:Number(!!snapshot.company.archived),projectCount:snapshot.projects.length};
   if(!snapshot.projects.some((p:any)=>p.id===projectId)){projectId=snapshot.projects[0]?.id||'';siteId=snapshot.projects[0]?.sites[0]?.id||''}
   notice=conflict?'Operación confirmada; vuelve a consultar la revisión posterior.':'Operación confirmada correctamente.';
  }catch(e){
   const err=e as Error&{status?:number};
   if([401,403].includes(err.status||0)){report(e);return}
   if([400,409,413,422].includes(err.status||0))mutationPending=null;
   if(err.status===409&&selected){conflict=true}
   formError=err.message||'Operación no confirmada. Conserva el intento.';
  }finally{if(active)busy=false}
 }

 async function showHistory(dossier='',after=''){
  if(busy||assetLoading||dirty||pending||mutationPending||denied)return;
  closeProjectDirectory();busy=true;historyError='';historyOpen=true;historyDossier=dossier;historyDetail=null;historyChecked=[];
  const prior=historyList;historyList=null;
  try{
   const r=await request(historyPath(dossier||null,generation,{...(after?{after}:{}),...(!dossier&&after?{indexRevision:prior.indexRevision}:{})}));
   if(r?.generation!==generation||!Array.isArray(r.items)||r.items.length>50)throw Error('Historial inválido');historyList=r;
  }catch(e){report(e);historyError=(e as Error).message}
  finally{if(active)busy=false}
 }
 async function inspectHistory(dossier:string,sourceRevision:string){
  if(busy||dirty||pending||mutationPending)return;busy=true;historyError='';historyDetail=null;historyChecked=[];
  try{const r=await request(historyPath(dossier,generation,{revision:sourceRevision}));if(r?.generation!==generation||r.company?.id!==dossier||r.revision!==sourceRevision||typeof r.currentRevision!=='string'||!Array.isArray(r.projects)||r.projects.length>500)throw Error('Revisión inválida');historyDossier=dossier;historyDetail=r;if(r.deleted&&r.revision===r.currentRevision)historyChecked=r.projects.map((p:any)=>p.id)}
  catch(e){report(e);historyError=(e as Error).message}finally{if(active)busy=false}
 }
 function closeHistory(){if(busy||mutationPending)return;historyOpen=false;historyList=null;historyDetail=null;historyChecked=[];historyError=''}
 async function restoreHistory(){
  if(busy||dirty||pending||!historyDetail||(!historyDetail.deleted&&!historyChecked.length)||(historyDetail.deleted&&historyDetail.revision!==historyDetail.currentRevision)||denied)return;
  if(!mutationPending&&!await askStudio(historyDetail.deleted?'¿Recuperar el expediente completo?':'¿Recuperar los proyectos seleccionados sin modificar los activos?'))return;
  busy=true;historyError='';error='';notice='';
  try{
   if(!mutationPending)mutationPending={dossier:historyDossier,payload:prepareRestore(historyDetail.currentRevision,historyDetail.revision,historyChecked)};
   const attempt=mutationPending,r=await request(mutationPath(attempt.dossier,generation),'POST',attempt.payload);
   const result=confirmedWrite(r,attempt.payload);if(r.deleted!==false)throw Error('Restauración no confirmada');
   mutationPending=null;clearEditor();closeHistory();busy=false;await page('','',query,[]);notice=result.conflict?'Restauración confirmada; hay una revisión posterior.':'Restauración confirmada correctamente.';
  }catch(e){const err=e as Error&{status?:number};if([401,403].includes(err.status||0)){report(e);return}if([400,409,413,422].includes(err.status||0)){mutationPending=null;historyDetail=null;historyChecked=[]}historyError=err.message||'Restauración no confirmada'}
  finally{if(active)busy=false}
 }
 // The fragment stays on this device. Revalidate access and membership on every reload.
 let addressReady=$state(false);
 async function startDirectory(){
  const href=location.href;
  const route=new URLSearchParams(location.hash.slice(1));
  await page();
  if(!active||!production||denied||!generation||href!==location.href)return;
  const dossier=route.get('expediente'),wanted=route.get('proyecto');
  try{
   if(!dossier&&!wanted){
    const target=financeMenu.find(item=>item.id===route.get('economia'));
    if(target&&account.role==='admin')navigation=target.id;
    return
   }
   navigation='dossiers';
   if(!dossier||route.getAll('expediente').length!==1||route.getAll('proyecto').length>1||
      !/^[A-Za-z0-9_-]{1,100}$/.test(dossier)||wanted!==null&&!/^[A-Za-z0-9_-]{1,100}$/.test(wanted))throw Error('El enlace del proyecto está incompleto.');
   if(route.get('g')!==generation)throw Error('El enlace corresponde a otra generación. Selecciona el expediente actualizado.');
   await open({id:dossier,name:'',type:'',archived:0,projectCount:0});
   if(!active||!snapshot||selected?.id!==dossier)return;
   const c=snapshot.company;
   selected={id:dossier,name:c.name,type:c.type||'',archived:Number(!!c.archived),projectCount:snapshot.projects.length};
   if(wanted){
    const p=snapshot.projects.find((item:ProjectRow)=>item.id===wanted);
    if(!p)throw Error('Este proyecto ya no pertenece al expediente. Elige otro proyecto.');
    openSavedProject(p);
   }
  }catch(e){report(e)}
  finally{if(active)addressReady=true}
 }
 $effect(()=>{
  if(!production||!addressReady||busy||location.pathname!=='/admin/ev-pro-studio')return;
  const next=new URL(location.href),params=new URLSearchParams();
  if(selected&&!denied&&generation){
   params.set('expediente',selected.id);
   if(activeProject)params.set('proyecto',activeProject);
   params.set('g',generation);
  }
  if(inFinance&&!selected&&!denied)params.set('economia',navigation);
  next.hash=params.toString();
  if(next.href!==location.href)history.replaceState(history.state,'',next);
 });
 onMount(()=>{online=navigator.onLine;const guard=(e:BeforeUnloadEvent)=>{if(dirty||pending||mutationPending||busy||fieldFocused||catalogNavigationLocked){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',guard);window.addEventListener('online',networkChanged);window.addEventListener('offline',networkChanged);void startDirectory();return()=>{active=false;window.removeEventListener('beforeunload',guard);window.removeEventListener('online',networkChanged);window.removeEventListener('offline',networkChanged);clearEditor()}});
</script>
<section class="ev-studio-business h-full min-h-screen overflow-auto" class:ev-studio-v2-production={production} aria-label={production?"EV Pro Studio":"Editor selectivo V2"}>
 <header class="ev-business-header-common sticky top-0 z-10 px-4 sm:px-6 py-3"><span class="ev-business-context"><img src="/studio-engineering/favicon.svg" alt=""/>{production?'EV Pro Studio':'Studio / Expedientes V2'}</span><div class="ev-business-session"><span class="ev-business-identity"><small>{production?'Administrador':'Administrador · QA'}</small>{account.email}</span><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={()=>leave(onExit)}>Volver a Bonaire</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={()=>leave(()=>void onLogout())}>Cerrar sesión</button></div></header>
 <div class:ev-studio-directory-shell={production}>
 {#if production}<aside class="ev-studio-directory-nav" aria-label="Navegación de EV Pro Studio">
 <button class="ev-studio-directory-toggle" type="button" aria-expanded={navigationOpen} onclick={()=>navigationOpen=!navigationOpen}>☰ Menú de Studio</button>
 <div class:ev-studio-directory-links-open={navigationOpen} class="ev-studio-directory-links">
 <div class="ev-studio-directory-brand"><img src="/studio-engineering/favicon.svg" alt=""/><div><strong>ENERGÍA VITAL</strong><small>PRO STUDIO</small></div></div>
 <p class="ev-studio-directory-label">{inFinance?'GESTIÓN ECONÓMICA':'GESTIÓN DE EXPEDIENTES'}</p>
 {#each displayedMenu as item}<button type="button" class:ev-studio-directory-active={navigation===item.id} aria-current={navigation===item.id?'page':undefined} disabled={busy||dirty||!!pending||!!mutationPending||!!modal?.open||catalogNavigationLocked||historyOpen||assetLoading||((item.id==='library'||item.id==='templates')&&!generation)} onclick={()=>navigateWorkspace(item.id)}><span aria-hidden="true">{item.icon}</span>{item.label}</button>{/each}
 <p class="ev-studio-directory-label">{inFinance?'ACCESO PRIVADO':'INGENIERÍA ONLINE'}</p>
 <p class="ev-studio-directory-account">Cuenta de Bonaire<br/><small>Guardado privado por revisión</small></p>
 </div></aside>{/if}
 <main class="max-w-[1540px] mx-auto p-4 sm:p-8 space-y-4 min-w-0 ev-v2-content" class:ev-v2-dossier-open={production&&!!selected}>
 <div class="ev-business-title" class:ev-v2-detail-hero={production&&!!selected}><p>ENERGÍA VITAL · {inFinance?'ECONOMÍA':'INGENIERÍA'} {production&&selected?' / EXPEDIENTES':''}</p><h1 class="text-2xl font-bold">{individualProject?project?.name:selected?selected.name:production?(navigation==='home'?'Panel principal':displayedMenu.find(item=>item.id===navigation)?.label||'Expedientes'):'Expedientes V2'}</h1><p class="text-sm" >{inFinance?economicDescription[navigation]:navigation==='home'?'Accede a la gestión de la empresa o continúa el trabajo de ingeniería.':onOpenTechnical?(production?('Abre el proyecto en el editor completo de ingeniería. Los adjuntos se consultan cuando los necesitas.'):'Directorio de pruebas V2. Abre el proyecto seleccionado en la interfaz integral sin recuperar el espacio global.'):'Piloto de edición técnica selectiva. Gestiona datos técnicos y metadatos del expediente sin cargar el espacio global. Biblioteca y editor integral aún en desarrollo.'}</p></div>
 {#if production&&navigation==='home'&&!selected&&!catalogOpen&&!historyOpen}
 <section class="ev-studio-directory-hero"><div><p>EV Pro Studio</p><h2>Expedientes y proyectos</h2><p>Busca un cliente o crea su expediente para añadir instalaciones y abrir Ingeniería.</p></div><div class="flex flex-wrap gap-2"><button type="button" class="bg-teal-800 text-white rounded-lg px-4 py-2" disabled={busy} onclick={()=>navigateWorkspace('dossiers')}>Abrir expedientes</button>
 {#if indexRevision!==null}<button type="button" class="bg-white text-teal-900 rounded-lg px-4 py-2 font-semibold" disabled={!canManage} onclick={()=>showManagement('create')}>Crear expediente</button>{/if}</div></section>

 {/if}
 <p class="text-sm ev-v2-network" class:ev-v2-offline={!online} role="status">{online?'Red disponible · los guardados requieren confirmación del servidor':'Sin conexión · los cambios abiertos permanecen en memoria; no recargues ni cierres la página.'}</p>
 {#if error}<p role="alert" class="bg-amber-50 p-3 rounded-lg break-words">{error}</p>{/if}
 {#if notice}<p role="status" class="bg-teal-50 p-3 rounded-lg">{notice}</p>{/if}
 {#if busy}<p role="status">Consultando o guardando expediente…</p>{/if}

 {#if historyOpen}
 <section class="bg-white border rounded-xl p-4 space-y-3 ev-v2-panel" aria-label="Historial V2">
 <div class="flex flex-wrap items-center justify-between gap-2"><h2 class="font-bold">{historyDossier?'Historial y recuperación':'Expedientes retirados'}</h2><button data-bn-action="back" type="button" class="border rounded-lg px-3 py-2" disabled={busy||!!mutationPending} onclick={closeHistory}>Cerrar historial</button></div>
 <p class="text-sm text-slate-600">{historyDossier?'Revisa los cambios confirmados y recupera proyectos retirados.':'Aquí aparecen los expedientes que se quitaron del directorio. Consulta la última revisión para recuperar uno completo. Los archivados siguen en Expedientes.'}</p>
 {#if historyError}<p role="alert" class="bg-amber-50 p-2 break-words">{historyError}</p>{/if}
 {#if historyList&&!historyDetail}{#each historyList.items as item}<div class="flex flex-wrap items-center justify-between border-t py-2 gap-2"><span class="break-all">{item.name||item.revision} {item.action?'· '+item.action:''}</span><button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={()=>inspectHistory(item.id||historyDossier,item.revision)}>Consultar revisión</button></div>{/each}{#if !historyList.items.length}<p>Sin registros.</p>{/if}{#if historyList.next}<button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={()=>showHistory(historyDossier,historyList.next)}>Más registros</button>{/if}{/if}
 {#if historyDetail}{#if historyDetail.deleted&&historyDetail.revision!==historyDetail.currentRevision}<p class="text-sm">Para recuperar el expediente completo, consulta su última revisión retirada.</p>{/if}<p class="font-semibold">{historyDetail.company.name} · revisión {historyDetail.revision}</p>{#each historyDetail.projects as p (p.id)}<label class="flex items-center gap-2 border-t py-2"><input type="checkbox" checked={historyChecked.includes(p.id)} disabled={busy||!!mutationPending||historyDetail.deleted||!p.retired} onchange={e=>historyChecked=e.currentTarget.checked?[...new Set([...historyChecked,p.id])]:historyChecked.filter(x=>x!==p.id)}/>{p.name} · {p.retired?'Retirado':'Activo'}</label>{/each}<p class="text-sm">La restauración se realiza desde una revisión verificada. Los proyectos activos no se sobrescriben.</p><div class="flex flex-wrap gap-2"><button type="button" class="border rounded px-3 py-2" disabled={busy||!!mutationPending} onclick={()=>{historyDetail=null;historyChecked=[];if(!historyList)void showHistory(historyDossier)}}>Volver a revisiones</button><button type="button" class="bg-teal-800 text-white rounded px-3 py-2" disabled={busy||(!historyDetail.deleted&&!historyChecked.length)||(historyDetail.deleted&&historyDetail.revision!==historyDetail.currentRevision)} onclick={restoreHistory}>{mutationPending?'Reintentar restauración':historyDetail.deleted?'Recuperar expediente completo':'Recuperar selección'}</button>{#if mutationPending}<button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={managementCopy}>Descargar operación pendiente</button>{/if}</div>{/if}
 </section>
 {/if}
 {#if production&&inFinance&&!denied&&navigation==='economy'}
 <div class="grid sm:grid-cols-2 gap-4">
  {#each financeMenu.filter(m=>!['economy','home'].includes(m.id)) as m}
   <button type="button" class="ev-module-card text-left space-y-2 p-5 bg-white rounded-xl border" disabled={busy} onclick={()=>navigateWorkspace(m.id)}><strong class="block text-lg text-teal-800">{m.label} →</strong><span class="block text-sm">{economicDescription[m.id]}</span></button>
  {/each}
 </div>
 {:else if production&&inFinance&&!denied&&navigation==='downloads'}
 <div class="space-y-5">
  <StudioCommercial {token} downloads/>
  <section class="ev-module-card rounded-2xl border bg-white p-5 grid gap-3">
   <h2 class="text-xl font-bold">Resultados por año y proyecto</h2>
   <p>Consulta el año y elige ⋯ para descargar la selección. El informe puede contener ajustes de la sesión.</p>
   {#key generation+account.email}<StudioAnnual owner={account.email} {request} {generation} bind:locked={catalogNavigationLocked}/>{/key}
  </section>
  <section class="ev-module-card p-5 bg-white rounded-2xl border">
   <h2 class="text-xl font-bold">Presupuestos y contratos</h2>
   <p class="my-3">Elige el expediente y el proyecto para consultar los documentos y sus versiones.</p>
   <button type="button" class="admin-secondary" disabled={catalogNavigationLocked||busy} onclick={()=>navigateWorkspace('contracts')}>Buscar contrato</button>
  </section>
 </div>
 {:else if production&&inFinance&&!denied&&navigation==='products'}
 <StudioCommercial {token} bind:locked={catalogNavigationLocked}/>
 {:else if production&&inFinance&&!denied&&navigation==='contracts'}
 <StudioContractDirectory {request} {token} {generation} bind:locked={catalogNavigationLocked}/>
 {:else if production&&inFinance&&navigation==='defaults'&&!denied}
 <StudioDefaults {request} bind:locked={catalogNavigationLocked}/>
 {:else if production&&navigation==='annual'&&account.role==='admin'&&!denied}
 {#key generation+account.email}<StudioAnnual owner={account.email} {request} {generation} bind:locked={catalogNavigationLocked}/>{/key}
 {:else if production&&navigation==='tariffs'&&account.role==='admin'&&!denied}
 <section class="ev-module-card"><StudioTariffs {token} bind:locked={catalogNavigationLocked}/></section>
 {:else if catalogOpen&&catalogQa}
 {#key generation+catalogKind}<StudioV2Catalog {generation} {request} {production} initialKind={catalogKind} bind:navigationLocked={catalogNavigationLocked} onClose={()=>{catalogOpen=false;catalogNavigationLocked=false;navigation="dossiers"}}/>{/key}
 {:else if production&&!selected&&(navigation==='home'||inFinance)}
 <!-- The home and economic screens do not render the dossier directory. -->
 {:else if !selected}
 {#if !production&&catalogQa&&generation&&!denied&&!historyOpen}<button type="button" class="border rounded-lg px-3 py-2" disabled={busy||!!mutationPending||!!modal?.open} onclick={()=>{closeProjectDirectory();catalogKind="library";navigation="library";catalogOpen=true}}>{production?'Biblioteca técnica':'Abrir biblioteca V2'}</button>{/if}
 {#if indexRevision!==null}<div class="flex flex-wrap gap-2">{#if !production||navigation!=='home'}<button type="button" class="bg-teal-800 text-white rounded-lg px-4 py-2" disabled={!canManage} onclick={()=>showManagement('create')}>Nuevo expediente</button>{/if}<button type="button" class="border rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>{navigation="retired";void showHistory()}}>Expedientes retirados</button></div>{/if}
 <form class="flex flex-wrap gap-2" class:ev-original-directory-toolbar={production} onsubmit={e=>{e.preventDefault();void page('','',search,[])}}><input aria-label={production?'Buscar expedientes':'Buscar expediente V2'} placeholder="Buscar por nombre o tipo de expediente" maxlength="80" class="min-w-0 flex-1 border rounded-lg p-2" bind:value={search} disabled={busy}/><button class="border rounded-lg px-3 py-2" type="submit" disabled={busy}>Buscar</button><button class="border rounded-lg px-3 py-2" type="button" disabled={busy} onclick={()=>page('','',query,[])}>Actualizar directorio</button></form>
 <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{#each rows as r (r.id)}<article class="bg-white border rounded-xl p-3 min-w-0 break-words" class:ev-original-record={production}>{#if production}<div class="ev-card-cap"><span class="ev-original-glyph" aria-hidden="true">▦</span><button type="button" class="ev-more" aria-haspopup="dialog" aria-label={'Opciones del expediente '+r.name} onclick={()=>openActions(r)}>•••</button></div>{/if}<h2 class="font-bold">{r.name}</h2>{#if production}<span class="ev-original-chip">{r.archived?'Archivado':r.type}</span><p class="ev-original-detail">{r.projectCount} proyectos</p>{:else}<p>{r.type} · {r.projectCount} proyectos {r.archived?'· Archivado':''}</p>{/if}<button class="border rounded-lg px-3 py-2 mt-2" class:ev-original-open={production} type="button" disabled={busy||denied||historyOpen} onclick={()=>{navigation="dossiers";void open(r)}}>Abrir expediente</button>{#if !production}<button class="border rounded-lg px-3 py-2 mt-2 ml-1" type="button" disabled={busy||denied||historyOpen} aria-label={'Consultar proyectos: '+r.name} onclick={()=>{navigation="projects";void projectPage(r,"","",[],true)}}>Consultar proyectos</button>{/if}</article>{/each}</div>
 {#if projectDirectory}
 <section class="bg-white border rounded-xl p-4 space-y-3 ev-v2-panel" aria-label="Índice de proyectos V2">
  <div class="flex flex-wrap items-center justify-between gap-2"><h2 class="font-bold">Proyectos · {projectDirectory.name}</h2><button data-bn-action="back" type="button" class="border rounded px-3 py-2" disabled={busy} onclick={closeProjectDirectory}>Cerrar proyectos</button></div>
  <p class="text-sm">Consulta de nombres y estados, sin datos técnicos ni adjuntos. Abrir un proyecto consulta exclusivamente sus datos.</p>
  <form class="flex flex-wrap gap-2" onsubmit={e=>{e.preventDefault();if(projectDirectory)void projectPage(projectDirectory,'',projectSearch,[],true)}}><input aria-label="Buscar proyecto V2" maxlength="80" class="min-w-0 flex-1 border rounded p-2" bind:value={projectSearch} disabled={busy}/><button type="submit" class="border rounded px-3 py-2" disabled={busy}>Buscar proyectos</button><button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={()=>projectDirectory&&projectPage(projectDirectory,'',projectQuery,[],true)}>Actualizar proyectos</button></form>
  {#if projectDirectoryError}<p role="alert" class="bg-amber-50 rounded p-2 break-words">{projectDirectoryError}</p>{:else if !busy&&!projectRows.length}<p>No hay proyectos en esta página.</p>{/if}
  {#each projectRows as p (p.id)}<div class="flex flex-wrap items-center justify-between gap-2 border-t py-2"><div class="min-w-0 break-words"><span class="font-medium">{p.name}</span><small class="block text-slate-600">{p.status}</small></div><button type="button" class="border rounded px-3 py-2" disabled={busy} aria-label={'Abrir proyecto: '+p.name} onclick={()=>projectDirectory&&openFromDirectory(projectDirectory,p)}>{production?'Abrir proyecto en Ingeniería':'Abrir proyecto'}</button></div>{/each}
  <div class="flex gap-2"><button type="button" class="border rounded px-3 py-2" disabled={busy||!projectPrevious.length||!!projectDirectoryError} onclick={()=>projectDirectory&&projectPage(projectDirectory,projectPrevious.at(-1)||'',projectQuery,projectPrevious.slice(0,-1))}>Proyectos anteriores</button><button type="button" class="border rounded px-3 py-2" disabled={busy||!projectNext} onclick={()=>projectDirectory&&projectNext&&projectPage(projectDirectory,projectNext,projectQuery,[...projectPrevious,projectCursor])}>Proyectos siguientes</button></div>
 </section>
 {/if}
 {#if !rows.length&&!busy&&!error}<p>No hay expedientes en esta página.</p>{/if}
 <div class="flex gap-2"><button type="button" class="border rounded-lg px-3 py-2" disabled={busy||!previous.length} onclick={()=>page(previous.at(-1)||'',generation,query,previous.slice(0,-1))}>Anterior</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy||!next} onclick={()=>next&&page(next,generation,query,[...previous,cursor])}>Siguiente</button></div>
 {:else}
 <div class="flex flex-wrap gap-2 items-center ev-v2-detail-actions"><button type="button" class="border rounded-lg px-3 py-2" disabled={busy||historyOpen} onclick={discard}>{individualProject?'Volver a proyectos':'Volver al directorio'}</button>{#if !production||individualProject||dirty||pending}<button type="button" class="bg-teal-800 text-white rounded-lg px-3 py-2" disabled={busy||assetLoading||historyOpen||!dirty||conflict||!online} onclick={manualSave}>{pending?'Reintentar mismo guardado':individualProject?'Guardar proyecto':'Guardar expediente'}</button><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={backup}>Descargar copia de datos</button>{/if}<span class="text-sm">{conflict?'Conflicto · volver a consultar':pending?'Guardado sin confirmar':dirty?'Cambios pendientes':'Revisión confirmada: '+revision}</span></div>

 {#if individualProject}<div class="flex flex-wrap gap-3 items-center border rounded-lg p-3"><label class="flex items-center gap-2"><input type="checkbox" bind:checked={autoSave}/>Autoguardado del proyecto</label><span class="text-sm">{conflict?'Autoguardado bloqueado por conflicto':autoBlocked?'Guardado detenido · reintenta manualmente o recupera la conexión':!online?'Guardado pendiente de conexión':busy?'Operación en curso':autoSave&&dirty?'Autoguardado pendiente':autoSave?'Autoguardado activado':'Autoguardado desactivado'}</span></div><p class="text-sm">Edición individual · {selected.name}. La gestión estructural del expediente se realiza desde el directorio.</p>{/if}
 {#if !individualProject&&indexRevision!==null}
 {#if production}<section class="bg-white border rounded-xl p-4 space-y-3 ev-v2-panel ev-v2-contact" aria-label="Información de contacto"><h2 class="font-bold text-lg">Información de contacto</h2><div class="ev-v2-contact-grid">{#each [['Tipo','type'],['Nombre comercial','commercial'],['Representante','contact'],['Cargo','role'],['Identificación fiscal','tax'],['Teléfono','phone'],['Correo','email'],['Provincia','province'],['Municipio','municipality'],['Dirección','address']] as [label,key]}<div class="ev-v2-contact-field"><small class="text-slate-500">{label}</small><p class="break-words">{snapshot.company[key]||'Por registrar'}</p></div>{/each}</div>{#if Array.isArray(snapshot.company.contacts)&&snapshot.company.contacts.length}<h3 class="font-semibold">Contactos adicionales</h3><div class="ev-v2-contact-list">{#each snapshot.company.contacts as contact}<div><strong>{contact.name||'Contacto'}</strong><small>{contact.role||''}</small><span>{contact.contact||''}</span></div>{/each}</div>{/if}</section>{/if}
 <section class="bg-white border rounded-xl p-4 space-y-3 ev-v2-panel ev-v2-dossier-management" aria-label="Gestión del expediente">
  <div class="ev-v2-panel-heading"><h2 class="font-bold text-lg">Gestión del expediente</h2>{#if production}<button type="button" class="ev-more" aria-label="Opciones del expediente" aria-haspopup="dialog" disabled={!canManage} onclick={()=>selected&&openActions(selected)}>•••</button>{/if}</div><div class="flex flex-wrap gap-2 ev-v2-management-actions ev-packet-links"><button type="button" class="border rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>showManagement('rename')}>Editar expediente</button>{#if !production}<button type="button" class="border rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>showManagement('dossier-copy')}>Duplicar diseños</button><button type="button" class="border rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>showHistory(selected?.id||'')}>Historial y recuperación</button><button type="button" class="border rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>showManagement('archive')}>{snapshot.company.archived?'Reactivar expediente':'Archivar expediente'}</button><button type="button" class="border border-red-300 text-red-800 rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>showManagement('delete')}>Eliminar expediente</button>{/if}</div>
  <div class="flex flex-wrap justify-between items-center gap-2 ev-v2-project-heading"><h2 class="font-bold">Proyectos asociados · {snapshot.projects.length}</h2><button type="button" class="bg-teal-800 text-white rounded-lg px-3 py-2" disabled={!canManage} onclick={()=>showManagement('project-add')}>Nuevo proyecto</button></div>
  {#if production}<div class="flex flex-wrap gap-2 ev-v2-management-actions ev-packet-links">
   <button type="button" disabled={!canManage||!snapshot.projects.length} onclick={()=>openPacket('rfq')}>Cotizar con proveedor · {checked.length||snapshot.projects.length} {(checked.length||snapshot.projects.length)===1?'proyecto':'proyectos'}</button>
   <button type="button" disabled={!canManage||!snapshot.projects.length} onclick={()=>openPacket('summary')}>Resumen integral ZIP</button>

  </div>{/if}
  <label class="flex items-center gap-2 text-sm ev-v2-selection"><input type="checkbox" checked={snapshot.projects.length>0&&checked.length===snapshot.projects.length} disabled={!canManage||!snapshot.projects.length} onchange={e=>checked=e.currentTarget.checked?snapshot.projects.map((p:any)=>p.id):[]}/>Seleccionar todos los proyectos</label>
  <div class:ev-original-project-grid={production}>{#each snapshot.projects as p (p.id)}<article class="border-t py-2 flex flex-wrap items-center justify-between gap-2" class:ev-original-record={production} class:ev-v2-project-card={production}>{#if production}<div class="ev-card-cap"><span class="ev-original-glyph" aria-hidden="true">▤</span><button type="button" class="ev-more" disabled={!canManage} aria-haspopup="dialog" aria-label={'Opciones del proyecto '+p.name} onclick={()=>selected&&openActions(selected,p)}>•••</button></div>{/if}<label class="flex gap-2 items-center min-w-0"><input type="checkbox" aria-label={'Seleccionar '+p.name} checked={checked.includes(p.id)} disabled={!canManage} onchange={e=>toggleProject(p.id,e.currentTarget.checked)}/><span class="break-words font-semibold ev-v2-project-name">{p.name} <small class="text-slate-600">{p.status||'Sin estado'}</small></span></label>{#if production}<p class="ev-original-detail">{p.type||'Personalizado'} · {p.version||'Revisión 1'}<br/>{p.sites.length} instalación(es) · {p.sites.reduce((sum:number,s:any)=>sum+(Number(s.panels)||0)*(Number(s.watts)||0)/1000,0).toLocaleString('es',{maximumFractionDigits:2})} kWp FV</p>{/if}<div class="ev-v2-project-actions"><button type="button" class="border rounded px-3 py-1" disabled={!canManage} aria-label={'Editar proyecto '+p.name} onclick={()=>showManagement('project-edit',p.id)}>Editar datos</button>{#if production&&onOpenTechnical}<button type="button" class="bg-teal-800 text-white rounded px-3 py-2" disabled={!canManage} onclick={()=>openSavedProject(p)}>Abrir proyecto</button>{/if}{#if !production}<button type="button" class="border rounded px-3 py-1" disabled={!canManage} aria-label={'Duplicar '+p.name} onclick={()=>showManagement('project-copy',p.id)}>Duplicar</button><button type="button" class="border rounded px-3 py-1" disabled={!canManage} aria-label={'Alternativa '+p.name} onclick={()=>showManagement('project-variant',p.id)}>Alternativa</button>{/if}</div></article>{/each}</div>
  <div class="flex flex-wrap justify-between items-center gap-2 ev-v2-selection-footer"><span class="text-sm">{checked.length} seleccionados</span><button type="button" class="border border-red-300 text-red-800 rounded-lg px-3 py-2" disabled={!canManage||!checked.length} onclick={()=>showManagement('project-remove')}>Eliminar selección</button></div>
 </section>
 {/if}
 {#if !production||individualProject}<section class="bg-white border rounded-xl p-4 space-y-3"><div class="grid gap-3 sm:grid-cols-2"><label>Proyecto<select aria-label="Proyecto V2" class="block w-full border rounded p-2" value={projectId} disabled={individualProject||busy||historyOpen||!!pending} onchange={e=>{closePreview();resetAsset();projectId=e.currentTarget.value;siteId=snapshot.projects.find((p:any)=>p.id===projectId)?.sites[0]?.id||''}}>{#each snapshot.projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label><label>Instalación<select aria-label="Instalación V2" class="block w-full border rounded p-2" value={siteId} onchange={e=>{closePreview();resetAsset();siteId=e.currentTarget.value}} disabled={busy||historyOpen||!!pending}>{#each project?.sites||[] as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select></label></div>
 {#if site}<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{#each Object.entries(fields) as [key,rule]}<label class="text-sm font-semibold">{rule.label}<input aria-label={rule.label} type="number" min={rule.min} max={rule.max} step={rule.integer?1:'any'} value={site[key]??''} disabled={busy||historyOpen||!!pending||conflict} class="block w-full border rounded-lg p-2" onfocus={()=>fieldFocused=true} onblur={()=>fieldFocused=false} onchange={e=>change(key,e.currentTarget.value)}/></label>{/each}</div>{:else}<p>No hay instalaciones disponibles.</p>{/if}</section>
 <section class="bg-white border rounded-xl p-4 space-y-2" aria-label="Galería y propuesta visual V2"><h2 class="font-bold">Galería y propuesta visual · {visualImages.length}</h2><p class="text-sm">Solo se consulta la imagen que abras. Los demás archivos permanecen en el servidor.</p>{#each visualImages as image}<div class="flex flex-wrap items-center justify-between gap-2 border-t py-2"><span class="break-words">{image.name||'Imagen del proyecto'} · {image.type}</span><button type="button" class="border rounded px-3 py-2 cursor-zoom-in" disabled={busy||assetLoading||historyOpen} aria-label={'Ampliar imagen: '+(image.name||'Imagen del proyecto')} onclick={()=>previewImage(image)}>Ampliar imagen</button></div>{:else}<p class="text-sm">Sin imágenes referenciadas en esta instalación.</p>{/each}</section>
 <section class="bg-white border rounded-xl p-4 space-y-2" aria-label="Documentación complementaria V2">
 <h2 class="font-bold">Documentos complementarios · {documents.length}</h2><p class="text-sm">Solo se muestran los nombres registrados de esta instalación. El contenido se recupera al solicitarlo.</p>
 {#if assetLoading}<p role="status">Recuperando únicamente el archivo solicitado…</p>{/if}
 {#if assetError}<p role="alert" class="bg-amber-50 rounded p-2 break-words">{assetError}</p>{/if}
 {#if assetNotice}<p role="status" class="bg-teal-50 rounded p-2">{assetNotice}</p>{/if}
 {#each documents as file}<div class="flex flex-wrap justify-between items-center gap-2 border-t py-2"><div class="min-w-0"><p class="font-medium break-words">{file.name}</p><p class="text-xs text-slate-600">{file.publish?'Autorizado para cliente':'Privado · no autorizado para cliente'}</p></div><button type="button" class="border rounded px-3 py-2" disabled={busy||assetLoading||historyOpen} aria-label={'Descargar documento: '+file.name} onclick={()=>asset(file.data.__evAsset,file.name)}>Descargar documento</button></div>{:else}<p class="text-sm">No hay documentos con nombre en esta instalación.</p>{/each}
 <details><summary class="cursor-pointer text-sm font-medium">Otras referencias del proyecto · {otherRefs.length}</summary>{#each otherRefs as h (h)}<div class="flex flex-wrap gap-2 items-center border-t py-2"><span class="text-sm break-all">{h.slice(0,16)}…</span><button type="button" class="border rounded px-3 py-2" disabled={busy||assetLoading||historyOpen} onclick={()=>asset(h)}>Descargar adjunto</button></div>{/each}</details>
 </section>{/if}
 {/if}
 </main>
 </div>
</section>
<dialog bind:this={actions} class="ev-action-sheet" aria-labelledby="ev-sheet-title">
 <div class="ev-card-cap"><strong id="ev-sheet-title">{summaryText?'Revisar antes de enviar':actionProject?.name||actionRow?.name||'Opciones'}</strong><button type="button" aria-label="Cerrar opciones" onclick={()=>actions.close()}>×</button></div>
 {#if summaryText}
 <p>Solo se comparte este resumen. No incluye adjuntos, contactos, costos ni notas internas.</p>
 <textarea aria-label="Resumen para enviar" rows="6" readonly value={summaryText}></textarea>
 {#if typeof navigator!=='undefined'&&typeof navigator.share==='function'}<button type="button" onclick={()=>shareSummary()}>Compartir…</button>{/if}
 <button type="button" onclick={()=>shareSummary(true)}>Copiar resumen</button><span role="status">{shareResult}</span>
 {:else if actionRow}
 {#if !selected||actionProject}<button type="button" onclick={()=>dossierAction('open')}>{actionProject?'Abrir en Ingeniería':'Ver proyectos del expediente'}</button>{/if}
 {#if actionProject}

 <button type="button" onclick={()=>dossierAction('project-edit')}>Editar datos</button>
 <button type="button" onclick={()=>dossierAction('export')}>Presentación y entrega</button>
 <button type="button" onclick={()=>dossierAction('projectBackup')}>Respaldo privado del proyecto</button>
 <button type="button" onclick={()=>dossierAction('projectArchive')}>{actionProject.status==='Archivado'?'Reactivar proyecto':'Archivar proyecto'}</button>
 <button type="button" onclick={()=>dossierAction('project-copy')}>Duplicar proyecto</button>
 <button type="button" onclick={()=>dossierAction('project-variant')}>Crear alternativa</button>
 {:else}
 <button type="button" onclick={()=>dossierAction('project-add')}>Crear proyecto</button>
 <button type="button" onclick={()=>dossierAction('rename')}>Editar datos del expediente</button>
 <button type="button" onclick={()=>dossierAction('dossier-copy')}>Duplicar diseños</button>
 <button type="button" onclick={()=>dossierAction('history')}>Historial y recuperación</button>
 <button type="button" onclick={()=>dossierAction('integral')}>Respaldo integral del expediente</button>
 <button type="button" onclick={()=>dossierAction('backup')}>Copia de datos y referencias</button>
 <button type="button" onclick={()=>dossierAction('archive')}>{actionRow.archived?'Reactivar':'Archivar'}</button>
 {/if}
 <button type="button" onclick={()=>dossierAction('summary')}>Resumen integral ZIP</button>
 <button type="button" onclick={()=>dossierAction('rfq')}>Proveedor · RFQ</button>
 <button type="button" onclick={()=>dossierAction('supplier')}>Proveedores · Ver y registrar</button>
 <button type="button" onclick={()=>dossierAction('contracts')}>Contratos con clientes</button>
 <button type="button" onclick={()=>dossierAction('share')}>{actionProject?'Enviar resumen del proyecto':'Enviar resumen del expediente'}</button>
 <button type="button" class="danger" onclick={()=>dossierAction(actionProject?'project-remove':'delete')}>{actionProject?'Eliminar este proyecto':'Eliminar este expediente'}</button>
 {/if}
</dialog>
<dialog bind:this={modal} class:ev-v2-management-dialog={production} class:dossier-create={production&&(mode==='create'||mode==='rename')} class="rounded-xl border shadow-xl p-5 w-[min(94vw,560px)] max-h-[90dvh] overflow-auto backdrop:bg-slate-900/50 text-slate-900" aria-labelledby="v2-management-title" oncancel={e=>{e.preventDefault();closeManagement()}}>
 <form class="space-y-4" onsubmit={e=>{e.preventDefault();void applyManagement()}}>
  <h2 id="v2-management-title" class="text-xl font-bold">{modalTitle}</h2>
  {#if formError}<p role="alert" class="bg-amber-50 rounded p-3 break-words">{formError}</p>{/if}
  <div class:dossier-grid={production&&(mode==='create'||mode==='rename')}>
  {#if mode==='create'||mode==='rename'||mode==='dossier-copy'}<label class="block text-sm font-semibold">Tipo de expediente<select aria-label="Tipo de expediente" class="block w-full border rounded-lg p-2" bind:value={formType} disabled={busy||!!mutationPending}>{#each [...new Set(['Residencial','Empresa privada','Empresa estatal',formType])] as type}<option value={type}>{type}</option>{/each}</select></label>{/if}
  {#if mode==='create'||mode==='rename'||mode==='project-add'||mode==='project-edit'||mode==='project-copy'||mode==='project-variant'||mode==='dossier-copy'}<label class="block text-sm font-semibold">{production&&(mode==='create'||mode==='rename')?(formType==='Residencial'?'Nombre y apellidos':formType==='Empresa estatal'?'Nombre oficial de la entidad':'Razón social'):'Nombre'}<input aria-label="Nombre del registro" class="block w-full border rounded-lg p-2" maxlength="180" required bind:value={formName} disabled={busy||!!mutationPending}/></label>{/if}
  </div>
  {#if production&&(mode==='create'||mode==='rename')}
   {#if formType!=='Residencial'}
   <fieldset disabled={busy||!!mutationPending}><legend>{formType==='Empresa estatal'?'Entidad estatal':'Empresa privada'}</legend>
    <div class="dossier-grid">
     <label>Sector<select aria-label="Categoría empresarial" bind:value={formContact.category}><option value="">Seleccionar sector</option>
      {#each withExisting(sectors,formContact.category) as sector}<option value={sector}>{sector}</option>{/each}
     </select></label>
     <label>Identificación fiscal<input maxlength="500" bind:value={formContact.tax} /></label>
     <label>Representante<input maxlength="500" bind:value={formContact.contact}/></label>
     <label>Cargo<input maxlength="500" bind:value={formContact.role}/></label>
     <label class="check"><input type="checkbox" bind:checked={sameName}/>Usar el nombre del expediente como nombre comercial</label>
     {#if !sameName}<label>Nombre comercial<input maxlength="500" bind:value={formContact.commercial}/></label>{/if}
    </div>
   </fieldset>
   {/if}
   <fieldset disabled={busy||!!mutationPending}><legend>Ubicación</legend>
    <div class="dossier-grid">
     <label>Provincia<select aria-label="Provincia" value={formContact.province} onchange={e=>changeProvince(e.currentTarget.value)}>
      <option value="">Seleccionar provincia</option>
      {#each withExisting(provinces,formContact.province) as province}<option value={province}>{province}</option>{/each}
     </select></label>
     <label>Municipio<select aria-label="Municipio" disabled={!formContact.province&&!formContact.municipality} bind:value={formContact.municipality}>
      <option value="">{formContact.province?'Seleccionar municipio':'Elige primero la provincia'}</option>
      {#each withExisting(municipalities(formContact.province),formContact.municipality) as town}<option value={town}>{town}</option>{/each}
     </select></label>
     <label class="wide">{formType==='Residencial'?'Dirección de la vivienda':'Dirección de la entidad'}<input aria-label="Dirección" placeholder="Calle, número, entrecalles y localidad" maxlength="500" bind:value={formContact.address}/></label>
    </div>
   </fieldset>
   <fieldset disabled={busy||!!mutationPending}><legend>Información de contacto</legend>
    <div class="dossier-grid">
     <label>Teléfono / WhatsApp<input type="tel" maxlength="500" bind:value={formContact.phone}/></label>
     <label>Correo<input inputmode="email" maxlength="500" bind:value={formContact.email}/></label>
     <label class="check wide"><input type="checkbox" bind:checked={showNotes}/>Mostrar observaciones internas</label>
     {#if showNotes}<label class="wide">Observaciones internas<textarea maxlength="4000" bind:value={formContact.notes}></textarea></label>{/if}
    </div>
   </fieldset>
   <div class="space-y-2"><h3 class="font-semibold">Contactos adicionales</h3>{#each formContacts as c,i}<div class="grid gap-2 border-t pt-3"><label>Nombre<input class="border rounded p-2 w-full" maxlength="500" bind:value={c.name} disabled={busy||!!mutationPending}/></label><label>Cargo<input class="border rounded p-2 w-full" maxlength="500" bind:value={c.role} disabled={busy||!!mutationPending}/></label><label>Teléfono / correo<input class="border rounded p-2 w-full" maxlength="500" bind:value={c.contact} disabled={busy||!!mutationPending}/></label><button type="button" class="border rounded p-2" disabled={busy||!!mutationPending} onclick={()=>formContacts=formContacts.filter((_,j)=>j!==i)}>Quitar contacto</button></div>{/each}<button type="button" class="border rounded p-2" disabled={busy||!!mutationPending||formContacts.length>=100} onclick={()=>formContacts=[...formContacts,{name:'',role:'',contact:''}]}>+ Contacto</button></div>
  {/if}
 {#if production&&mode==='project-add'}<label class="block text-sm font-semibold">Tipo de proyecto<select aria-label="Tipo de proyecto" class="block w-full border rounded p-2" bind:value={formProjectType} disabled={busy||!!mutationPending}>{#each projectTypes as t}<option value={t}>{t}</option>{/each}</select></label><label class="block text-sm font-semibold">Objetivo<textarea class="block w-full border rounded p-2" maxlength="4000" bind:value={formObjective} disabled={busy||!!mutationPending}></textarea></label><label class="block text-sm font-semibold">Instalación principal<input class="block w-full border rounded p-2" maxlength="160" required bind:value={formSite} disabled={busy||!!mutationPending}/></label><fieldset class="border rounded p-3 space-y-2"><legend>Instalaciones adicionales</legend>{#each formBranches as _,i}<div class="flex gap-2"><input aria-label={'Instalación adicional '+(i+1)} class="min-w-0 flex-1 border rounded p-2" required maxlength="160" bind:value={formBranches[i]} disabled={busy||!!mutationPending}/><button type="button" class="border rounded px-2" disabled={busy||!!mutationPending} onclick={()=>formBranches=formBranches.filter((_,j)=>j!==i)}>Quitar</button></div>{/each}<button type="button" class="border rounded p-2" disabled={busy||!!mutationPending||formBranches.length>=49} onclick={()=>formBranches=[...formBranches,'']}>+ Agregar instalación</button></fieldset><fieldset class="border rounded p-3 space-y-2"><legend>Soluciones del proyecto</legend>{#each solutionModules as m}<label class="flex gap-2 items-center"><input type="checkbox" value={m} bind:group={formModules} disabled={busy||!!mutationPending}/>{m}</label>{/each}</fieldset>{/if}
 {#if mode==='project-add'}<fieldset class="border rounded-lg p-3 space-y-2"><legend class="text-sm font-semibold px-1">Alcance de la instalación principal</legend><label class="flex items-center gap-2"><input type="checkbox" bind:checked={formElectrical} disabled={busy||!!mutationPending}/> Ingeniería eléctrica</label><label class="flex items-center gap-2"><input type="checkbox" bind:checked={formCivil} disabled={busy||!!mutationPending}/> Ingeniería civil</label><label class="flex items-center gap-2"><input type="checkbox" bind:checked={formDevelopment} disabled={busy||!!mutationPending}/> Desarrollo de ingeniería</label><p class="text-sm text-slate-600">Puedes cambiar el alcance más adelante. Desmarcar una disciplina no elimina datos ni impide consultarlos.</p></fieldset>{/if}
  {#if mode==='project-edit'}<label class="block text-sm font-semibold">Estado<select aria-label="Estado del proyecto" class="block w-full border rounded-lg p-2" bind:value={formStatus} disabled={busy||!!mutationPending}>{#each [...new Set(['Borrador','En revisión','Aprobado','Entregado','Archivado',formStatus])] as status}<option value={status}>{status}</option>{/each}</select></label>{/if}
  {#if ['project-copy','project-variant','dossier-copy'].includes(mode)}<p class="text-sm">Copia solamente parámetros técnicos compatibles. No incluye documentos, adjuntos, costos, contactos, contratos, aprobaciones ni historial. Revisa cargas y materiales antes de utilizar el nuevo diseño.</p>{/if}
  {#if mode==='archive'}<p>¿Confirmas {snapshot?.company?.archived?'reactivar':'archivar'} el expediente {selected?.name}?</p>{/if}
  {#if mode==='project-remove'||mode==='delete'}<div class="border border-red-200 bg-red-50 rounded-lg p-3 space-y-2"><p class="font-semibold">¿Confirmas retirar {mode==='delete'?'el expediente completo y sus '+(snapshot?.projects?.length||0)+' proyectos':checked.length+' proyectos'}?</p><div class="max-h-44 overflow-auto">{#each (snapshot?.projects||[]).filter((p:any)=>mode==='delete'||checked.includes(p.id)) as p (p.id)}<p class="break-words">{p.name}</p>{/each}</div><p class="text-sm">Los registros dejarán de aparecer en la lista activa. Se conserva el historial; los vínculos comerciales pueden impedir la operación.</p></div>{/if}
  {#if mutationPending}<p class="text-sm">La operación no está confirmada. Reintenta exactamente el mismo envío o descarga una copia privada.</p><button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={managementCopy}>Descargar operación pendiente</button>{/if}
  <div class="flex flex-wrap gap-2 justify-end dossier-actions"><button data-bn-action="back" type="button" class="border rounded-lg px-3 py-2" disabled={busy||!!mutationPending} onclick={closeManagement}>Cancelar</button><button type="submit" class={mode==='delete'||mode==='project-remove'?'bg-red-700 text-white rounded-lg px-4 py-2':'bg-teal-800 text-white rounded-lg px-4 py-2'} disabled={busy||(!mutationPending&&!canManage)}>{busy?'Confirmando…':mutationPending?'Reintentar operación':mode==='delete'||mode==='project-remove'?'Confirmar eliminación':'Confirmar'}</button></div>
 </form>
</dialog>

<dialog bind:this={previewDialog} class="rounded-xl border shadow-xl p-4 w-[min(94vw,1100px)] max-h-[94dvh] overflow-auto backdrop:bg-slate-900/80 bg-slate-900 text-white" aria-labelledby="v2-preview-title" oncancel={e=>{e.preventDefault();closePreview()}}>
 <header class="flex items-center justify-between gap-3"><h2 id="v2-preview-title" class="font-bold break-words">{previewName}</h2><button data-bn-action="back" type="button" class="border rounded px-3 py-2" onclick={closePreview}>Cerrar visor</button></header>
 {#if previewLoading}<p role="status" class="p-4">Recuperando únicamente esta imagen…</p>{:else if previewError}<p role="alert" class="p-4">{previewError}</p>{:else if previewData}
 <div class="flex flex-wrap items-center gap-2 py-3"><button type="button" class="border rounded px-3 py-2" disabled={previewZoom<=1} onclick={()=>previewZoom=Math.max(1,previewZoom-.5)}>Reducir zoom</button><button type="button" class="border rounded px-3 py-2" onclick={()=>previewZoom=1}>Ajustar</button><button type="button" class="border rounded px-3 py-2" disabled={previewZoom>=4} onclick={()=>previewZoom=Math.min(4,previewZoom+.5)}>Aumentar zoom</button><span aria-live="polite">{Math.round(previewZoom*100)}%</span></div>
 <div class="overflow-auto max-h-[70dvh]"><div style:width={(previewZoom*100)+'%'}><img src={previewData} alt={previewName} class="block w-full h-auto" onerror={()=>{previewData='';previewError='No se pudo mostrar esta imagen.'}}/></div></div>
 {/if}
</dialog>

<style>
 .ev-card-cap{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}
 .ev-card-cap strong{overflow-wrap:anywhere;font-size:18px}
 .ev-more{min-width:44px;letter-spacing:2px;background:#ecf7f3;color:#086751;border-radius:10px;border:1px solid #cee5dc;padding:5px 9px}
 .ev-action-sheet{position:fixed;margin:auto;inset:0;max-height:89dvh;overflow:auto;width:min(94vw,410px);border:1px solid #cbded9;border-radius:16px;padding:18px;background:white;color:#12373a}
 .ev-action-sheet[open]{display:grid;gap:7px}
 .ev-action-sheet::backdrop{background:#102f3688}
 .ev-action-sheet button{min-height:40px;padding:8px 13px;text-align:left;font-weight:600;border:1px solid #d6e5e1;border-radius:9px;background:#f7fbfa}
 .ev-action-sheet button:hover,.ev-action-sheet button:focus-visible{background:#dff4ed}
 .ev-action-sheet .danger{color:#9a3129}
 .ev-action-sheet textarea{width:100%;padding:10px;border:1px solid #cbded9;border-radius:8px}

 dialog.dossier-create {width:min(94vw,760px);max-height:92dvh}
 .dossier-create legend {font-weight:700;color:#136058;padding:0 6px}
 .dossier-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:end}
 .dossier-grid .wide {grid-column:1 / -1}
 .dossier-grid label {font-size:.87rem;font-weight:600;min-width:0}
 .dossier-grid :is(select,input:not([type=checkbox]),textarea) {display:block;width:100%;border:1px solid #c7d7d6;border-radius:8px;padding:9px;color:#183139;font-weight:400}
 .dossier-grid .check {display:flex;align-items:center;gap:9px;min-height:40px;cursor:pointer}
 .check input {width:17px;height:17px;flex:none;accent-color:#08786b}
 .dossier-actions {position:sticky;bottom:-1.25rem;padding:12px 0;background:white;border-top:1px solid #d9e5e4;z-index:2}
 @media(max-width:620px){.dossier-grid{grid-template-columns:minmax(0,1fr)}}
</style>

{#if packet&&selected&&snapshot&&canManage}
 <DossierPacket {token} {generation} {snapshot} {revision} {request} mode={packet.mode} initial={packet.projects} onClose={()=>packet=null}/>
{/if}
