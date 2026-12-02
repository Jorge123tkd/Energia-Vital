// Isolated QA client. No legacy workspace snapshot or background attachment downloads.
export type Kind='companies'|'projects';
export type Cursor={name:string;id:string};
export type Entry={id:string;name:string;parent_id:string|null;revision:string;archived?:boolean};
export type Attachment={hash:string;name:string;site:string;kind:'image'|'document'|'other'};
type Context={mode:'qa-read-only';generation:string;sourceRevision:string};
export type Page=Context&{records:Entry[];next:Cursor|null};
export type Detail=Context&{record:Record<string,any>;revision:string;attachmentCount:number;canEdit:boolean;technical:TechnicalCapability[];archived:boolean;canArchive:boolean;canManageAssets:boolean};
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const hashOK=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function context(value:any,expected?:string):Context{
 if(value?.mode!=='qa-read-only'||typeof value.generation!=='string'||!/^g-[a-f0-9]{64}$/.test(value.generation)||typeof value.sourceRevision!=='string'||(expected&&value.generation!==expected))throw Error('La generación de prueba cambió. Actualiza el listado.');
 return {mode:value.mode,generation:value.generation,sourceRevision:value.sourceRevision};
}
export function listPath(kind:Kind,search='',parent:string|null=null,after:Cursor|null=null,state:'all'|'active'|'archived'='all'){
 if(!['companies','projects'].includes(kind)||search.length>100||(parent!==null&&(kind!=='projects'||!validId(parent)))||(after&&(!validId(after.id)||typeof after.name!=='string'||after.name.length>200)))throw Error('Consulta inválida');
 const q=new URLSearchParams({limit:'20'});if(state!=='all')q.set('state',state);if(search.trim())q.set('q',search.trim());if(parent)q.set('parent',parent);if(after){q.set('afterName',after.name);q.set('afterId',after.id)}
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
 return {...meta,records:rows.map(({id,name,parent_id,revision,archived})=>({id,name,parent_id,revision,archived:archived===true})),next};
}
export function detailResult(value:any,kind:Kind,id:string,expected:string):Detail{
 const meta=context(value,expected),r=value.record;
 if(!r||Array.isArray(r)||r.id!==id||typeof r.name!=='string'||typeof value.revision!=='string'||!Number.isSafeInteger(value.attachmentCount)||value.attachmentCount<0||(kind==='projects'&&(!validId(r.companyId)||!Array.isArray(r.sites))))throw Error('Registro no confirmado');
 const canEdit=value.canEdit===true;
 const technical:TechnicalCapability[]=canEdit&&Array.isArray(value.technical)?value.technical.filter((x:any)=>validId(x?.siteId)&&Array.isArray(x.fields)&&x.fields.every((k:unknown)=>typeof k==='string'&&Object.hasOwn(technicalFields,k))&&typeof x.material==='boolean').map((x:any)=>({siteId:x.siteId,fields:[...new Set<string>(x.fields)],material:x.material})):[];
 return {...meta,record:r,revision:value.revision,attachmentCount:value.attachmentCount,canEdit,technical,archived:value.archived===true,canArchive:value.canArchive===true,canManageAssets:kind==='projects'&&value.canManageAssets===true};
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

export type TechnicalCapability={siteId:string;fields:string[];material:boolean};
export type SiteEdit={siteId:string;fields?:Record<string,string|number>;material?:{id:string;fields:{qty?:number;note?:string}}};
export type ProjectEdit={generation:string;expectedRevision:string;operationId:string;changes:{name?:string;objective?:string;site?:SiteEdit;asset?:AssetAction;lifecycle?:{archived:boolean;reason:string};phone?:string;email?:string;address?:string;province?:string;municipality?:string;notes?:string}};
export function projectEdit(detail:Detail,name:string,objective:string,operationId:string,site?:SiteEdit):ProjectEdit|null{
 if(!detail.canEdit||!validId(detail.record.id)||!validId(operationId))throw Error('Edición QA no autorizada');
 if(!name.trim()||name.trim().length>200||objective.length>4000)throw Error('Comprueba el nombre y objetivo del proyecto.');
 const changes:ProjectEdit['changes']={};
 if(name.trim()!==detail.record.name)changes.name=name.trim();
 if(objective!==(detail.record.objective||''))changes.objective=objective;
 if(site)changes.site=site;
 return Object.keys(changes).length?{generation:detail.generation,expectedRevision:detail.revision,operationId,changes}:null;
}
export function editReceipt(value:any,id:string,patch:ProjectEdit){
 if(value?.ok!==true||value.mode!=='qa-write'||value.generation!==patch.generation||value.id!==id||value.revision!=='v3-'+patch.operationId||typeof value.replayed!=='boolean')throw Error('Guardado no confirmado. Conserva los cambios.');
 return value.revision as string;
}

export const technicalFields:Record<string,{label:string;min?:number;max?:number;integer?:boolean}> = {
 hours:{label:'Jornada laboral (h)',min:0,max:24,integer:true},start:{label:'Inicio laboral (h)',min:0,max:23,integer:true},work:{label:'Carga laboral (kW)',min:0,max:1000},rest:{label:'Carga fuera de jornada (kW)',min:0,max:1000},
 panels:{label:'Paneles (ud)',min:0,max:12000,integer:true},watts:{label:'Potencia por panel (W)',min:100,max:1000},sun:{label:'Horas solares pico',min:0,max:10},pr:{label:'Rendimiento FV (%)',min:0,max:100},battery:{label:'Batería nominal (kWh)',min:0,max:5000},inverter:{label:'Inversores (kW)',min:0,max:1500},soc:{label:'SOC inicial (%)',min:0,max:100},outStart:{label:'Inicio del apagón (h)',min:0,max:23,integer:true},outHours:{label:'Duración del apagón (h)',min:0,max:24,integer:true},
 notes:{label:'Observaciones'},gridNotes:{label:'Red eléctrica'},roof:{label:'Cubierta'},risks:{label:'Riesgos'},compatibility:{label:'Compatibilidad'}
};
export function siteEdit(detail:Detail,siteId:string,fieldDraft:Record<string,string>,materialId:string,materialDraft:Record<string,string>):SiteEdit|undefined{
 if(!Object.keys(fieldDraft).length&&!Object.keys(materialDraft).length)return;
 const cap=detail.technical.find(x=>x.siteId===siteId);
 const site=detail.record.sites?.find((x:any)=>x.id===siteId);
 if(!cap||!site||!validId(siteId))throw Error('Instalación no habilitada');
 const result:SiteEdit={siteId};
 for(const [key,raw] of Object.entries(fieldDraft)){
  const spec=technicalFields[key];
  if(!cap.fields.includes(key)||!spec)throw Error('Campo no habilitado');
  let value:string|number=raw;
  if(spec.min!==undefined){
   value=Number(raw);
   if(!raw.trim()||!Number.isFinite(value)||value<spec.min||value>spec.max!||(spec.integer&&!Number.isInteger(value)))throw Error('Comprueba '+spec.label);
  }else if(raw.length>4000)throw Error('Texto demasiado largo');
  if(value!==site[key]){result.fields??={};result.fields[key]=value}
 }
 if(Object.keys(materialDraft).length){
  const m=site.materials?.find((x:any)=>x.id===materialId);
  if(!cap.material||!m||!validId(materialId))throw Error('Partida no habilitada');
  const fields:NonNullable<SiteEdit['material']>['fields']={};
  for(const [key,raw] of Object.entries(materialDraft)){
   if(key==='qty'){const n=Number(raw);if(!raw.trim()||!Number.isFinite(n)||n<0||n>1000000||m.installed!=null||m.spare!=null||m.designCatalogId)throw Error('Cantidad no editable');if(n!==m.qty)fields.qty=n}
   else if(key==='note'){if(raw.length>2000)throw Error('Nota demasiado larga');if(raw!==(m.note||''))fields.note=raw}
   else throw Error('Campo de partida no habilitado');
  }
  if(Object.keys(fields).length)result.material={id:materialId,fields};
 }
 return result.fields||result.material?result:undefined;
}

export const companyFields={phone:'Teléfono',email:'Correo',address:'Dirección',province:'Provincia',municipality:'Municipio',notes:'Observaciones internas'} as const;
export function companyEdit(detail:Detail,name:string,draft:Record<string,string>,operationId:string):ProjectEdit|null{
 if(!detail.canEdit||detail.archived||!validId(operationId)||!name.trim()||name.trim().length>200)throw Error('Edición de expediente no válida');
 const changes:ProjectEdit['changes']={};
 if(name.trim()!==detail.record.name)changes.name=name.trim();
 for(const [key,raw] of Object.entries(draft)){
  if(!Object.hasOwn(companyFields,key)||raw.length>(key==='notes'?4000:500))throw Error('Campo de expediente inválido');
  if(raw.trim()!==(detail.record[key]||''))(changes as Record<string,unknown>)[key]=raw.trim();
 }
 return Object.keys(changes).length?{generation:detail.generation,expectedRevision:detail.revision,operationId,changes}:null;
}
export function archiveEdit(detail:Detail,reason:string,operationId:string):ProjectEdit{
 if(!detail.canArchive||!validId(operationId)||reason.trim().length<5||reason.length>500)throw Error('Indica el motivo de 5 a 500 caracteres.');
 return {generation:detail.generation,expectedRevision:detail.revision,operationId,changes:{lifecycle:{archived:!detail.archived,reason:reason.trim()}}};
}

export type AssetAction={action:'attach';siteId:string;kind:'images'|'files';assetId:string;hash:string;name:string;caption:string}|{action:'remove';siteId:string;kind:'images'|'files';assetId:string};
export function assetEdit(detail:Detail,action:AssetAction,operationId:string):ProjectEdit{
 if(!detail.canManageAssets||!validId(action.siteId)||!validId(action.assetId)||!validId(operationId)||!detail.record.sites?.some((s:any)=>s.id===action.siteId))throw Error('Gestión de archivo no habilitada');
 return {generation:detail.generation,expectedRevision:detail.revision,operationId,changes:{asset:action}};
}
export async function prepareAsset(file:File){
 if(!file.size||file.size>15*1024*1024||! /^(image\/(png|jpeg|gif|webp|avif)|application\/pdf)$/.test(file.type)||file.name.length>200)throw Error('Selecciona una imagen o PDF de hasta 15 MiB.');
 const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('No se pudo leer el archivo'));reader.onerror=()=>reject(Error('No se pudo leer el archivo'));reader.readAsDataURL(file)});
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))),b=>b.toString(16).padStart(2,'0')).join('');
 return {data,hash};
}
export async function stageAsset(detail:Detail,token:string,data:string,hash:string){
 const response=await fetch(detailPath('projects',detail.record.id,hash),{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'text/plain;charset=UTF-8','X-Studio-Generation':detail.generation,'X-Studio-Revision':detail.revision},cache:'no-store',body:data,signal:AbortSignal.timeout(180000)});
 const value=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(value.error||'No se confirmó la subida');
 if(value.ok!==true||value.mode!=='qa-asset-staged'||value.hash!==hash||value.generation!==detail.generation||value.id!==detail.record.id||value.revision!==detail.revision)throw Error('Recibo de archivo inválido');
}
export function removableAssets(detail:Detail){
 const out:{siteId:string;kind:'images'|'files';assetId:string;name:string}[]=[];
 for(const site of detail.record.sites||[]){
  for(const kind of ['images','files'] as const){
   const rows=site[kind];if(!Array.isArray(rows)||!validId(site.id))continue;
   for(const a of rows)if(validId(a?.assetId)&&rows.filter((b:any)=>b.assetId===a.assetId).length===1&&!a.publish&&!site.images?.some((b:any)=>b.originalId===a.assetId))out.push({siteId:site.id,kind,assetId:a.assetId,name:typeof a.name==='string'?a.name:a.assetId});
  }
 }
 return out;
}
