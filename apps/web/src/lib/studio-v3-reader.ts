// Isolated QA client. No legacy workspace snapshot or background attachment downloads.
export type Kind='companies'|'projects';
export type Cursor={name:string;id:string};
export type Entry={id:string;name:string;parent_id:string|null;revision:string};
export type Attachment={hash:string;name:string;site:string;kind:'image'|'document'|'other'};
type Context={mode:'qa-read-only';generation:string;sourceRevision:string};
export type Page=Context&{records:Entry[];next:Cursor|null};
export type Detail=Context&{record:Record<string,any>;revision:string;attachmentCount:number;canEdit:boolean};
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const hashOK=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function context(value:any,expected?:string):Context{
 if(value?.mode!=='qa-read-only'||typeof value.generation!=='string'||!/^g-[a-f0-9]{64}$/.test(value.generation)||typeof value.sourceRevision!=='string'||(expected&&value.generation!==expected))throw Error('La generación de prueba cambió. Actualiza el listado.');
 return {mode:value.mode,generation:value.generation,sourceRevision:value.sourceRevision};
}
export function listPath(kind:Kind,search='',parent:string|null=null,after:Cursor|null=null){
 if(!['companies','projects'].includes(kind)||search.length>100||(parent!==null&&(kind!=='projects'||!validId(parent)))||(after&&(!validId(after.id)||typeof after.name!=='string'||after.name.length>200)))throw Error('Consulta inválida');
 const q=new URLSearchParams({limit:'20'});if(search.trim())q.set('q',search.trim());if(parent)q.set('parent',parent);if(after){q.set('afterName',after.name);q.set('afterId',after.id)}
 return '/api/studio/v1/engineering/v3/'+kind+'?'+q;
}
export function detailPath(kind:Kind,id:string,hash?:string){
 if(!['companies','projects'].includes(kind)||!validId(id)||(hash!==undefined&&(kind!=='projects'||!hashOK(hash))))throw Error('Identificador inválido');
 return '/api/studio/v1/engineering/v3/'+kind+'/'+id+(hash?'/assets/'+hash:'');
}
export function pageResult(value:any,expected?:string):Page{
 const meta=context(value,expected),rows=value.records;
 if(!Array.isArray(rows)||rows.length>20||new Set(rows.map(r=>r?.id)).size!==rows.length||rows.some(r=>!validId(r?.id)||typeof r.name!=='string'||typeof r.revision!=='string'||!(r.parent_id===null||validId(r.parent_id))))throw Error('Página de expedientes inválida');
 const next=value.next;
 if(next!==null&&(!validId(next?.id)||typeof next.name!=='string'||next.name.length>200||!rows.length||next.id!==rows.at(-1).id))throw Error('Paginación inválida');
 return {...meta,records:rows.map(({id,name,parent_id,revision})=>({id,name,parent_id,revision})),next};
}
export function detailResult(value:any,kind:Kind,id:string,expected:string):Detail{
 const meta=context(value,expected),r=value.record;
 if(!r||Array.isArray(r)||r.id!==id||typeof r.name!=='string'||typeof value.revision!=='string'||!Number.isSafeInteger(value.attachmentCount)||value.attachmentCount<0||(kind==='projects'&&(!validId(r.companyId)||!Array.isArray(r.sites))))throw Error('Registro no confirmado');
 return {...meta,record:r,revision:value.revision,attachmentCount:value.attachmentCount,canEdit:kind==='projects'&&value.canEdit===true};
}
export function attachments(project:Record<string,any>):Attachment[]{
 const result:Attachment[]=[],seen=new Set<string>();
 function walk(v:any,site:string,name:string,kind:Attachment['kind'],depth=0){
  if(depth>20)throw Error('Registro demasiado profundo');
  if(!v||typeof v!=='object')return;
  if(Object.hasOwn(v,'__evAsset')){
   if(!hashOK(v.__evAsset)||Object.keys(v).length!==1)throw Error('Adjunto inválido');
   if(!seen.has(v.__evAsset)){seen.add(v.__evAsset);result.push({hash:v.__evAsset,name:name||'Adjunto '+result.length,site,kind})}return;
  }
  const nextName=typeof v.name==='string'?v.name:name;
  for(const [k,child] of Object.entries(v))walk(child,site,nextName,k==='images'?'image':k==='files'?'document':kind,depth+1);
 }
 for(const s of project.sites||[])walk(s,typeof s.name==='string'?s.name:'Instalación','','other');
 for(const [k,v] of Object.entries(project))if(k!=='sites')walk(v,'Proyecto','','other');
 return result;
}
export async function attachmentResult(value:any,hash:string,expected:string):Promise<Blob>{
 context(value,expected);
 if(value.hash!==hash||typeof value.data!=='string'||value.data.length>21*1024*1024)throw Error('Adjunto inválido');
 const match=value.data.match(/^data:([a-z0-9!#$&^_.+/-]+);base64,([A-Za-z0-9+/]+={0,2})$/i);
 if(!match)throw Error('Formato de archivo inválido');
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value.data))),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==hash)throw Error('Integridad del adjunto no confirmada');
 const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
 // Never render arbitrary HTML or SVG from private attachments.
 const mime=match[1].toLowerCase();
 return new Blob([bytes],{type:['image/png','image/jpeg','image/webp','image/gif','image/avif','application/pdf'].includes(mime)?mime:'application/octet-stream'});
}

export type ProjectEdit={generation:string;expectedRevision:string;operationId:string;changes:{name?:string;objective?:string}};
export function projectEdit(detail:Detail,name:string,objective:string,operationId:string):ProjectEdit|null{
 if(!detail.canEdit||!validId(detail.record.id)||!validId(operationId))throw Error('Edición QA no autorizada');
 if(!name.trim()||name.trim().length>200||objective.length>4000)throw Error('Comprueba el nombre y objetivo del proyecto.');
 const changes:ProjectEdit['changes']={};
 if(name.trim()!==detail.record.name)changes.name=name.trim();
 if(objective!==(detail.record.objective||''))changes.objective=objective;
 return Object.keys(changes).length?{generation:detail.generation,expectedRevision:detail.revision,operationId,changes}:null;
}
export function editReceipt(value:any,id:string,patch:ProjectEdit){
 if(value?.ok!==true||value.mode!=='qa-write'||value.generation!==patch.generation||value.id!==id||value.revision!=='v3-'+patch.operationId||typeof value.replayed!=='boolean')throw Error('Guardado no confirmado. Conserva los cambios.');
 return value.revision as string;
}
