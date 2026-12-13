import {pack} from '../engineering-assets.js';
import {validateProject,prepareProjectWrite,loadAttachment} from '../studio-v2-editor.js';
import {validateLocalScope} from './local-scope.js';
import {encodeProject,decodeProject} from './project-package.js';
import {MAX_PACKAGE_BYTES} from './material-library.js';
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
 if(bytes.length>MAX_PACKAGE_BYTES)throw Error('Diseño supera 1 MiB');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return prefix+btoa(binary);
}
function fromData(data){
 if(typeof data!=='string'||!data.startsWith(prefix)||data.length>prefix.length+4*Math.ceil(MAX_PACKAGE_BYTES/3))throw Error('Adjunto ProView inválido');
 const encoded=data.slice(prefix.length),binary=atob(encoded);
 if(btoa(binary)!==encoded||binary.length>MAX_PACKAGE_BYTES)throw Error('Adjunto ProView inválido');
 return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,c=>c.charCodeAt(0)));
}
export async function readStudioDesignAsset({result,scope,schema,request,authorize}){
 const {s,r,site}=checkedSite(result,scope);
 if(typeof authorize!=='function'||!authorize(s))throw Error('Instalación no autorizada');
 const saved=site.proview;
 if(saved==null)return {revision:r.revision,design:null};
 // Legacy experimental inline packages remain readable without fetching attachments.
 if(typeof saved==='string')return {revision:r.revision,design:decodeProject(saved,schema)};
 if(!validHash(saved.__evAsset)||Object.keys(saved).length!==1)throw Error('Referencia ProView inválida');
 const data=await loadAttachment(r.project,saved.__evAsset,request);
 if(!authorize(s))throw Error('Instalación no autorizada');
 return {revision:r.revision,design:decodeProject(fromData(data),schema)};
}
// Pure preparation. Upload via existing asset endpoint before committing project
// revision. Never remove old immutable objects or write to the Worker here.
export async function prepareStudioDesignAssetWrite({result,scope,expected,raw,schema,uuid}){
 const {s,r}=checkedSite(result,scope);
 if(r.revision!==expected)throw Object.assign(Error('Revisión desactualizada'),{status:409});
 const design=decodeProject(raw,schema),canonical=encodeProject(design.scene,design.library);
 const {snapshot,assets}=await pack({design:toData(canonical)});
 const hash=snapshot.design.__evAsset,project=structuredClone(r.project);
 project.sites.find(site=>site.id===s.site).proview={__evAsset:hash};
 const payload=prepareProjectWrite(project,s.dossier,expected,uuid);
 return {hash,asset:{data:assets.get(hash)},payload,bytes:encodeStudioProjectWrite(payload)};
}
