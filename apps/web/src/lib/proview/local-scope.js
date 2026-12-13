import {encodeProject,decodeProject} from './project-package.js';
import {parseDesignJSON,MAX_SCOPED_DESIGN_BYTES} from './material-library.js';
const keys=['dossier','project','generation','site'];
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
export function validateLocalScope(scope){
 if(!scope||Object.keys(scope).length!==keys.length||keys.some(k=>!Object.hasOwn(scope,k)||!valid(scope[k])))throw Error('Contexto de instalación inválido');
 return Object.fromEntries(keys.map(k=>[k,scope[k]]));
}
export function parseLocalScope(fragment){
 if(!fragment||fragment==='#')return null;
 const p=new URLSearchParams(fragment.replace(/^#/,'')),entries=[...p];
 if(entries.length!==keys.length||new Set(entries.map(([k])=>k)).size!==keys.length)throw Error('Contexto de instalación inválido');
 return validateLocalScope(Object.fromEntries(entries));
}
export function encodeScopedLocalProject(scene,library,scope){
 if(!scope)return encodeProject(scene,library);
 const raw=JSON.stringify({format:'ev-proview-scoped-local',schemaVersion:1,scope:validateLocalScope(scope),design:encodeProject(scene,library)});
 if(new TextEncoder().encode(raw).byteLength>MAX_SCOPED_DESIGN_BYTES)throw Error('Paquete vinculado supera 8 MiB');
 return raw;
}
export function decodeScopedLocalProject(raw,schema,scope){
 const parsed=parseDesignJSON(raw,{scoped:true});
 if(parsed?.format!=='ev-proview-scoped-local'){
  if(scope)throw Error('Paquete sin vínculo: abre el laboratorio independiente para importarlo');
  return decodeProject(raw,schema);
 }
 if(parsed.schemaVersion!==1||Object.keys(parsed).sort().join(',')!=='design,format,schemaVersion,scope'||typeof parsed.design!=='string')throw Error('Paquete vinculado inválido');
 const saved=validateLocalScope(parsed.scope);
 if(!scope||keys.some(k=>saved[k]!==scope[k]))throw Error('Paquete de otra instalación o contexto');
 return decodeProject(parsed.design,schema);
}
