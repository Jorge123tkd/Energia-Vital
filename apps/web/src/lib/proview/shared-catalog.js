// Shared ProView catalog records, carried inside the existing V2 catalog.
// Append-only immutable packages. No project data, customer scope or credentials.
import {createMaterialLibrary,parsePackageJSON,MAX_DESIGN_BYTES} from './material-library.js';
import {decodeProject} from './project-package.js';
import {createCatalogSession} from '../studio-v2-catalog.js';
const marker='ev-proview-shared-v1';
const bytes=s=>new TextEncoder().encode(s).length;
const cleanName=s=>{if(typeof s!=='string'||!s.trim()||s.length>160)throw Error('Nombre inválido');return s.trim()};
export function sharedRows(value){
 return value.library.filter(r=>r?.proviewFormat===marker&&['proview-material','proview-assembly'].includes(r.kind));
}
export function prepareSharedRow({kind,raw,name,schema,id}){
 if(typeof raw!=='string'||bytes(raw)>Math.min(MAX_DESIGN_BYTES,1024*1024))throw Error('Paquete compartido supera 1 MiB');
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('ID inválido');
 if(kind==='proview-material'){
  const p=parsePackageJSON(raw),lib=createMaterialLibrary(schema);lib.import(raw);
  if(p.materials.length!==1)throw Error('Comparte una ficha por operación');
  const m=p.materials[0];return {id,name:m.name,kind,family:'ProView · materiales',unit:m.unit,discipline:m.discipline,verified:false,proviewFormat:marker,proviewRaw:raw,proviewMaterialId:m.id,proviewMaterialRevision:m.revision};
 }
 if(kind==='proview-assembly'){
  const p=decodeProject(raw,schema);
  if(p.scene.id!=='assembly'||!p.scene.objects.length)throw Error('Conjunto inválido');
  return {id,name:cleanName(name),kind,family:'ProView · conjuntos',unit:'ud',discipline:'shared',verified:false,proviewFormat:marker,proviewRaw:raw};
 }
 throw Error('Tipo compartido inválido');
}
export function appendSharedRow(value,row,schema){
 const canonical=prepareSharedRow({kind:row.kind,raw:row.proviewRaw,name:row.name,schema,id:row.id});
 const existing=sharedRows(value).find(r=>r.id===canonical.id||(canonical.kind==='proview-material'&&r.kind===canonical.kind&&r.proviewMaterialId===canonical.proviewMaterialId&&r.proviewMaterialRevision===canonical.proviewMaterialRevision));
 if(existing){
  if(existing.kind!==canonical.kind||existing.name!==canonical.name||(canonical.kind==='proview-material'?JSON.stringify(parsePackageJSON(existing.proviewRaw).materials)!==JSON.stringify(parsePackageJSON(canonical.proviewRaw).materials)||parsePackageJSON(existing.proviewRaw).license!==parsePackageJSON(canonical.proviewRaw).license:existing.proviewRaw!==canonical.proviewRaw))throw Error('Referencia compartida en conflicto; crea otra revisión');
  return {value,added:false};
 }
 if(value.library.some(r=>r.id===canonical.id))throw Error('Identificador ya ocupado');
 const next={...value,library:[...value.library,canonical]};
 if(next.library.length>10000||bytes(JSON.stringify(next))>7.5*1024*1024)throw Error('Límite del catálogo compartido');
 return {value:next,added:true};
}

// Use the existing revision/CAS transport; a lost acknowledgement is retried
// with exactly the same operation, not a second catalog append.
export function createSharedCatalogSession({generation,schema,request,newId=()=>crypto.randomUUID()}){
 const session=createCatalogSession({generation,request,newId});
 const list=()=>sharedRows(session.inspect().value??{library:[]}).map(r=>({id:r.id,name:r.name,kind:r.kind,raw:r.proviewRaw}));
 return {status:()=>session.inspect(),close:()=>session.close(),list,
  async load(){await session.load();return list()},
  async add({kind,raw,name}){
   const state=session.inspect();if(!state.value||state.pendingOperation)throw Error('Consulta catálogo o reintenta guardado pendiente');
   const row=prepareSharedRow({kind,raw,name,schema,id:newId()});
   const next=appendSharedRow(state.value,row,schema);
   if(next.added){session.replaceCollection('library',next.value.library);session.prepare();await session.send()}
   return list();
  },
  async retry(){await session.send();return list()}
 };
}
