import {scenePvCapacity} from './solar-analysis.js';
import {pack} from '../engineering-assets.js';
import {prepareInventoryTransfer} from './studio-inventory.js';
import {validateProject,prepareProjectWrite,loadAttachment,confirmedWrite,projectPath,applyScopedEdits} from '../studio-v2-editor.js';
import {validateLocalScope} from './local-scope.js';
import {encodeProject,decodeProject} from './project-package.js';
import {MAX_DESIGN_BYTES} from './material-library.js';
import {encodeStudioProjectWrite} from './studio-adapter.js';
const prefix='data:application/json;base64,';
const validHash=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h);
function checkedSite(result,scope){
 const s=validateLocalScope(scope),r=validateProject(result,s.dossier,s.project,s.generation);
 const site=r.project.sites.find(v=>v.id===s.site);
 if(!site)throw Error('Instalación no disponible');
 return {s,r,site};
}
function toData(raw){
 const bytes=new TextEncoder().encode(raw);
 if(bytes.length>MAX_DESIGN_BYTES)throw Error('Diseño supera 6 MiB');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return prefix+btoa(binary);
}
function fromData(data){
 if(typeof data!=='string'||!data.startsWith(prefix)||data.length>prefix.length+4*Math.ceil(MAX_DESIGN_BYTES/3))throw Error('Adjunto ProView inválido');
 const encoded=data.slice(prefix.length),binary=atob(encoded);
 if(btoa(binary)!==encoded||binary.length>MAX_DESIGN_BYTES)throw Error('Adjunto ProView inválido');
 return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,c=>c.charCodeAt(0)));
}
export async function readStudioDesignAsset({result,scope,schema,request,authorize}){
 const {s,r,site}=checkedSite(result,scope);
 if(typeof authorize!=='function'||!authorize(s))throw Error('Instalación no autorizada');
 const saved=site.proview;
 if(saved==null)return {revision:r.revision,design:null};
 // Legacy experimental inline packages remain readable without fetching attachments.
 if(typeof saved==='string')return {revision:r.revision,design:decodeProject(saved,schema)};
 if(!saved||typeof saved!=='object'||Array.isArray(saved)||!validHash(saved.__evAsset)||Object.keys(saved).length!==1)throw Error('Referencia ProView inválida');
 const data=await loadAttachment(r.project,saved.__evAsset,request);
 if(!authorize(s))throw Error('Instalación no autorizada');
 return {revision:r.revision,design:decodeProject(fromData(data),schema)};
}
// Pure preparation. Upload via existing asset endpoint before committing project
// revision. Never remove old immutable objects or write to the Worker here.
export async function prepareStudioDesignAssetWrite({result,scope,expected,raw,schema,uuid,includeNewMaterials=false,syncExisting=false,syncElectrical=false}){
 const {s,r}=checkedSite(result,scope);
 if(r.revision!==expected)throw Object.assign(Error('Revisión desactualizada'),{status:409});
 const design=decodeProject(raw,schema),canonical=encodeProject(design.scene,design.library);
 const {snapshot,assets}=await pack({design:toData(canonical)});
 const hash=snapshot.design.__evAsset;
 if(typeof includeNewMaterials!=='boolean'||typeof syncExisting!=='boolean'||typeof syncElectrical!=='boolean'||(syncExisting&&!includeNewMaterials))throw Error('Confirmación de materiales inválida');
 const inventory=includeNewMaterials?prepareInventoryTransfer({project:r.project,scope:s,scene:design.scene,library:design.library,uuid,syncExisting}):null;
 const changes=inventory?[inventory.change]:[];
 if(syncElectrical){const capacity=scenePvCapacity(design.scene,design.library);if(!capacity.canSync)throw Error('No se puede trasladar una potencia uniforme: revisa los módulos FV');changes.push({site:s.site,key:'panels',value:capacity.panels},{site:s.site,key:'watts',value:capacity.watts})}
 const project=changes.length?applyScopedEdits(r.project,changes):structuredClone(r.project);
 project.sites.find(site=>site.id===s.site).proview={__evAsset:hash};
 const payload=prepareProjectWrite(project,s.dossier,expected,uuid);
 return {hash,asset:{data:assets.get(hash)},payload,bytes:encodeStudioProjectWrite(payload),inventory:inventory?{added:inventory.added.length,changed:inventory.changed.length,removed:inventory.removed.length,unchanged:inventory.unchanged.length}:null};
}

// QA-only session. The parent owns credentials, authorization and renderer lifecycle.
// Transport is injected so the same code can be exercised without remote resources.
export function createStudioDesignAssetSession({scope,schema,request,authorize,qaEnabled,uuid}){
 if(qaEnabled!==true||typeof request!=='function'||typeof authorize!=='function')throw Error('Guardado ProView deshabilitado');
 const target=Object.freeze(validateLocalScope(scope)),url=projectPath(target.dossier,target.project,target.generation),assetBase='/api/studio/v1/engineering/assets/';
 let current=null,pending=null,busy=false,blocked=false,closed=false;
 const guard=()=>{if(closed||!authorize(target))throw Error('Instalación no autorizada')};
 async function call(method,path,body){guard();const value=await request(method,path,body);guard();return value}
 async function exclusive(fn){guard();if(busy)throw Error('Operación en curso');busy=true;try{return await fn()}finally{busy=false}}
 return {
  confirmedProject(){
   guard();if(!current||busy||pending||blocked)throw Error('El proyecto aún no está confirmado');
   return structuredClone(current.project);
  },
  status:()=>({busy,blocked,pending:!!pending,revision:current?.revision??null}),
  close(){closed=true;current=null;pending=null;blocked=true},
  async load(){return exclusive(async()=>{
   if(pending)throw Error('Guardado pendiente de confirmación');
   const result=await call('GET',url);
   const value=await readStudioDesignAsset({result,scope:target,schema,request:path=>call('GET',path),authorize:()=>!closed&&authorize(target)});
   guard();current=structuredClone(result);blocked=false;return value;
  })},
  async save(raw,{includeNewMaterials=false,syncExisting=false,syncElectrical=false}={}){return exclusive(async()=>{
   if(blocked||!current)throw Error('Recarga la revisión antes de guardar');
   if(pending&&(pending.raw!==raw||pending.includeNewMaterials!==includeNewMaterials||pending.syncExisting!==syncExisting||pending.syncElectrical!==syncElectrical))throw Error('Confirma primero el intento pendiente');
   if(!pending){
    const prepared=await prepareStudioDesignAssetWrite({result:current,scope:target,expected:current.revision,raw,schema,uuid,includeNewMaterials,syncExisting,syncElectrical});
    guard();pending={...prepared,raw,includeNewMaterials,syncExisting,syncElectrical,uploaded:false};
   }
   const attempt=pending;
   if(!attempt.uploaded){
    // The existing PUT is content-addressed and verifies stored bytes before ACK.
    // Do not trust a metadata-only existence check as proof of integrity.
    const assetReceipt=await call('PUT',assetBase+attempt.hash,JSON.stringify(attempt.asset));
    if(assetReceipt?.ok!==true||assetReceipt.hash!==attempt.hash)throw Error('Adjunto no confirmado');
    attempt.uploaded=true;
   }
   try{
    const receipt=await call('PUT',url,attempt.bytes),result=confirmedWrite(receipt,attempt.payload);
    current={...current,revision:result.revision,project:attempt.payload.project};
    pending=null;blocked=result.conflict;return result;
   }catch(e){if(e.status===409){pending=null;blocked=true}throw e}
  })}
 };
}
