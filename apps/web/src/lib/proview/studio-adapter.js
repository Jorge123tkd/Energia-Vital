import {validateLocalScope} from './local-scope.js';
import {decodeProject,encodeProject} from './project-package.js';
import {validateProject,prepareProjectWrite,confirmedWrite,projectPath} from '../studio-v2-editor.js';
// Match the existing Studio project bridge limit; count UTF-8, not JS characters.
// This is a client-side preflight, not a substitute for Worker enforcement.
export const MAX_STUDIO_PROJECT_WRITE_BYTES=8*1024*1024;
export function encodeStudioProjectWrite(payload){
 const bytes=JSON.stringify(payload);
 const size=new TextEncoder().encode(bytes).byteLength;
 if(size>MAX_STUDIO_PROJECT_WRITE_BYTES)throw Object.assign(Error('El proyecto completo supera 8 MiB; no se ha enviado ningún cambio'),{status:413});
 return bytes;
}
// Pure QA adapter. Caller must authorize scope server-side; does not perform network writes.
export function readStudioProView(result,scope,schema){
 const r=validateProject(result,scope.dossier,scope.project,scope.generation);
 const site=r.project.sites.find(s=>s.id===scope.site);
 if(!site)throw Error('Instalación no disponible');
 const saved=site.proview;
 if(saved===undefined||saved===null)return {revision:r.revision,design:null};
 if(typeof saved!=='string')throw Error('Formato ProView no admitido');
 return {revision:r.revision,design:decodeProject(saved,schema)};
}
export function prepareStudioProViewWrite({result,scope,expected,raw,schema,uuid}){
 const current=readStudioProView(result,scope,schema);
 if(current.revision!==expected)throw Object.assign(Error('Revisión desactualizada'),{status:409});
 const decoded=decodeProject(raw,schema),canonical=encodeProject(decoded.scene,decoded.library);
 const next=structuredClone(result.project),site=next.sites.find(s=>s.id===scope.site);
 site.proview=canonical;
 return prepareProjectWrite(next,scope.dossier,expected,uuid);
}
export function confirmStudioProViewWrite(receipt,payload){
 return confirmedWrite(receipt,payload);
}

// The parent supplies an already authorized transport; no tokens in the editor.
// Freeze scope, retain exact write bytes if acknowledgement is lost.
export function createStudioProViewSession({scope,schema,request,authorize,uuid}){
 if(typeof request!=='function'||typeof authorize!=='function')throw Error('Transporte autorizado requerido');
 const target=Object.freeze(validateLocalScope(scope));let current=null,pending=null,busy=false,blocked=false,closed=false;
 function guard(){if(closed||!authorize(target))throw Error('Acceso a instalación no autorizado')}
 async function exclusive(fn){guard();if(busy)throw Error('Operación en curso');busy=true;try{return await fn()}finally{busy=false}}
 return {
  status:()=>({busy,blocked,pending:!!pending,revision:current?.revision??null}),
  close(){closed=true;current=null;pending=null;blocked=true},
  async load(){return exclusive(async()=>{if(pending)throw Error('Guardado pendiente de confirmación');
   const result=await request('GET',target);guard();const checked=readStudioProView(result,target,schema);current=structuredClone(result);blocked=false;return checked;
  })},
  async save(raw){return exclusive(async()=>{
   if(blocked||!current)throw Error('Recarga la revisión antes de guardar');
   if(pending&&raw!==pending.raw)throw Error('Confirma primero el intento pendiente');
   if(!pending){const payload=prepareStudioProViewWrite({result:current,scope:target,expected:current.revision,raw,schema,uuid});pending={raw,bytes:encodeStudioProjectWrite(payload),payload}}
   const attempt=pending;
   try{
    const receipt=await request('PUT',target,attempt.bytes);guard();const result=confirmStudioProViewWrite(receipt,attempt.payload);
    current={...current,revision:result.revision,project:attempt.payload.project};pending=null;blocked=result.conflict;return result;
   }catch(err){if(err.status===409){blocked=true;pending=null}throw err}
  })}
 };
}

// Uses the same scoped URL and options as the Studio parent. Explicit QA gate;
// credentials and server-side authorization remain the parent's responsibility.
export function createStudioProViewTransport({apiRequest,auth,qaEnabled,authorize}){
 if(typeof apiRequest!=='function'||typeof auth!=='function'||typeof authorize!=='function'||qaEnabled!==true)throw Error('Transporte ProView deshabilitado');
 return async(method,scope,bytes)=>{
  scope=validateLocalScope(scope);
  if(!authorize(scope))throw Object.assign(Error('Instalación no autorizada'),{status:403});
  if(!['GET','PUT'].includes(method))throw Error('Método no admitido');
  if(method==='PUT'&&(typeof bytes!=='string'||!bytes.length))throw Error('Operación de guardado inválida');
  if(method==='PUT'&&new TextEncoder().encode(bytes).byteLength>MAX_STUDIO_PROJECT_WRITE_BYTES)throw Object.assign(Error('El proyecto completo supera 8 MiB'),{status:413});
  const options={method,headers:auth(),cache:'no-store',signal:AbortSignal.timeout(30000)};
  if(method==='PUT')options.body=bytes;
  const response=await apiRequest(projectPath(scope.dossier,scope.project,scope.generation),options);
  if(!authorize(scope))throw Object.assign(Error('Sesión o instalación cambió'),{status:403});
  return response;
 };
}
