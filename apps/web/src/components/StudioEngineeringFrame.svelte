<script lang="ts">
 import {askEditor as askStudioDialog} from '../lib/proview/dialog.js';
 const askStudio=(text:string)=>askStudioDialog(text,{titleText:'Bonaire · Confirmación',accept:'Confirmar'});
 import {askEditor} from '../lib/proview/dialog.js';
 async function proviewDecision(message:string){
  const serial=proviewReadSerial,run=epoch,preview=proviewPreview,site=proviewSite,revision=scopedProjectRevision;
  const ok=await askEditor(message);
  return !!ok&&serial===proviewReadSerial&&run===epoch&&preview===proviewPreview&&site===proviewSite&&revision===scopedProjectRevision;
 }
 import {onMount,onDestroy,type Snippet} from 'svelte';
 import '../lib/studio-visual.css';
 import {MAX_SCOPED_DESIGN_BYTES} from '../lib/proview/design-capacity.js';
 import {proviewCapability} from '../lib/proview/release-policy.js';
 import StudioContracts from './StudioContracts.svelte';
 import {apiRequest,ADMIN_TOKEN_KEY} from '../lib/api';
 import {transport} from '../lib/engineering-assets.js';
 import {createCache,unpack,pack} from '../lib/engineering-assets.js';
 import {STUDIO_RELEASE} from '../lib/studio-release';
 import {dossierPath,validateDossier,projectPath,validateProject,attachmentRefs,loadAttachment,prepareScopedAssetEdits,scopedSiteKeys,prepareProjectWrite,confirmedWrite,prepareScopedAlternative,mutationPath,historyPath,validateScopedHistory,privateProjectZip,privateDisciplineReport,supplierRequestDraft} from '../lib/studio-v2-editor.js';
 import StudioReportOutput from './StudioReportOutput.svelte';
 import StudioQuickDirectory from './StudioQuickDirectory.svelte';
 import {engineeringHash,parseStudioRoute,studioHash,type StudioRoute} from '../lib/studio-route.js';
 import {outputRequest,type OutputRequest,type OutputResult} from '../lib/studio-report-output';
 let {token,business,onExit,onLogout,account,onBusinessOpen,quickDirectory=false,urlRouting=false,inspection}:{token:string;business:Snippet<[string,string]>;onExit:()=>void;onLogout:()=>Promise<void>;account:{email:string;role:string};onBusinessOpen?:(section:string)=>Promise<void>;quickDirectory?:boolean;urlRouting?:boolean;inspection?:{dossier:string;generation:string;project?:string;companyName?:string;globals?:boolean;catalogWrites?:boolean;projectEdits?:boolean;projectOutputs?:boolean;production?:boolean;startView?:'export'|'projectBackup'}}=$props();
 let directoryOpen=$state(false);
 let frame:HTMLIFrameElement|undefined=$state(),opened=$state(false),busy=$state(false),error=$state(''),workspaceError=$state(''),startupProgress=$state({done:0,total:0}),startupElapsed=$state(0);
 let port:MessagePort|null=null,epoch=0,loads=0,operations=$state(0),firstRead:any=null,connected=false,closePending=$state(false);
 let section=$state('engineering'),commercialProject=$state('');
 // The outer page owns history; the sandbox may only send validated route IDs.
 let engineeringRoute='#/home',committedHash='',routeSerial=0,routePending:{id:number;target:StudioRoute;previous:string}|null=null;
 let routeTimer:ReturnType<typeof setTimeout>|undefined;
 let initialBusiness=false,routeInitialized=false;
 const routing=()=>urlRouting&&!inspection&&account.role==='admin';
 function writeRoute(next:StudioRoute,mode:'push'|'replace'='push'){
  if(!routing())return;const hash=studioHash(next);if(!hash)return;
  committedHash=hash;if(location.hash!==hash)history[mode==='push'?'pushState':'replaceState'](null,'',location.pathname+location.search+hash);
 }
 function restoreAddress(){if(routing()&&committedHash&&location.hash!==committedHash)history.replaceState(null,'',location.pathname+location.search+committedHash)}
 function showBusiness(next:{section:string;project:string},mode:'push'|'replace'='push'){
  commercialProject=next.project;section=next.section;workspaceError='';writeRoute({kind:'business',section,project:commercialProject},mode);
  if(!['contracts','residential'].includes(section))void onBusinessOpen?.(section);
 }
 function showEngineering(){if(teamLocked){workspaceError='Confirma o resuelve la operación de colaboración antes de salir.';return}initialBusiness=false;section='engineering';commercialProject='';writeRoute({kind:'engineering',route:engineeringRoute});}
 async function requestRoute(next:StudioRoute){
  if(proviewExclusive||proviewOpening||routePending||operations||reportOutput||closePending||busy||teamLocked){restoreAddress();workspaceError='Termina la operación actual antes de cambiar de pantalla.';return}
  if(section!=='engineering'&&next.kind!=='business'&&businessInputChanged&&!await askStudio('¿Salir de esta pantalla comercial? Los cambios de formulario sin guardar se perderán.')){restoreAddress();return}
  if(section!=='engineering'&&next.kind==='business'&&(next.section!==section||next.project!==commercialProject)&&businessInputChanged&&!await askStudio('¿Cambiar de pantalla comercial? Los cambios de formulario sin guardar se perderán.')){restoreAddress();return}
  if(next.kind==='directory'&&directoryOpen){writeRoute(next,'replace');return}
  if(next.kind==='business'&&opened&&section===next.section&&commercialProject===next.project){writeRoute(next,'replace');return}
  if(!opened&&!directoryOpen){restoreAddress();return}
  if(directoryOpen){businessInputChanged=false;directoryOpen=false;applyRoute(next);return}
  if(!port){restoreAddress();workspaceError='El editor aún no está conectado.';return}
  const id=++routeSerial;routePending={id,target:next,previous:committedHash};
  port.postMessage({type:'studio-route-request',id,route:next.kind==='engineering'?next.route:null});
  routeTimer=setTimeout(()=>{routePending=null;restoreAddress();workspaceError='No se confirmó el cambio de ruta.'},8000);
 }
 function applyRoute(next:StudioRoute){
  businessInputChanged=false;
  if(next.kind==='directory'){close();directoryOpen=true;writeRoute(next,'replace');return}
  if(next.kind==='engineering'){engineeringRoute=next.route;section='engineering';commercialProject='';initialBusiness=false}
  else{initialBusiness=true;showBusiness(next,'replace')}
  writeRoute(next,'replace');if(!opened)void open();
 }
 function addressChanged(){
  // Browsers may emit popstate and hashchange for the same history traversal.
  if(!routing()||!routeInitialized||routePending||location.hash===committedHash)return;
  if(!location.hash){requestRoute(quickDirectory?{kind:'directory'}:{kind:'engineering',route:'#/home'});return}
  const next=parseStudioRoute(location.hash);if(!next){restoreAddress();workspaceError='Ruta de Studio inválida.';return}
  requestRoute(next);
 }
 let businessInputChanged=false;
 let teamLocked=$state(false);
 function markBusinessInput(){if(section!=='engineering')businessInputChanged=true}
 function warnBeforeUnload(event:BeforeUnloadEvent){if(businessInputChanged||teamLocked||operations||proviewExclusive||proviewOpening||routePending||reportOutput||scopedEditPending||scopedAlternativePending||projectCatalogPending){event.preventDefault();event.returnValue=''}}
 function initializeRoute(){
  if(!routing()){if(quickDirectory)directoryOpen=true;else void open();return}
  const requested=parseStudioRoute(location.hash);
  const next=requested||(quickDirectory?{kind:'directory'}:{kind:'engineering',route:'#/home'}) as StudioRoute;
  routeInitialized=true;
  if(next.kind==='directory'){directoryOpen=true;writeRoute(next,'replace');return}
  applyRoute(next);
 }
 let reportOutput=$state.raw<OutputRequest|null>(null),finishOutput:((result:OutputResult)=>void)|null=null;
 function closeOutput(result:OutputResult){const resolve=finishOutput;finishOutput=null;reportOutput=null;qaPreviewOnly=false;qaPrivatePdf=false;verifyOutput=undefined;resolve?.(result)}
 let attachmentCache=createCache();
 let scopedProjectRevision=$state('');
 let proviewPreview=$state.raw<any>(null),proviewError=$state(''),proviewImportBusy=$state(false);
 let proviewReadSerial=0;
 let proviewFrame:HTMLIFrameElement|undefined=$state();
 let proviewEmbedded=$state.raw<{url:string;raw:string|null;revision:string;site:string;epoch:number}|null>(null);
 let proviewInitialized=$state(false),proviewInitSent=false,proviewInitNonce='';
 let proviewInitTimer:ReturnType<typeof setTimeout>|undefined;
 function resetProviewInit(){clearTimeout(proviewInitTimer);proviewInitialized=false;proviewInitSent=false;proviewInitNonce=''}
 let proviewOpening=$state(false),proviewExclusive=$state(false);
 let initialViewUsed=false;
 let proviewSaving=$state(false),proviewSavePending=$state(false),proviewSaveBlocked=$state(false);
 let exitAfterSave=false;
 let saveInventory=$state('only'),saveElectrical=$state(false);
 function saveDialog(node:HTMLDialogElement){
  saveInventory=proviewPreview?.added?.length&&!proviewPreview.inventoryError?'new':'only';
  saveElectrical=false;node.showModal();
  return {destroy(){node.close()}};
 }
 function cancelReview(){if(proviewSaving||proviewSavePending)return;proviewPreview=null;proviewError='';proviewNotice='';proviewFrame?.focus()}
 let proviewSaveChoice=false,proviewSyncChoice=false,proviewElectricalChoice=false;
 let sharedCatalog:ReturnType<typeof import('../lib/proview/shared-catalog.js').createSharedCatalogSession>|null=null;
 let sharedCatalogBusy=$state(false),sharedCatalogPending=$state(false);
 function resetSharedCatalog(){sharedCatalog?.close();sharedCatalog=null;sharedCatalogBusy=false;sharedCatalogPending=false}
 let proviewSaveSession:ReturnType<typeof import('../lib/proview/studio-design-assets.js').createStudioDesignAssetSession>|null=null;
 // Production remains disabled by the release script until exact acceptance evidence.
 const proviewAccess=()=>proviewCapability({env:{
  DEV:import.meta.env.DEV,MODE:import.meta.env.MODE,VITE_QA_MODE:import.meta.env.VITE_QA_MODE,
  VITE_API_URL:import.meta.env.VITE_API_URL,VITE_PROVIEW_QA_WRITE_ENABLED:import.meta.env.VITE_PROVIEW_QA_WRITE_ENABLED,
  VITE_STUDIO_UI_ENABLED:import.meta.env.VITE_STUDIO_UI_ENABLED,VITE_STUDIO_V2_PRODUCTION_ENABLED:import.meta.env.VITE_STUDIO_V2_PRODUCTION_ENABLED,
  VITE_PROVIEW_PRODUCTION_ENABLED:import.meta.env.VITE_PROVIEW_PRODUCTION_ENABLED
 },origin:location.origin,inspection,role:account.role});
 const proviewWriteAllowed=()=>proviewAccess().write;
 const proviewLabel=(label:string)=>proviewAccess().production?label:label+' QA';
 function resetProviewSave(){proviewSaveSession?.close();proviewSaveSession=null;proviewSaving=false;proviewSavePending=false;proviewSaveBlocked=false}
 let proviewSwitchTimer:ReturnType<typeof setTimeout>|undefined;
 function cancelProviewSwitch(){clearTimeout(proviewSwitchTimer);proviewOpening=false}
 function requestProviewOpen(){
  if(proviewOpening||proviewExclusive)return;
  if(!proviewAccess().read||!inspection?.project||account.role!=='admin'){
   workspaceError='ProView no está habilitado para esta sesión. Abre un proyecto desde EV Pro Studio en bnergiv.com con una cuenta de administrador.';return;
  }
  if(reportOutput||closePending||!opened||section!=='engineering'||teamLocked){
   workspaceError='Cierra el informe o termina la operación actual antes de abrir ProView.';return;
  }
  const run=epoch,until=Date.now()+12000;
  workspaceError='';proviewError='';proviewNotice='';proviewOpening=true;
  function stop(reason:string){cancelProviewSwitch();proviewError=reason}
  function verify(){
   if(!proviewOpening||run!==epoch)return;
   if(sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token){stop('La sesión cambió. Vuelve a iniciar sesión para abrir ProView.');return}
   if(!port||!connected||firstRead!==null||operations||scopedEditBusy||scopedOutputBusy||projectCatalogBusy){
    if(Date.now()>=until){stop('Ingeniería aún está ocupada. Espera a que termine la carga y vuelve a pulsar ProView en Ingeniería.');return}
    proviewSwitchTimer=setTimeout(verify,150);return;
   }
   if(scopedEditPending||scopedAlternativePending||projectCatalogPending||teamLocked){
    stop('Hay un guardado pendiente. Confirma los cambios en Ingeniería antes de abrir ProView.');return;
   }
   if(!proviewLink()){stop('El proyecto necesita una instalación para abrir ProView.');return}
   if(!proviewPreviewAllowed()){stop('No se pudo confirmar el proyecto. Vuelve a abrirlo desde Expedientes.');return}
   try{port.postMessage({type:'check-close'})}
   catch{stop('Se perdió la comunicación con Ingeniería. Vuelve a abrir el proyecto.');return}
   proviewSwitchTimer=setTimeout(()=>stop('Ingeniería no respondió. Vuelve a pulsar ProView en Ingeniería.'),8000);
  }
  verify();
 }
 async function returnFromProview(){
  if(proviewSaving||proviewSavePending||sharedCatalogBusy||sharedCatalogPending){proviewError='Confirma o reintenta el guardado antes de cerrar.';return}
  cancelProviewSwitch();proviewExclusive=false;close();await open();
 }
 let proviewNotice=$state('');
 function clearProviewPreview(){resetSharedCatalog();resetProviewSave();resetProviewInit();proviewEmbedded=null;proviewNotice='';proviewReadSerial++;proviewPreview=null;proviewError='';proviewImportBusy=false;}
 function proviewPreviewAllowed(){return proviewAccess().read&&!!inspection?.project&&account.role==='admin'&&opened&&section==='engineering'&&!reportOutput&&!closePending&&operations===0&&!!scopedProjectSource&&sessionStorage.getItem(ADMIN_TOKEN_KEY)===token;}
 async function previewProviewFile(event:Event){
  const input=event.currentTarget as HTMLInputElement,file=input.files?.[0];input.value='';clearProviewPreview();
  if(!file)return;
  const serial=proviewReadSerial,rev=scopedProjectRevision,site=proviewSite,run=epoch;
  try{
   if(!proviewPreviewAllowed()||!inspection?.project)throw Error('Vista previa QA no disponible');
   if(file.size>MAX_SCOPED_DESIGN_BYTES)throw Error('Paquete vinculado supera 8 MiB');
   proviewImportBusy=true;
   const scope={dossier:inspection.dossier,project:inspection.project,generation:inspection.generation,site};
   const [{decodeScopedLocalProject},{prepareInventoryTransfer},{default:schema},bytes]=await Promise.all([import('../lib/proview/local-scope.js'),import('../lib/proview/studio-inventory.js'),import('../../../../docs/proview/material-package.schema.json'),file.arrayBuffer()]);
   if(serial!==proviewReadSerial||run!==epoch||rev!==scopedProjectRevision||site!==proviewSite||!proviewPreviewAllowed())return;
   const design=decodeScopedLocalProject(new Uint8Array(bytes),schema,scope);
   const preview=prepareInventoryTransfer({project:scopedProjectSource,scope,scene:design.scene,library:design.library});
   proviewPreview={added:preview.added,changed:preview.changed,removed:preview.removed,unchanged:preview.unchanged,revision:rev,site,change:preview.change};
  }catch(e){if(serial===proviewReadSerial)proviewError=(e as Error).message}
  finally{if(serial===proviewReadSerial)proviewImportBusy=false}
 }
 async function recoverProviewDesign(){
  if(!proviewExclusive)return;
  clearProviewPreview();
  const serial=proviewReadSerial,rev=scopedProjectRevision,site=proviewSite,run=epoch;
  if(!proviewPreviewAllowed()||!inspection?.project||!proviewLink()){proviewError='No se pudo confirmar la instalación. Vuelve a abrir el proyecto.';return}
  proviewImportBusy=true;
  const scope={dossier:inspection.dossier,project:inspection.project,generation:inspection.generation,site};
  const current=()=>serial===proviewReadSerial&&run===epoch&&rev===scopedProjectRevision&&site===proviewSite&&proviewPreviewAllowed()&&inspection?.dossier===scope.dossier&&inspection?.project===scope.project&&inspection?.generation===scope.generation;
  try{
   const [{readStudioDesignAsset},{encodeScopedLocalProject},{default:schema}]=await Promise.all([import('../lib/proview/studio-design-assets.js'),import('../lib/proview/local-scope.js'),import('../../../../docs/proview/material-package.schema.json')]);
   if(!current())return;
   const latest=validateProject(await apiRequest(projectPath(scope.dossier,scope.project,scope.generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),scope.dossier,scope.project,scope.generation);
   if(!current())return;
   if(latest.revision!==rev)throw Error('El proyecto cambió. Vuelve a abrir la inspección.');
   const recovered=await readStudioDesignAsset({result:latest,scope,schema,authorize:current,request:path=>apiRequest(path,{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)})});
   if(!current())return;
   
   if(recovered.design){
   const check=validateProject(await apiRequest(projectPath(scope.dossier,scope.project,scope.generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),scope.dossier,scope.project,scope.generation);
   if(!current())return;
   if(check.revision!==rev)throw Error('El proyecto cambió durante la recuperación. Vuelve a abrirlo.');
   }
   const raw=recovered.design?encodeScopedLocalProject(recovered.design.scene,recovered.design.library,scope):null;
   resetProviewInit();
   proviewEmbedded={url:proviewLink(),raw,revision:rev,site,epoch:run};
   proviewInitTimer=setTimeout(()=>{if(current()&&!proviewInitSent&&!proviewInitialized)proviewError='El visor no terminó de cargar. Comprueba la conexión y reintenta.'},30000);
   proviewNotice=raw?'Diseño privado recuperado en ProView.':'Instalación sin diseño: editor nuevo.';

   }catch(e){if(current())proviewError='No se pudo abrir ProView. '+((e as Error).message||'Comprueba la conexión.')}
  finally{if(serial===proviewReadSerial){
   proviewImportBusy=false;
   if(proviewExclusive&&!proviewEmbedded&&!proviewError)proviewError='La sesión o el proyecto cambió durante la carga. Vuelve a abrir el proyecto.';
  }}
 }
 function embeddedCurrent(){
  const e=proviewEmbedded;
  return !!e&&e.epoch===epoch&&e.revision===scopedProjectRevision&&e.site===proviewSite&&e.url===proviewLink()&&proviewPreviewAllowed();
 }
 function electricalPlan(project=scopedProjectSource,site=proviewSite){const row=project?.sites?.find((s:any)=>s.id===site);return row&&Number.isFinite(row.panels)&&Number.isFinite(row.watts)?{panels:row.panels,watts:row.watts}:null}
 function initializeProviewFrame(){
  if(!embeddedCurrent()||!proviewFrame?.contentWindow){proviewError='Se perdió la conexión con la instalación. Vuelve a abrir el proyecto.';return}
  clearTimeout(proviewInitTimer);
  if(proviewInitSent){clearTimeout(proviewInitTimer);proviewInitialized=false;proviewError='El editor cambió de documento. Conserva el respaldo y vuelve a abrir la inspección.';return}
  proviewError='';proviewInitSent=true;proviewInitNonce=crypto.randomUUID();
  proviewInitTimer=setTimeout(()=>{proviewError='No se confirmó la recuperación del diseño. Cierra el editor y vuelve a abrirlo.';proviewInitNonce=''},30000);
  proviewFrame.contentWindow.postMessage({type:'proview-initialize',nonce:proviewInitNonce,raw:proviewEmbedded!.raw,production:proviewAccess().production,sharedCatalog:inspection?.catalogWrites===true&&proviewWriteAllowed(),electrical:electricalPlan()},location.origin);
 }
 async function closeEmbeddedProview(){
  if(proviewSaving||proviewSavePending||sharedCatalogBusy||sharedCatalogPending){proviewError='Hay un guardado pendiente. Reintenta la misma operación.';return}
  if(await proviewDecision('¿Cerrar ProView? Exporta el proyecto completo antes de cerrar si deseas conservar los cambios locales.'))void returnFromProview();
 }
 async function receiveSharedCatalog(event:MessageEvent){
  const data=event.data,source=event.source as Window|null,run=epoch,serial=proviewReadSerial;
  if(!embeddedCurrent()||!proviewInitialized||!inspection?.catalogWrites||!proviewWriteAllowed()||!source||sharedCatalogBusy||proviewSaving||proviewSavePending||proviewImportBusy||proviewPreview||!['load','add','retry','reconcile'].includes(data.action)||typeof data.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(data.id))return;
  const generation=inspection.generation;
  const current=()=>run===epoch&&serial===proviewReadSerial&&embeddedCurrent()&&proviewInitialized&&inspection?.generation===generation&&inspection.catalogWrites===true&&proviewWriteAllowed()&&sessionStorage.getItem(ADMIN_TOKEN_KEY)===token;
  const reply=(value:Record<string,unknown>)=>{if(current())source.postMessage({type:'proview-shared-result',id:data.id,...value},location.origin)};
  sharedCatalogBusy=true;
  try{
   if(!sharedCatalog){
    const [{createSharedCatalogSession},{default:schema}]=await Promise.all([import('../lib/proview/shared-catalog.js'),import('../../../../docs/proview/material-package.schema.json')]);
    if(!current())return;
    sharedCatalog=createSharedCatalogSession({generation,schema,request:async(path:string,options:{method:string;body?:string})=>{
     if(!current()||path!=='/v2/engineering/globals/catalog?generation='+encodeURIComponent(generation)||!['GET','PUT'].includes(options.method))throw Error('Catálogo no autorizado');
     const response=await fetch('/api/studio'+path,{method:options.method,body:options.body,headers:{...auth(),'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
     const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error||'Catálogo no confirmado'),{status:response.status});
     return result;
    }});
    await sharedCatalog.load();
   }
   let rows;
   if(data.action==='add'){
    if(!['proview-material','proview-assembly'].includes(data.kind)||typeof data.raw!=='string'||new TextEncoder().encode(data.raw).length>1024*1024)throw Error('Paquete inválido');
    rows=await sharedCatalog.add({kind:data.kind,raw:data.raw,name:data.name});
   }else if(data.action==='retry'){rows=await sharedCatalog.retry()}
   else if(data.action==='reconcile'){
    if(!await proviewDecision('¿Consultar la revisión actual? Una operación sin respuesta podría haberse guardado. Comprueba el catálogo antes de repetirla.'))throw Error('Consulta cancelada');
    if(!current()||!sharedCatalog)return;
    sharedCatalog.close();sharedCatalog=null;sharedCatalogPending=false;reply({ok:true,reload:true,rows:[]});return;
   }else rows=await sharedCatalog.load();
   if(current()){sharedCatalogPending=!!sharedCatalog.status().pendingOperation;reply({ok:true,rows,pending:sharedCatalogPending})}
  }catch(e){if(current()){sharedCatalogPending=!!sharedCatalog?.status().pendingOperation;reply({ok:false,error:(e as Error).message,pending:sharedCatalogPending,blocked:!!sharedCatalog?.status().blocked})}}
  finally{if(run===epoch)sharedCatalogBusy=false}
 }
 async function receiveProviewReview(event:MessageEvent){
  if(event.origin!==location.origin||event.source!==proviewFrame?.contentWindow)return;
  if(event.data?.type==='proview-exit'&&proviewInitialized&&embeddedCurrent()&&!proviewPreview){await closeEmbeddedProview();return}
  if(event.data?.type==='proview-shared-request'){await receiveSharedCatalog(event);return}
  if(event.data?.type==='proview-initialized'||event.data?.type==='proview-init-error'){
   if(!embeddedCurrent()||!proviewInitNonce||event.data.nonce!==proviewInitNonce)return;
   clearTimeout(proviewInitTimer);proviewInitNonce='';
   proviewInitialized=event.data.type==='proview-initialized';
   if(!proviewInitialized)proviewError='No se pudo recuperar el diseño. No se permite guardar hasta reabrir la inspección.';
   return;
  }
  if(!embeddedCurrent()||!proviewInitialized||event.origin!==location.origin||event.source!==proviewFrame?.contentWindow||event.data?.type!=='proview-review'||typeof event.data.raw!=='string'||!inspection?.project||proviewImportBusy||proviewSaving||proviewSavePending||proviewSaveBlocked||sharedCatalogBusy||sharedCatalogPending)return;
  const raw=event.data.raw,serial=proviewReadSerial,rev=scopedProjectRevision,site=proviewSite;
  proviewImportBusy=true;proviewError='';proviewPreview=null;
  try{
   if(new TextEncoder().encode(raw).length>MAX_SCOPED_DESIGN_BYTES)throw Error('Paquete vinculado supera 8 MiB');
   const scope={dossier:inspection.dossier,project:inspection.project,generation:inspection.generation,site};
   const [{decodeScopedLocalProject},{prepareInventoryTransfer},{default:schema}]=await Promise.all([import('../lib/proview/local-scope.js'),import('../lib/proview/studio-inventory.js'),import('../../../../docs/proview/material-package.schema.json')]);
   if(serial!==proviewReadSerial||!embeddedCurrent())return;
   const design=decodeScopedLocalProject(raw,schema,scope);
   const designRaw=JSON.parse(raw).design;
   // A valid design is independently saveable even if the preliminary bill of materials is incomplete.
   try{
    const preview=prepareInventoryTransfer({project:scopedProjectSource,scope,scene:design.scene,library:design.library});
    proviewPreview={added:preview.added,changed:preview.changed,removed:preview.removed,unchanged:preview.unchanged,revision:rev,site,change:preview.change,designRaw,scopedRaw:raw};
   }catch(err){
    proviewPreview={added:[],changed:[],removed:[],unchanged:[],revision:rev,site,designRaw,scopedRaw:raw,inventoryError:(err as Error).message};
   }
   try{const {scenePvCapacity}=await import('../lib/proview/solar-analysis.js');if(serial!==proviewReadSerial||!embeddedCurrent())return;proviewPreview={...proviewPreview,capacity:scenePvCapacity(design.scene,design.library),planned:electricalPlan()}}catch{if(proviewPreview)proviewPreview={...proviewPreview,capacity:null}}
   proviewNotice='Propuesta recibida desde ProView. No se han guardado cambios.';
  }catch(e){if(serial===proviewReadSerial&&embeddedCurrent())proviewError=(e as Error).message}
  finally{if(serial===proviewReadSerial)proviewImportBusy=false}
 }
 function exportProviewRecovery(){
  if(!proviewExclusive||!proviewEmbedded||typeof proviewPreview?.scopedRaw!=='string')return;
  const url=URL.createObjectURL(new Blob([proviewPreview.scopedRaw],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='proview-respaldo-instalacion.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function abandonProviewPending(){
  if(!proviewSavePending||proviewSaving||!proviewExclusive||!proviewEmbedded)return;
  if(!await proviewDecision('La operación podría haberse guardado aunque no llegó su confirmación. Exporta el respaldo antes de abandonar. ¿Consultar nuevamente el servidor y cerrar este intento?'))return;
  resetProviewSave();
  await returnFromProview();
  proviewNotice=opened?'Revisión consultada nuevamente. Comprueba el diseño antes de repetir la operación.':'No se pudo consultar la revisión; conserva el respaldo.';
 }
 async function saveEmbeddedProview(include:boolean,syncExisting=false,exit=false,syncElectrical=saveElectrical){
  if(!proviewWriteAllowed()||!proviewExclusive||!embeddedCurrent()||!proviewPreview?.designRaw||proviewImportBusy||proviewSaving||proviewSaveBlocked||!inspection?.project)return;
  if(proviewSavePending&&(include!==proviewSaveChoice||syncExisting!==proviewSyncChoice||syncElectrical!==proviewElectricalChoice))return;
  if(!proviewSavePending&&include&&!await proviewDecision(syncExisting?'¿Sincronizar las cantidades vinculadas al diseño? Las partidas retiradas quedarán en cero, sin borrar sus precios. Las partidas manuales y presupuestos emitidos se conservan.':include?'¿Guardar diseño e incorporar únicamente las partidas nuevas? Los precios y cantidades existentes no se modificarán.':'¿Guardar únicamente este diseño en la instalación seleccionada?'))return;
  if(!proviewSavePending&&syncElectrical&&(!proviewPreview.capacity?.canSync||!await proviewDecision('¿Actualizar Ingeniería eléctrica con '+proviewPreview.capacity.panels+' módulos de '+proviewPreview.capacity.watts+' W? Se sustituirán solo la cantidad y potencia unitaria de esta instalación.')) )return;
  if(!proviewSavePending)exitAfterSave=exit;
  const serial=proviewReadSerial,rev=scopedProjectRevision,run=epoch,site=proviewSite,raw=proviewPreview.designRaw;
  const scope={dossier:inspection.dossier,project:inspection.project,generation:inspection.generation,site};
  const current=()=>serial===proviewReadSerial&&run===epoch&&site===proviewSite&&rev===scopedProjectRevision&&proviewExclusive&&embeddedCurrent()&&proviewWriteAllowed()&&sessionStorage.getItem(ADMIN_TOKEN_KEY)===token;
  proviewSaving=true;proviewError='';
  try{
   if(!proviewSaveSession){
    const [{createStudioDesignAssetSession},{default:schema}]=await Promise.all([import('../lib/proview/studio-design-assets.js'),import('../../../../docs/proview/material-package.schema.json')]);
    if(!current())return;
    const projectUrl=projectPath(scope.dossier,scope.project,scope.generation);
    proviewSaveSession=createStudioDesignAssetSession({scope,schema,qaEnabled:true,authorize:current,request:async(method,path,body)=>{
     if(!current()||!['GET','PUT'].includes(method)||(path!==projectUrl&&!/^\/api\/studio\/v1\/engineering\/assets\/[a-f0-9]{64}$/.test(path)))throw Error('Ruta ProView no autorizada');
     const response=await fetch(path,{method,body,headers:{...auth(),'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(120000)});
     const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'Guardado ProView no confirmado'),{status:response.status});
     return data;
    }});
    const loaded=await proviewSaveSession.load();
    if(!current())return;
    if(loaded.revision!==rev)throw Object.assign(Error('Revisión desactualizada; exporta el diseño y vuelve a abrir Studio.'),{status:409});
   }
   proviewSaveChoice=include;proviewSyncChoice=syncExisting;proviewElectricalChoice=syncElectrical;
   const receipt=await proviewSaveSession.save(raw,{includeNewMaterials:include,syncExisting,syncElectrical});
   if(!current())return;
   proviewSaving=false;proviewSavePending=false;
   if(!exitAfterSave&&!receipt.conflict){
    // Advance the acknowledged revision without replacing the iframe, camera or undo history.
    const project=proviewSaveSession.confirmedProject();
    const embedded=proviewEmbedded!;
    resetProviewSave();scopedProjectSource=project;scopedProjectRevision=receipt.revision;
    proviewEmbedded={...embedded,revision:receipt.revision,raw:proviewPreview.scopedRaw};
    proviewPreview=null;proviewError='';proviewNotice='';
    proviewFrame?.contentWindow?.postMessage({type:'proview-saved',site,electrical:electricalPlan(project,site)},location.origin);
    proviewFrame?.focus();return;
   }
   await returnFromProview();
   proviewNotice=!opened?'Guardado confirmado; no se pudo reabrir Studio. Reintenta la conexión.':receipt.conflict?'Guardado confirmado. Se ha consultado la revisión más reciente de Studio.':'Guardado confirmado. Studio recargado desde el servidor.';
  }catch(e){
   if(serial!==proviewReadSerial||run!==epoch)return;
   proviewSavePending=proviewSaveSession?.status().pending===true;
   proviewSaveBlocked=(e as Error&{status?:number}).status===409&&!proviewSavePending;
   if(!proviewSavePending){proviewSaveSession?.close();proviewSaveSession=null}
   proviewError=(e as Error).message+(proviewSavePending?' · Reintenta exactamente el mismo guardado.':'');
  }finally{if(serial===proviewReadSerial)proviewSaving=false}
 }
 async function confirmProviewPreview(){
  if(!proviewPreviewAllowed()||!proviewPreview||proviewPreview.revision!==scopedProjectRevision||proviewPreview.site!==proviewSite||!proviewPreview.added.length||scopedEditPending||scopedEditBusy||scopedAlternativePending||projectCatalogPending||projectCatalogBusy)return;
  // QA rehearsal only: never mutate scopedProjectSource or send a PUT.
  if(!await proviewDecision('¿Confirmar ensayo local de incorporación de '+proviewPreview.added.length+' partidas nuevas? No se guardarán en el servidor.'))return;
  proviewPreview={...proviewPreview,rehearsed:true};
 }
 let proviewSites=$state<{id:string;name:string}[]>([]),proviewSite=$state('');
 function proviewLink(){if(!inspection?.project||!proviewSites.some(s=>s.id===proviewSite))return '';const p=new URLSearchParams({dossier:inspection.dossier,project:inspection.project,generation:inspection.generation,site:proviewSite});return '/proview/index.html#'+p.toString()}
 function refreshProviewSites(project:any){clearProviewPreview();proviewSites=(project?.sites||[]).map((s:any)=>({id:s.id,name:typeof s.name==='string'?s.name:'Instalación'}));if(!proviewSites.some(s=>s.id===proviewSite))proviewSite=proviewSites[0]?.id||'';}
 let scopedProjectSource:any=null,scopedEditPending:{signature:string;payload:any;assets:Map<string,string>;uploaded:Set<string>;mappings:{site:string;key:string;index:number;hash:string;field?:'thumbnail'}[]}|null=null,scopedEditBusy=false,scopedOutputBusy=false;
 let projectCatalogRevision='',projectCatalogPending='',projectCatalogBusy=false,projectCatalogBlocked=false;
 let scopedAlternativePending:{name:string;expected:string;id:string;payload:any}|null=null;
 let qaPreviewOnly=$state(false),qaPrivatePdf=$state(false);
 let verifyOutput:(()=>Promise<void>)|undefined=$state(undefined);
 let closeAction:'exit'|'logout'='exit',closeTimer:ReturnType<typeof setTimeout>|undefined;
 function finishClose(){const action=closeAction;close();if(action==='logout')void onLogout();else onExit()}
 const names:Record<string,string>={residential:'Gestión comercial residencial',contracts:'Contratos con clientes',catalog:'Catálogo comercial',team:'Colaboración y permisos',inventory:'Almacén y compras',finance:'Finanzas y compromisos',backup:'Copias de secciones compartidas',publication:'Publicaciones comerciales'};
 const route='/api/studio/v1/engineering';
 type EngineeringRequest=(method:string,suffix:string,payload?:unknown)=>Promise<any>;
 const auth=()=>({Authorization:'Bearer '+token});
 // QA only: explicit single-dossier inspection. The legacy renderer cannot
 // publish a global snapshot, commercial navigation, or a partial backup as a write.
 async function scopedRead(current:number,revisionOnly=false){
  if(!inspection||current!==epoch||account.role!=='admin'||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Inspección no autorizada'),{status:403});
  const {dossier,generation,project}=inspection;
  if(project){
   const r=validateProject(await apiRequest(projectPath(dossier,project,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,project,generation);
   if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambió'),{status:401});
   if(revisionOnly)return {rev:r.revision};
   scopedProjectSource=r.project;scopedProjectRevision=r.revision;refreshProviewSites(r.project);
   return {rev:r.revision,snapshot:{companies:[{id:dossier,name:inspection.companyName||'Expediente seleccionado'}],projects:[r.project],library:[],templates:[],__evStudioPrefs:{autoSaveEnabled:false}},selectiveAssets:true,startView:initialViewUsed?undefined:inspection.startView,selectiveProduction:inspection.production===true,selectiveEdits:inspection.projectEdits===true,selectiveSiteKeys:scopedSiteKeys,selectiveCatalogWritable:inspection.projectEdits===true&&inspection.catalogWrites===true,selectiveOutputs:inspection.projectOutputs===true};
  }
  const r=validateDossier(await apiRequest(dossierPath(dossier,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,generation);
  if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambió'),{status:401});
  if(revisionOnly)return {rev:r.revision};
  const hydrated=await unpack(r.snapshot,async(hash:string)=>{if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Error('Sesión cambió');return (await apiRequest(route+'/assets/'+hash,{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(120000)})).data},(done:number,total:number)=>{if(current===epoch)startupProgress={done,total}});
  if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambió'),{status:401});
  const safe=validateDossier({...r,snapshot:hydrated},dossier,generation).snapshot;
  let globals:any={library:[],templates:[]},catalogRevision='';
  if(inspection.globals){
   const load=async(kind:'catalog'|'preferences')=>{
    const result=await apiRequest('/api/studio/v2/engineering/globals/'+kind+'?generation='+encodeURIComponent(generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)});
    if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambió'),{status:401});
    if(result?.generation!==generation||result.kind!==kind||typeof result.revision!=='string'||!result.value||typeof result.value!=='object'||Array.isArray(result.value))throw Error('Recurso general inválido');
    const value=result.value;
    if(kind==='catalog')catalogRevision=result.revision;
    if(kind==='catalog'?(Object.keys(value).sort().join(',')!=='library,templates'||!Array.isArray(value.library)||!Array.isArray(value.templates)):(Object.keys(value).some(k=>!['__evStudioCalc','__evStudioPrefs'].includes(k))))throw Error('Formato de recurso general inválido');
    return await unpack(value,async(hash:string)=>{if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Error('Sesión cambió');return (await apiRequest(route+'/assets/'+hash,{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(120000)})).data}) as Record<string,unknown>;
   };
   const [catalog,preferences]=await Promise.all([load('catalog'),load('preferences')]);globals={...catalog,...preferences};
  }
  if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambió'),{status:401});
  return {rev:r.revision,snapshot:{...globals,companies:[safe.company],projects:safe.projects},...(inspection.catalogWrites&&inspection.globals&&catalogRevision?{catalogRevision}:{})};
 }
 async function scopedCatalogWrite(current:number,payload:any){
  const validRev=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(x);
  const authorize=()=>{if(!inspection?.catalogWrites||!(inspection.project?inspection.projectEdits&&projectCatalogRevision:inspection.globals)||current!==epoch||!opened||section!=='engineering'||account.role!=='admin'||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Escritura de catálogo QA no autorizada'),{status:403})};
  authorize();
  if(!payload||Object.keys(payload).sort().join(',')!=='expected,operationId,revision,value'||!validRev(payload.expected)||!validRev(payload.revision)||payload.expected===payload.revision||typeof payload.operationId!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(payload.operationId)||!payload.value||Object.keys(payload.value).sort().join(',')!=='library,templates'||!Array.isArray(payload.value.library)||!Array.isArray(payload.value.templates))throw Error('Operación de catálogo inválida');
  const projectMode=!!inspection?.project;
  const signature=JSON.stringify(payload);
  if(projectMode){
   if(projectCatalogBlocked||projectCatalogBusy||scopedEditBusy||scopedEditPending||scopedAlternativePending||scopedOutputBusy||reportOutput)throw Error('Resuelve las operaciones pendientes.');
   if(payload.expected!==projectCatalogRevision)throw Object.assign(Error('Revisión del catálogo desactualizada'),{status:409});
   if(projectCatalogPending&&projectCatalogPending!==signature)throw Error('Reintenta la misma operación del catálogo.');
   const v=payload.value;
   if(v.library.length>10000||v.templates.length>2000||new TextEncoder().encode(signature).length>8*1024*1024||attachmentRefs(v).length)throw Error('Catálogo de metadatos inválido');
   for(const list of [v.library,v.templates])if(list.some((r:any)=>!r||typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>300)||new Set(list.map((r:any)=>r.id)).size!==list.length)throw Error('Identificadores o nombres de catálogo inválidos');
   projectCatalogBusy=true;
  }
  try{
   const {snapshot,assets}=await pack(payload.value);authorize();
   if(projectMode){if(assets.size)throw Object.assign(Error('No se admiten binarios en el catálogo QA'),{status:400});projectCatalogPending=signature}
   const result=await apiRequest('/api/studio/v2/engineering/globals/catalog?generation='+encodeURIComponent(inspection!.generation),{method:'PUT',headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000),body:JSON.stringify({...payload,value:snapshot})});
   authorize();
   if(projectMode){const confirmed=confirmedWrite(result,payload);projectCatalogRevision=confirmed.revision;projectCatalogBlocked=confirmed.conflict;projectCatalogPending=''}
   return result;
  }catch(e){if(projectMode&&[400,401,403,409,413,422].includes((e as Error&{status?:number}).status||0)){projectCatalogPending='';if([401,403,409].includes((e as Error&{status?:number}).status||0))projectCatalogBlocked=true}throw e}
  finally{if(current===epoch)projectCatalogBusy=false}
 }
 function projectCapability(current:number,kind:'edits'|'outputs'){
  if(!inspection?.project||!(kind==='edits'?inspection.projectEdits:inspection.projectOutputs)||!scopedProjectSource||current!==epoch||!opened||section!=='engineering'||account.role!=='admin'||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Capacidad selectiva QA no autorizada'),{status:403});
 }
 async function scopedEdits(current:number,data:any,progress:()=>void){
  projectCapability(current,'edits');
  if(projectCatalogBusy||projectCatalogPending||scopedEditBusy||scopedOutputBusy||scopedAlternativePending||reportOutput)throw Error('Hay una operación selectiva en curso');
  if(!data||Object.keys(data).sort().join(',')!=='changes,expected'||data.expected!==scopedProjectRevision)throw Object.assign(Error('Revisión desactualizada'),{status:409});
  const signature=JSON.stringify(data);
  if(scopedEditPending&&scopedEditPending.signature!==signature)throw Error('Reintenta primero la operación pendiente');
  scopedEditBusy=true;
  try{
   if(!scopedEditPending){
    let prepared;try{prepared=await prepareScopedAssetEdits(scopedProjectSource,data.changes)}catch(e){throw Object.assign(e as Error,{status:400})}
    projectCapability(current,'edits');
    scopedEditPending={signature,payload:prepareProjectWrite(prepared.project,inspection!.dossier,scopedProjectRevision),assets:prepared.assets,uploaded:new Set(),mappings:prepared.mappings};
   }
   const attempt=scopedEditPending;
   for(const [hash,raw] of attempt.assets){
    if(attempt.uploaded.has(hash))continue;
    projectCapability(current,'edits');progress();
    const ack=await apiRequest(route+'/assets/'+hash,{method:'PUT',headers:auth(),cache:'no-store',signal:AbortSignal.timeout(120000),body:JSON.stringify({data:raw})});
    projectCapability(current,'edits');if(ack?.ok!==true||ack.hash!==hash)throw Error('No se confirmó el adjunto');attempt.uploaded.add(hash);
   }
   progress();const receipt=confirmedWrite(await apiRequest(projectPath(inspection!.dossier,inspection!.project!,inspection!.generation),{method:'PUT',headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000),body:JSON.stringify(attempt.payload)}),attempt.payload);
   projectCapability(current,'edits');scopedEditPending=null;scopedProjectRevision=receipt.revision;scopedProjectSource=attempt.payload.project;refreshProviewSites(scopedProjectSource);
   return {...receipt,mappings:attempt.mappings};
  }catch(e){const status=(e as Error&{status?:number}).status;if([400,401,403,409,413,422].includes(status||0))scopedEditPending=null;throw e}
  finally{if(current===epoch)scopedEditBusy=false}
 }
 async function scopedAlternative(current:number,data:any){
  projectCapability(current,'edits');
  if(projectCatalogBusy||projectCatalogPending||scopedEditBusy||scopedOutputBusy||scopedEditPending||reportOutput)throw Error('Resuelve primero la operación pendiente');
  if(!data||Object.keys(data).sort().join(',')!=='expected,name'||data.expected!==scopedProjectRevision||typeof data.name!=='string'||!data.name.trim()||data.name.trim().length>180)throw Object.assign(Error('Nombre o revisión inválidos'),{status:400});
  const name=data.name.trim(),expected=data.expected;
  if(scopedAlternativePending&&(scopedAlternativePending.name!==name||scopedAlternativePending.expected!==expected))throw Error('Reintenta la misma alternativa pendiente');
  scopedEditBusy=true;
  try{
   const {dossier,project,generation}=inspection!;
   if(!scopedAlternativePending){
    const original=validateDossier(await apiRequest(dossierPath(dossier,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,generation);
    projectCapability(current,'edits');if(original.revision!==expected)throw Object.assign(Error('Revisión desactualizada'),{status:409});
    const prepared=prepareScopedAlternative(original.snapshot,dossier,project!,name,expected);
    scopedAlternativePending={name,expected,...prepared};
   }
   const attempt=scopedAlternativePending;
   const ack=await apiRequest(mutationPath(dossier,generation),{method:'POST',headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000),body:JSON.stringify(attempt.payload)});
   projectCapability(current,'edits');const receipt=confirmedWrite(ack,attempt.payload);if(ack.deleted!==false)throw Error('Alternativa no confirmada');
   scopedProjectRevision=receipt.revision;scopedAlternativePending=null;
   return {...receipt,id:attempt.id};
  }catch(e){if([400,401,403,409,413,422].includes((e as Error&{status?:number}).status||0))scopedAlternativePending=null;throw e}
  finally{if(current===epoch)scopedEditBusy=false}
 }
 async function verifyPrivateRevision(current:number,revision:string){
  projectCapability(current,'outputs');const {dossier,project,generation}=inspection!;
  const latest=validateProject(await apiRequest(projectPath(dossier,project!,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,project!,generation);
  projectCapability(current,'outputs');if(latest.revision!==revision||scopedProjectRevision!==revision)throw Error('La revisión cambió. Cierra la salida y vuelve a abrir el proyecto.');
 }
 async function scopedBackup(current:number,progress:()=>void,format='json'){
  projectCapability(current,'outputs');
  if(projectCatalogBusy||projectCatalogPending||scopedEditPending||scopedAlternativePending||scopedEditBusy||scopedOutputBusy||reportOutput)throw Error('Resuelve el guardado pendiente antes de generar la copia.');
  scopedOutputBusy=true;
  try{
   const {dossier,project,generation}=inspection!;
   const r=validateProject(await apiRequest(projectPath(dossier,project!,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,project!,generation);
   projectCapability(current,'outputs');
   if(r.revision!==scopedProjectRevision)throw Error('La revisión del proyecto cambió. Vuelve a abrirla antes de respaldar.');
   const hydrated=await unpack(r.project,async(hash:string)=>{projectCapability(current,'outputs');progress();return (await apiRequest(route+'/assets/'+hash,{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(120000)})).data});
   projectCapability(current,'outputs');
   const latest=validateProject(await apiRequest(projectPath(dossier,project!,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,project!,generation);
   projectCapability(current,'outputs');if(latest.revision!==r.revision||scopedProjectRevision!==r.revision)throw Error('La revisión cambió durante la recuperación. No se generó una copia desactualizada.');
   const bytes=new TextEncoder().encode(JSON.stringify({kind:'studio-v2-private-project-copy',scope:'project-only',generation,dossier,revision:r.revision,project:hydrated}));
   const job=outputRequest('save-file',format==='zip'?{name:'PRIVADO-proyecto-'+project+'.zip',bytes:privateProjectZip(bytes),mime:'application/zip'}:{name:'PRIVADO-proyecto-'+project+'.json',bytes,mime:'application/json'});
   verifyOutput=()=>verifyPrivateRevision(current,r.revision);
   return await new Promise<OutputResult>(resolve=>{finishOutput=resolve;reportOutput=job});
  }finally{if(current===epoch)scopedOutputBusy=false}
 }
 function close(){
  cancelProviewSwitch();proviewExclusive=false;
  projectCatalogRevision='';projectCatalogPending='';projectCatalogBusy=false;projectCatalogBlocked=false;scopedProjectSource=null;scopedProjectRevision='';clearProviewPreview();proviewSites=[];proviewSite='';scopedEditPending=null;scopedAlternativePending=null;scopedEditBusy=false;scopedOutputBusy=false;closeOutput({opened:false,approved:false,state:'cancelled'});clearTimeout(closeTimer);attachmentCache=createCache();epoch++;port?.close();port=null;connected=false;firstRead=null;opened=false;loads=0;operations=0;closePending=false;
  clearTimeout(routeTimer);routePending=null;businessInputChanged=false;teamLocked=false;initialBusiness=false;section='engineering';commercialProject='';
 }
 async function requestClose(action:'exit'|'logout'='exit'){
  if(proviewExclusive||proviewOpening){if(proviewOpening){cancelProviewSwitch();return}closeEmbeddedProview();return}
  if(closePending||reportOutput||routePending)return;if(teamLocked){workspaceError='Confirma o resuelve la operación de colaboración antes de cerrar.';return}closeAction=action;
  if(businessInputChanged&&!await askStudio('¿Salir? Los cambios de formulario comercial que no hayas guardado se perderán.'))return;
  if(operations){workspaceError='Hay una lectura o guardado en curso. Espera su confirmación antes de cerrar.';return}
  if(port){closePending=true;port.postMessage({type:'check-close'});closeTimer=setTimeout(()=>{closePending=false;workspaceError='No se pudo verificar el guardado. Intenta de nuevo.'},8000);return}
  finishClose();
 }
 function pdfSession(current:number){
  if(current!==epoch||!opened||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token||account.role!=='admin'||section!=='engineering')throw Error('PDF no autorizado.');
 }
 async function checkPdf(){
  const current=epoch;pdfSession(current);
  const result=await apiRequest(route+'/pdf',{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(10000)});
  pdfSession(current);return result.available===true;
 }
 async function renderPdf(html:unknown){
  const current=epoch;pdfSession(current);
  if(typeof html!=='string'||!html.trim()||new TextEncoder().encode(html).length>12*1024*1024)throw Error('Informe vacío o superior al límite de PDF web.');
  const body=JSON.stringify({html});
  if(new TextEncoder().encode(body).length>12*1024*1024)throw Error('Informe superior al límite de PDF web. Reduce los adjuntos o utiliza la opción de imprimir / guardar PDF.');
  const result=await apiRequest(route+'/pdf',{method:'POST',headers:auth(),cache:'no-store',signal:AbortSignal.timeout(110000),body});
  pdfSession(current);
  if(typeof result.pdf!=='string'||!result.pdf.startsWith('JVBER'))throw Error('PDF no confirmado.');
  const bytes=Uint8Array.from(atob(result.pdf),c=>c.charCodeAt(0));
  if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error('PDF no confirmado.');
  return bytes;
 }
 function requestFor(current:number,requireOpen:boolean):EngineeringRequest{
  return async(method,suffix,payload)=>{
   if(current!==epoch||(requireOpen&&!opened)||!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(new Error('La sesión de Bonaire cambió. Vuelve a abrir Studio.'),{status:401});
   if(!(['/manifest','/assets/check'].includes(suffix)||/^\/assets\/[a-f0-9]{64}$/.test(suffix)))throw Error('Ruta de ingeniería inválida');
   return apiRequest(route+suffix,{method,headers:auth(),cache:'no-store',signal:AbortSignal.timeout(suffix.startsWith('/assets/')?120000:30000),...(payload===undefined?{}:{body:JSON.stringify(payload)})});
  };
 }
 async function open(){
  if(busy||opened)return;busy=true;error='';workspaceError='';startupProgress={done:0,total:0};startupElapsed=0;const run=++epoch;const started=performance.now();
  const timer=setInterval(()=>{if(run===epoch)startupElapsed=Math.floor((performance.now()-started)/1000);else clearInterval(timer)},1000);
  try{
   // Resolve the real manifest and attachments before opening the renderer.
   // Failure is shown in Bonaire, not disguised as damaged local encryption.
   const result=inspection?await scopedRead(run):await transport(requestFor(run,false),{cache:attachmentCache,onProgress:(done:number,total:number)=>{if(run===epoch)startupProgress={done,total}}})('GET');
   if(run!==epoch)return;
   if(!result||!Object.hasOwn(result,'snapshot')||typeof result.rev!=='string')throw Error('Respuesta de ingeniería online inválida');
   firstRead=result;loads=0;connected=false;opened=true;
   initialViewUsed=true;
  }catch(e){if(run===epoch){opened=false;error=(e as Error).message||'Ingeniería online todavía no disponible.'}}
  finally{clearInterval(timer);if(run===epoch)busy=false}
 }
 function loaded(){
  if(!opened)return;
  if(++loads!==1){close();error='La ventana cambió de documento. Vuelve a abrir Studio.'}
 }
 function connect(event:MessageEvent){
  if(!opened||proviewExclusive||connected||!frame?.contentWindow||event.source!==frame.contentWindow||event.origin!=='null'||event.data?.type!=='evpro-engineering-ready-v2')return;
  if(!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token||!account.email||!['admin','worker'].includes(account.role)){workspaceError='No se confirmó la identidad de Bonaire. Vuelve a iniciar sesión.';return}
  // Sandboxed opaque origin: source identity is mandatory; credentials never
  // leave this parent. The child explicitly signals its listener is ready.
  const current=epoch,channel=new MessageChannel();
  connected=true;port=channel.port1;
  channel.port1.onmessage=async(event)=>{
   const data=event.data;
   if(current!==epoch||!opened||!data||proviewExclusive)return;
   if(data.type==='close-state'&&proviewOpening){
    cancelProviewSwitch();
    if(data.pending!==false||operations||scopedEditPending||scopedEditBusy||scopedAlternativePending||projectCatalogPending||projectCatalogBusy||!proviewPreviewAllowed()){
     proviewError='Guarda o descarta los cambios del editor original antes de abrir ProView.';return;
    }
    proviewExclusive=true;port?.close();port=null;connected=false;firstRead=null;loads=0;
    if(inspection?.production&&proviewSites.length>1){proviewError='';proviewNotice='';return}
    void recoverProviewDesign();return;
   }
   if(data.type==='close-state'&&closePending){
    clearTimeout(closeTimer);closePending=false;
    if(data.pending===false&&operations===0){finishClose();return}
    if(inspection&&operations===0&&await askStudio('¿Cerrar la inspección y descartar las modificaciones sin confirmar de esta sesión?')){finishClose();return}
    workspaceError='Hay cambios sin confirmar. Guárdalos o descarga un respaldo antes de salir.';
    return;
   }
   if(data.type==='studio-route'&&routing()){
    const hash=engineeringHash(data.route);if(!hash)return;
    engineeringRoute=hash;
    if(section==='engineering'&&!initialBusiness&&!routePending)writeRoute({kind:'engineering',route:hash});
    return;
   }
   if(data.type==='studio-route-result'&&routing()){
    if(!routePending||data.id!==routePending.id)return;
    const pending=routePending;routePending=null;clearTimeout(routeTimer);
    const hash=engineeringHash(data.route);
    if(data.ok!==true||!hash){committedHash=pending.previous;restoreAddress();workspaceError='Guarda los cambios o cierra el formulario abierto antes de cambiar de pantalla.';return}
    engineeringRoute=hash;applyRoute(pending.target.kind==='engineering'?{kind:'engineering',route:hash}:pending.target);return;
   }
   if(data.type==='studio-navigation'){
    if(data.section==='proview'){
     if(typeof data.site==='string'&&proviewSites.some(s=>s.id===data.site))proviewSite=data.site;
     requestProviewOpen();return;
    }
    if(reportOutput)return;
    if(teamLocked){workspaceError='Resuelve primero la operación de colaboración.';return}
    if(data.section==='exit'||data.section==='logout'){requestClose(data.section);return}
    if(inspection&&data.section!=='engineering'){
     if(['contracts','residential','inventory','finance','team','publication'].includes(data.section)&&inspection.projectEdits&&inspection.project&&(data.projectId===inspection.project||(['inventory','finance','team','publication'].includes(data.section)&&data.projectId===undefined))&&!operations&&!scopedEditPending&&!scopedAlternativePending&&!projectCatalogPending&&scopedProjectRevision&&account.role==='admin'&&sessionStorage.getItem(ADMIN_TOKEN_KEY)===token){if(section===data.section)return;if(section!=='engineering'&&businessInputChanged&&!await askStudio('¿Cambiar de pantalla? Comprueba que guardaste los cambios comerciales.'))return;businessInputChanged=false;showBusiness({section:data.section,project:inspection.project});return}
     workspaceError=inspection.production?'Esta operación requiere un proyecto autorizado y guardado.':'Operación comercial no habilitada en esta inspección QA.';return
    }
    if(section!=='engineering'&&businessInputChanged&&!await askStudio('¿Cambiar de pantalla? Comprueba que guardaste los cambios comerciales.'))return;
    businessInputChanged=false;
    if(data.section==='residential'||data.section==='contracts'){if(account.role!=='admin'||typeof data.projectId!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(data.projectId))return;showBusiness({section:data.section,project:data.projectId});return}
    if(data.section==='engineering'){showEngineering();return}
    if(Object.hasOwn(names,data.section)&&!['contracts','residential'].includes(data.section))showBusiness({section:data.section,project:''});
    return;
   }
   if(!Number.isSafeInteger(data.id)||!['read','write','account','revision','preview','save-file','pdf-status','render-pdf','catalog-write','asset-read','project-edits','project-backup','project-preview','project-catalog','project-alternative','project-history'].includes(data.action))return;
   const reply=(v:Record<string,unknown>)=>{if(current===epoch&&opened)channel.port1.postMessage({id:data.id,...v})};
   operations++;if(data.action!=='revision')workspaceError='';
   try{
    if(!token||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(new Error('Sesión de Bonaire cambiada. Cierra y abre Studio.'),{status:401});
    if(data.action==='project-alternative'){reply({ok:true,result:await scopedAlternative(current,data.payload)});return}
    if(data.action==='project-history'){
     projectCapability(current,'edits');if(scopedEditPending||scopedAlternativePending||scopedEditBusy||scopedOutputBusy||reportOutput)throw Error('Resuelve las operaciones pendientes');
     const {dossier,generation}=inspection!,after=data.payload?.after;
     if(after!==undefined&&typeof after!=='string')throw Error('Cursor inválido');
     const r=validateScopedHistory(await apiRequest(historyPath(dossier,generation,after?{after}:{}),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),generation);
     projectCapability(current,'edits');reply({ok:true,result:r});return;
    }
    if(data.action==='project-catalog'){
     projectCapability(current,'edits');
     if(projectCatalogBusy||projectCatalogPending||projectCatalogBlocked)throw Error('Catálogo pendiente de resolución');
     const generation=inspection!.generation;
     const result=await apiRequest('/api/studio/v2/engineering/globals/catalog?generation='+encodeURIComponent(generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)});
     projectCapability(current,'edits');
     const v=result?.value;
     if(result?.generation!==generation||result.kind!=='catalog'||typeof result.revision!=='string'||!v||Object.keys(v).sort().join(',')!=='library,templates'||!Array.isArray(v.library)||!Array.isArray(v.templates)||attachmentRefs(v).length)throw Error('Catálogo de metadatos no disponible');
     if(v.library.length>10000||v.templates.length>2000||new TextEncoder().encode(JSON.stringify(v)).length>8*1024*1024)throw Error('Catálogo superior al límite QA');
     for(const list of [v.library,v.templates]){if(list.some((r:any)=>!r||typeof r.id!=='string'||!r.id||typeof r.name!=='string')||new Set(list.map((r:any)=>r.id)).size!==list.length)throw Error('Catálogo inválido')}
     projectCatalogRevision=result.revision;reply({ok:true,result:{revision:result.revision,value:v}});return;
    }
    if(data.action==='project-edits'){reply({ok:true,result:await scopedEdits(current,data.payload,()=>reply({progress:true}))});return}
    if(data.action==='project-backup'){reply({ok:true,result:await scopedBackup(current,()=>reply({progress:true}),data.payload?.format==='zip'?'zip':'json')});return}
    if(data.action==='project-preview'){
     if(data.payload?.supplierSites!==undefined){
      projectCapability(current,'outputs');
      const {revision,supplierSites}=data.payload;
      if(Object.keys(data.payload).sort().join(',')!=='revision,supplierSites'||revision!==scopedProjectRevision||projectCatalogBusy||projectCatalogPending||scopedEditPending||scopedAlternativePending||scopedEditBusy||scopedOutputBusy||reportOutput)throw Error('Solicitud no disponible con operaciones pendientes.');
      scopedOutputBusy=true;
      try{
       await verifyPrivateRevision(current,revision);
       const report=supplierRequestDraft(scopedProjectSource,revision,supplierSites);
       const job=outputRequest('preview',{html:report.html,options:{name:'RFQ-preliminar-'+inspection!.project,intent:'pdf',approved:false}});
       if(job.kind==='preview')job.extraDownloads=[{name:job.name+'.xlsx',bytes:report.xlsx,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',label:'Descargar Excel RFQ'},{name:job.name+'.zip',bytes:report.bytes,mime:'application/zip',label:'Descargar ZIP RFQ'}];
       verifyOutput=()=>verifyPrivateRevision(current,revision);
       qaPreviewOnly=false;qaPrivatePdf=false;
       const result=await new Promise<OutputResult>(resolve=>{finishOutput=resolve;reportOutput=job});reply({ok:true,result});return;
      }finally{if(current===epoch)scopedOutputBusy=false}
     }
     if(data.payload?.discipline!==undefined){
      projectCapability(current,'outputs');
      const {discipline,revision,format}=data.payload;
      if(Object.keys(data.payload).sort().join(',')!=='discipline,format,revision'||!['pdf','zip'].includes(format)||revision!==scopedProjectRevision||projectCatalogBusy||projectCatalogPending||scopedEditPending||scopedAlternativePending||scopedEditBusy||scopedOutputBusy||reportOutput)throw Error('Informe privado no disponible con operaciones pendientes.');
      const {dossier,project,generation}=inspection!;
      scopedOutputBusy=true;
      try{
       const verify=async()=>{projectCapability(current,'outputs');const latest=validateProject(await apiRequest(projectPath(dossier,project!,generation),{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)}),dossier,project!,generation);projectCapability(current,'outputs');if(latest.revision!==revision||scopedProjectRevision!==revision)throw Error('La revisión cambió. Vuelve a abrir el proyecto antes de descargar.');return latest.project};
       const confirmed=await verify(),report=privateDisciplineReport(confirmed,revision,discipline),name='PRIVADO-disciplina-'+project+'-'+discipline;
       const job=format==='zip'?outputRequest('save-file',{name:name+'.zip',bytes:report.bytes,mime:'application/zip'}):outputRequest('preview',{html:report.html,options:{name,intent:'pdf',approved:false}});
       if(job.kind==='preview')job.document=job.document.replace('<body>','<body><div style="position:fixed;bottom:0;left:0;right:0;text-align:center;font:bold 10pt Arial;color:#8a2000;background:white;border-top:1px solid #8a2000">COPIA TÉCNICA PRIVADA · NO AUTORIZADA PARA ENTREGA</div>');
       verifyOutput=async()=>{await verify()};qaPreviewOnly=false;qaPrivatePdf=format==='pdf';
       const result=await new Promise<OutputResult>(resolve=>{finishOutput=resolve;reportOutput=job});reply({ok:true,result});return;
      }finally{if(current===epoch)scopedOutputBusy=false}
     }
     projectCapability(current,'outputs');
     if(scopedEditPending||scopedAlternativePending||scopedEditBusy||scopedOutputBusy||reportOutput||data.payload?.revision!==scopedProjectRevision)throw Error('Vista previa no disponible con operaciones pendientes.');
     if(data.payload.format!==undefined&&!['preview','pdf'].includes(data.payload.format))throw Error('Formato QA inválido');
     const pdf=data.payload.format==='pdf',revision=scopedProjectRevision;
     await verifyPrivateRevision(current,revision);
     if(reportOutput||scopedEditPending||scopedAlternativePending||scopedEditBusy||scopedOutputBusy)throw Error('El espacio cambió durante la verificación');
     const job=outputRequest('preview',{html:data.payload.html,options:{name:pdf?'PRIVADO-informe-'+inspection!.project:'Informe técnico privado',intent:pdf?'pdf':'preview',approved:false}});
     // A trusted label in the sanitized document, including on printed pages.
     if(pdf&&job.kind==='preview')job.document=job.document.replace('<body>','<body><div style="position:fixed;bottom:0;left:0;right:0;text-align:center;font:bold 10pt Arial;color:#8a2000;background:white;border-top:1px solid #8a2000;z-index:2147483647">COPIA TÉCNICA PRIVADA · NO AUTORIZADA PARA ENTREGA</div>');
     verifyOutput=()=>verifyPrivateRevision(current,revision);qaPreviewOnly=!pdf;qaPrivatePdf=pdf;const result=await new Promise<OutputResult>(resolve=>{finishOutput=resolve;reportOutput=job});reply({ok:true,result});return;
    }
    if(data.action==='asset-read'){
     if(!inspection?.project||!scopedProjectSource||account.role!=='admin'||section!=='engineering'||typeof data.payload?.hash!=='string'||!attachmentRefs(scopedProjectSource).includes(data.payload.hash))throw Object.assign(Error('Adjunto fuera del proyecto autorizado.'),{status:403});
     const result=await loadAttachment(scopedProjectSource,data.payload.hash,async path=>{reply({progress:true});return apiRequest(path,{headers:auth(),cache:'no-store',signal:AbortSignal.timeout(120000)})});
     if(current!==epoch||sessionStorage.getItem(ADMIN_TOKEN_KEY)!==token)throw Object.assign(Error('Sesión cambió'),{status:401});
     reply({ok:true,result});return;
    }
    if(inspection?.project&&['preview','save-file','pdf-status','render-pdf'].includes(data.action))throw Error('Salida deshabilitada en inspección selectiva QA para evitar informes o respaldos incompletos.');
    if(data.action==='account'){reply({ok:true,result:{email:account.email,role:account.role,mode:'online',platform:'web',version:STUDIO_RELEASE}});return}
    if(data.action==='pdf-status'||data.action==='render-pdf'){
     if(account.role!=='admin'||section!=='engineering'||reportOutput)throw Error('PDF no autorizado.');
     if(data.action==='pdf-status'){reply({ok:true,result:{available:await checkPdf()}});return}
     reply({ok:true,result:await renderPdf(data.payload?.html)});return;
    }
    if(data.action==='preview'||data.action==='save-file'){
     if(account.role!=='admin'||section!=='engineering'||reportOutput)throw Error('Cierra la salida actual antes de abrir otro informe o archivo.');
     const job=outputRequest(data.action,data.payload);
     const result=await new Promise<OutputResult>(resolve=>{finishOutput=resolve;reportOutput=job});
     reply({ok:true,result});return;
    }
    if(data.action==='catalog-write'){reply({ok:true,result:await scopedCatalogWrite(current,data.payload)});return}
    if(inspection){
     if(inspection.project&&data.action==='read'&&firstRead===null)throw Error('La revisión selectiva se abre desde el directorio.');
     if(data.action==='write')throw Error('Inspección QA de solo lectura: no se guardan modificaciones.');
     if(data.action==='read'&&firstRead!==null){const result=firstRead;firstRead=null;reply({ok:true,result});return}
     reply({ok:true,result:await scopedRead(current,data.action==='revision')});return;
    }
    const request=requestFor(current,true);
    const sync=transport(async(method,suffix,payload)=>{reply({progress:true});return request(method,suffix,payload)},{cache:attachmentCache});
    let result;
    if(data.action==='read'&&firstRead!==null){result=firstRead;firstRead=null}
    else result=await sync(data.action==='revision'?'REV':data.action==='read'?'GET':'PUT',data.payload);
    reply({ok:true,result});
   }catch(e){const err=e as Error&{status?:number};if(!['revision','asset-read'].includes(data.action))workspaceError=err.message;reply({ok:false,error:err.message,status:err.status||0})}
   finally{if(current===epoch)operations--}
  };
  channel.port1.start();
  frame.contentWindow.postMessage({type:'evpro-engineering-connect-v1',account:{email:account.email,role:account.role},projectOnly:!!inspection?.production,canDesign:proviewAccess().read,...(routing()?{route:engineeringRoute}: {})},'*',[channel.port2]);
 }
 onMount(()=>{window.addEventListener('message',connect);window.addEventListener('popstate',addressChanged);window.addEventListener('hashchange',addressChanged);window.addEventListener('beforeunload',warnBeforeUnload);initializeRoute();return()=>{window.removeEventListener('message',connect);window.removeEventListener('popstate',addressChanged);window.removeEventListener('hashchange',addressChanged);window.removeEventListener('beforeunload',warnBeforeUnload)}});
 onDestroy(close);
</script>
<svelte:window onmessage={receiveProviewReview}/>
<div class="ev-workspace" aria-label="EV Pro Studio">
 {#if inspection&&(!inspection.production||proviewOpening||proviewImportBusy||proviewError||proviewPreview||(proviewExclusive&&(!proviewEmbedded||!proviewInitialized)))}
 <div class="ev-inspection" class:ev-transient={inspection.production} role="status">
 {#if !inspection.production}<span class="ev-inspection-context">QA · {inspection.project?'Proyecto · adjuntos bajo demanda':'Expediente'}</span>{/if}
 {#if proviewAccess().read&&inspection.project&&account.role==='admin'&&opened&&section==='engineering'&&!reportOutput&&!closePending}
 {#if !inspection.production||proviewExclusive&&!proviewEmbedded&&!proviewImportBusy&&proviewSites.length>1}<label class="ev-proview-site-picker">Instalación ProView <select bind:value={proviewSite} onchange={clearProviewPreview} disabled={!!proviewEmbedded||proviewOpening||proviewImportBusy||!!operations} aria-label="Instalación ProView">{#each proviewSites as site (site.id)}<option value={site.id}>{site.name}</option>{/each}</select></label>{/if}
 {#if proviewLink()&&!proviewExclusive}{#if !proviewAccess().production}<a class="ev-proview-lab" href={proviewLink()} target="_blank" rel="noopener noreferrer">ProView · diseño local QA</a>{/if}
 {#if !inspection.production}<button type="button" disabled={proviewImportBusy||proviewOpening} onclick={requestProviewOpen}>Abrir ProView integrado (QA)</button>
 <label>Revisar materiales ProView <input type="file" accept=".json,application/json" onchange={previewProviewFile} disabled={proviewImportBusy}/></label>{/if}{/if}
 {#if proviewOpening}<span>Abriendo ProView… Verificando cambios de Ingeniería.</span><button data-bn-action="back" type="button" onclick={cancelProviewSwitch}>Cancelar apertura</button>{/if}
 {#if proviewImportBusy}<span>Validando diseño…</span>{/if}
 {#if proviewExclusive&&!proviewEmbedded&&!proviewImportBusy}
 {#if proviewLink()}<button type="button" class="ev-open-design" onclick={()=>recoverProviewDesign()}>{proviewError?'Reintentar ProView':'Abrir instalación en ProView'}</button>{/if}<button data-bn-action="back" type="button" onclick={returnFromProview}>Volver al editor original</button>{/if}
 {#if proviewError&&!proviewPreview}<span role="alert">{proviewError}</span>{/if}
 {#if proviewExclusive&&proviewEmbedded&&!proviewInitialized}
 {#if proviewError}<button type="button" onclick={()=>recoverProviewDesign()}>Reintentar ProView</button>{:else}<span>Iniciando el visor ProView…</span>{/if}
 {/if}
 {#if !inspection.production&&proviewNotice&&!proviewPreview}<span role="status">{proviewNotice}</span>{/if}
 {#if proviewPreview&&proviewPreview.revision===scopedProjectRevision&&proviewPreview.site===proviewSite}
 <dialog use:saveDialog class="ev-proview-preview" aria-labelledby="save-design-heading" oncancel={e=>{e.preventDefault();cancelReview()}}>
 <h2 id="save-design-heading">{proviewExclusive?'Guardar diseño':'Revisar materiales'}</h2>
 {#if proviewError}<p role="alert">{proviewError}</p>{/if}
 <p>Inventario · {proviewPreview.added.length} nuevas · {proviewPreview.changed.length} cambios · {proviewPreview.removed.length} retiradas · {proviewPreview.unchanged.length} iguales</p>
 <p>Revisión preliminar. Los precios, cantidades existentes y presupuestos no se modifican automáticamente.</p>{#if proviewPreview.inventoryError}<p role="alert">Inventario no disponible: {proviewPreview.inventoryError}. Puedes guardar solo el diseño si tienes permiso.</p>{/if}
 <div class="ev-lines"> {#each proviewPreview.added as row}<p>Nueva: {row.name} — {row.qty} {row.unit}</p>{/each}
 {#each proviewPreview.changed as row}<p>Cambio propuesto: {row.name||'Material'} — {row.previousQty} {row.previousUnit} → {row.proposedQty} {row.proposedUnit}</p>{/each}
 {#each proviewPreview.removed as row}<p>Retirada propuesta: {row.name}</p>{/each}
 </div>
 {#if proviewWriteAllowed()&&proviewExclusive&&proviewPreview.designRaw}{#if proviewSavePending}<button type="button" disabled={proviewSaving} onclick={()=>saveEmbeddedProview(proviewSaveChoice,proviewSyncChoice,false,proviewElectricalChoice)}>{proviewLabel('Reintentar guardado')}</button><button type="button" disabled={proviewSaving} onclick={abandonProviewPending}>Consultar revisión y cerrar intento</button>{:else}
 <small>Las partidas nuevas se proponen para el inventario consolidado. Revisa los cambios y retiros antes de sincronizar. Guardar el diseño no descuenta existencias.</small>
 <label class="ev-transfer">Materiales del proyecto
 <select bind:value={saveInventory} disabled={proviewSaving||proviewSaveBlocked}>
 <option value="only">Solo diseño · mantener el inventario</option>
 <option value="new" disabled={!proviewPreview.added.length}>Añadir solo las partidas nuevas</option>
 <option value="sync" disabled={!!proviewPreview.inventoryError||!(proviewPreview.added.length+proviewPreview.changed.length+proviewPreview.removed.length)}>Sincronizar las partidas de ProView</option></select></label>
 {#if proviewPreview.capacity?.canSync}<label class="ev-transfer"><input type="checkbox" bind:checked={saveElectrical} disabled={proviewSaving||proviewSaveBlocked}/> Actualizar ingeniería eléctrica: {proviewPreview.planned?.panels??'—'} → {proviewPreview.capacity.panels} paneles de {proviewPreview.capacity.watts} W ({(proviewPreview.capacity.nominalW/1000).toFixed(2)} kWp)</label>{:else}<small>Sin traslado automático de potencia: hacen falta módulos con ficha y potencia unitaria uniforme.</small>{/if}
 <div class="ev-save-actions">
 <button type="button" class="ev-primary" disabled={proviewSaving||proviewSaveBlocked} onclick={()=>saveEmbeddedProview(saveInventory!=='only',saveInventory==='sync')}>Guardar</button>
 <button type="button" class="ev-primary" disabled={proviewSaving||proviewSaveBlocked} onclick={()=>saveEmbeddedProview(saveInventory!=='only',saveInventory==='sync',true)}>Guardar y salir</button></div>
 {/if}<button type="button" onclick={exportProviewRecovery}>Descargar respaldo del diseño</button>{#if proviewSaving}<p role="status">Confirmando guardado…</p>{/if}{:else if proviewPreview.rehearsed}<p role="status">Ensayo confirmado. Ninguna escritura realizada; guardado remoto pendiente de autorización y certificación.</p>{:else}<button data-bn-action="save" type="button" disabled={!proviewPreview.added.length||proviewImportBusy} onclick={confirmProviewPreview}>Confirmar ensayo local</button>{/if} <button data-bn-action="back" type="button" disabled={proviewSaving||proviewSavePending} onclick={cancelReview}>Cancelar</button>
 {#if proviewSavePending||proviewSaveBlocked}<button data-bn-action="back" type="button" onclick={closeEmbeddedProview}>Cerrar editor</button>{/if}
 </dialog>{/if}
 {/if}
 {#if !inspection.production}<button class="ev-inspection-exit" type="button" onclick={()=>requestClose('exit')}>Salir de inspección</button>
 {:else if proviewError&&!proviewExclusive}<button type="button" onclick={()=>proviewError=''}>Cerrar aviso</button>
 {:else if proviewEmbedded&&!proviewInitialized&&proviewError}<button data-bn-action="back" type="button" onclick={returnFromProview}>Volver a Ingeniería</button>{/if}</div>{/if}
 {#if proviewEmbedded&&proviewExclusive}
 <section class="ev-proview-embedded" aria-label={proviewLabel("ProView integrado")}>{#if !inspection?.production}<header><strong>ProView · instalación {proviewSite}</strong><button data-bn-action="back" type="button" hidden={!!proviewPreview} onclick={closeEmbeddedProview}>Cerrar editor</button></header>{/if}
 <iframe inert={!proviewInitialized||!embeddedCurrent()||!!proviewPreview||proviewSaving||proviewSavePending} bind:this={proviewFrame} onload={initializeProviewFrame} title={proviewLabel("ProView")} src={proviewEmbedded.url} referrerpolicy="no-referrer" allow="fullscreen" allowfullscreen={true}></iframe></section>
 {/if}
 <div class="ev-workspace-body" class:ev-proview-suspended={proviewExclusive&&!!proviewEmbedded}>
 {#if directoryOpen}
  <StudioQuickDirectory {token} {account} {onExit} {onLogout} onOpen={()=>{directoryOpen=false;writeRoute({kind:'engineering',route:engineeringRoute});void open()}}/>
 {:else if opened}
  {#if !proviewExclusive}<iframe inert={!!reportOutput||proviewOpening} bind:this={frame} onload={loaded} title="EV Pro Ingeniería original" src="/studio-engineering/index.html?v=studio-3.9.0-beta.16-web-navigation-5" sandbox="allow-scripts allow-downloads allow-modals allow-forms" referrerpolicy="no-referrer"></iframe>{/if}
  {#if section!=='engineering'}
    <section class="ev-business ev-studio-business" aria-label={names[section]}>
      <header class="ev-business-header ev-business-header-common"><span class="ev-business-context"><img src="/studio-engineering/favicon.svg" alt=""/>Studio / {names[section]}</span><div class="ev-business-session"><button type="button" class="rounded-lg border px-3 py-2 text-sm" onclick={async()=>{if(!businessInputChanged||await askStudio('¿Volver a ingeniería? Comprueba que guardaste los cambios comerciales.')){businessInputChanged=false;showEngineering()}}}>Volver a ingeniería</button><button type="button" class="rounded-lg border px-3 py-2 text-sm" disabled={operations>0||closePending} onclick={()=>requestClose('exit')}>{inspection?.production?'Volver al expediente':'Volver a Bonaire'}</button><span class="ev-business-identity"><small>{account.role==='admin'?'Administrador':'Personal autorizado'}</small>{account.email}</span><button type="button" class="rounded-lg border px-3 py-2 text-sm" disabled={operations>0||closePending} onclick={()=>requestClose('logout')}>Cerrar sesión</button></div></header>
      <main class="ev-business-main" oninput={markBusinessInput} onchange={markBusinessInput}><div class="ev-business-title"><p>ENERGÍA VITAL · GESTIÓN EMPRESARIAL</p><h1 class="text-2xl sm:text-3xl font-bold">{names[section]}</h1></div>{#if inspection?.project&&['contracts','residential','inventory','finance','team','publication'].includes(section)}{#key section+commercialProject}<StudioContracts {token} projectId={commercialProject} residentialOnly={section==='residential'} focus={section==='inventory'?'materials':section==='finance'?'finance':section==='team'?'team':section==='publication'?'publication':'commercial'} qaScope={{dossier:inspection.dossier,generation:inspection.generation,revision:scopedProjectRevision}} onTeamLock={(locked)=>teamLocked=locked}/>{/key}{:else}{@render business(section,commercialProject)}{/if}</main>
    </section>
  {/if}
  {#if reportOutput}<StudioReportOutput request={reportOutput} onFinish={closeOutput} pdfStatus={checkPdf} pdfRender={renderPdf} previewOnly={qaPreviewOnly} privatePdf={qaPrivatePdf} internalPdf={reportOutput.kind==='preview'&&reportOutput.internalPdf===true} beforeDownload={verifyOutput}/>{/if}
  {#if workspaceError}<div role="alert" class="ev-error bg-amber-50 text-amber-900 px-4 py-2 text-sm flex items-center gap-3"><span class="flex-1">{workspaceError}</span><button type="button" onclick={()=>workspaceError=''}>Cerrar aviso</button></div>{/if}
  {#if closePending}<div role="status" class="ev-error bg-white p-3">Verificando guardado…</div>{/if}
 {:else}
  <div class="grid h-full place-items-center p-5"><section class="w-full max-w-lg border rounded-xl bg-white p-6 space-y-4"><h1 class="text-2xl font-bold">EV Pro Studio</h1>{#if error}<p role="alert" class="text-amber-900">{error}</p><button type="button" class="border rounded-lg px-3 py-2" disabled={busy} onclick={open}>Reintentar conexión</button>{:else}<p role="status">{startupProgress.total?'Recuperando adjuntos de ingeniería…':'Consultando tu espacio de ingeniería…'}</p>{#if startupProgress.total}<progress class="w-full" max={startupProgress.total} value={startupProgress.done}></progress><p class="text-sm text-slate-600">{startupProgress.done} de {startupProgress.total} adjuntos verificados</p>{/if}{#if startupElapsed>=5}<p class="text-xs text-slate-500">Tiempo de carga: {startupElapsed} s. {startupProgress.total?'Verificando los archivos del espacio.':'Esperando la estructura de los expedientes.'} Los datos no se modifican durante esta consulta.</p>{/if}{/if}<button type="button" class="border rounded-lg px-3 py-2" onclick={()=>requestClose('exit')}>{inspection?.production?'Volver al expediente':'Volver a Bonaire'}</button><button type="button" class="border rounded-lg px-3 py-2" onclick={()=>requestClose('logout')}>Cerrar sesión</button></section></div>
 {/if}
 </div>
</div>
<style>
 .ev-workspace{position:fixed;inset:0;width:100%;height:100dvh;overflow:hidden;background:#f1f6f5;color:#18323a;z-index:100;display:flex;flex-direction:column}
 .ev-workspace-body.ev-proview-suspended{flex:0;min-height:0}.ev-workspace-body{position:relative;flex:1;min-height:0;overflow:hidden}
  .ev-inspection{position:relative;flex:none;z-index:5;background:#fff3d8;border-bottom:1px solid #c9a260;color:#583b0a;padding:7px 12px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:12px;min-height:40px;flex-wrap:wrap}.ev-inspection button{border:1px solid #a48750;border-radius:6px;padding:4px 8px;background:white}
 .ev-inspection.ev-transient{position:fixed;z-index:120;left:50%;bottom:18px;transform:translateX(-50%);max-width:min(680px,95vw);max-height:65dvh;overflow:auto;border:1px solid #b6cfcc;border-radius:14px;box-shadow:0 8px 28px #123a4140;background:white;color:#143f43;padding:14px}
 .ev-transient:has(dialog){background:transparent;border:0;padding:0}
 .ev-transient [role=alert]{color:#94331f}.ev-transient button{min-height:40px;border-color:#9cbfba}
 .ev-transient button.ev-open-design{background:#076861;color:white;border-color:#076861;min-height:36px;padding:6px 14px;font-weight:700}.ev-transient [role="alert"]{max-width:100%;overflow-wrap:anywhere}
 .ev-proview-embedded{display:flex;flex-direction:column;flex:1;min-height:0;background:white;overflow:hidden}.ev-proview-embedded header{display:flex;align-items:center;justify-content:space-between;padding:8px}.ev-proview-embedded iframe{width:100%;flex:1;min-height:0;border:0}dialog.ev-proview-preview{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(94vw,540px);max-height:90dvh;overflow:auto;padding:22px;background:white;color:#18323a;border:1px solid #cadbd8;border-radius:16px;box-shadow:0 18px 72px #06272c50;font:14px/1.5 system-ui}
 dialog.ev-proview-preview::backdrop{background:#102f3699}
 dialog.ev-proview-preview h2{font-size:21px;font-weight:750}
 .ev-transfer{display:grid;gap:6px;margin-block:12px;font-weight:600}
 .ev-transfer select{min-width:0;width:100%;padding:10px;background:#f5f9f9;border:1px solid #cadbd8;border-radius:8px}
 .ev-lines{margin:12px 0;overflow:auto;max-height:28dvh;overflow-wrap:anywhere;color:#4a676d}
 .ev-save-actions{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
 dialog.ev-proview-preview button{color:#14584f;border:1px solid #b8d2cd;min-height:42px;padding:9px 12px;border-radius:8px;background:#fff;margin:2px;font-weight:650}
 dialog.ev-proview-preview button.ev-primary{background:#08735f;color:#fff;flex:1;border-color:#08735f}
 dialog.ev-proview-preview button:disabled{opacity:.55}
 dialog.ev-proview-preview [role=alert]{color:#a03222}
 .ev-proview-lab{border:1px solid #a48750;border-radius:6px;padding:4px 8px;background:white;color:#18323a;text-decoration:none;font-weight:600}
 .ev-workspace iframe{display:block;width:100%;height:100%;border:0}
 .ev-business{position:absolute;inset:0 0 0 246px;overflow:auto;background:#f1f6f5}
 .ev-business-header{position:sticky;top:0;z-index:2;background:white;border-bottom:1px solid #d9e5e4;min-height:65px;padding:13px 30px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:13px;color:#62767b}
 .ev-business-main{max-width:1540px;margin:auto;padding:30px 34px 60px}
 .ev-error{position:absolute;bottom:12px;left:258px;right:12px;border:1px solid #e7c889;border-radius:9px;z-index:3}
 @media(max-width:850px){
 .ev-proview-embedded header{padding:4px 8px;gap:6px;font:12px/1.4 system-ui,sans-serif}
 .ev-proview-embedded header strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
 .ev-proview-embedded header button{flex:none;border:1px solid #cadbd8;border-radius:6px;background:white;padding:5px 8px;font:inherit}
 .ev-business{left:0}.ev-business-header{padding:12px 14px}.ev-business-main{padding:18px 14px 36px}.ev-error{left:12px}}
</style>
