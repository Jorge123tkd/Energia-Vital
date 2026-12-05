// Scoped V2 transport: never reads or writes /v1/engineering/manifest.
import {unpack} from './engineering-assets.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const rev=x=>typeof x==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const base='/api/studio/v2/engineering/dossiers';
export function dossierPath(dossier,generation){if(!id(dossier)||!id(generation))throw Error('Expediente o generación inválidos');return base+'/'+encodeURIComponent(dossier)+'?generation='+encodeURIComponent(generation)}
export function indexPath({generation='',after='',q='',dossier='',indexRevision=null}={}){if(generation&&!id(generation)||after&&(!id(after)||!generation)||dossier&&!id(dossier)||q.length>80)throw Error('Consulta inválida');const p=new URLSearchParams({limit:'50'});if(generation)p.set('generation',generation);if(after)p.set('after',after);if(q.trim())p.set('q',q.trim());if(indexRevision!==null){if(!Number.isSafeInteger(indexRevision)||indexRevision<0)throw Error('Revisión de índice inválida');p.set('indexRevision',String(indexRevision))}return base+(dossier?'/'+encodeURIComponent(dossier)+'/projects':'')+'?'+p}
export function validatePage(result,{generation='',projects=false}={}){
 if(!result||!id(result.generation)||(generation&&result.generation!==generation)||!Array.isArray(result.items)||result.items.length>50||new Set(result.items.map(r=>r?.id)).size!==result.items.length||result.items.some(r=>!id(r?.id)||typeof r.name!=='string'||(projects?typeof r.status!=='string':typeof r.type!=='string'||!Number.isInteger(r.projectCount)||r.projectCount<0||![0,1].includes(r.archived)))||(result.next!==null&&(!id(result.next)||result.next!==result.items.at(-1)?.id)))throw Error('Página V2 inválida');
 if(result.indexRevision!==undefined&&(!Number.isSafeInteger(result.indexRevision)||result.indexRevision<0))throw Error('Revisión de índice inválida');
 return result;
}
export function validateDossier(result,dossier,generation){
 const s=result?.snapshot;
 if(result?.generation!==generation||!rev(result.revision)||!s||Object.keys(s).sort().join(',')!=='company,projects'||s.company?.id!==dossier||!Array.isArray(s.projects)||s.projects.length>500||new Set(s.projects.map(p=>p?.id)).size!==s.projects.length||s.projects.some(p=>!id(p?.id)||p.companyId!==dossier||!Array.isArray(p.sites)||new Set(p.sites.map(x=>x?.id)).size!==p.sites.length||p.sites.some(x=>!id(x?.id))))throw Error('Contenido V2 inválido');
 return result;
}
export const fields={work:{label:'Demanda laboral (kW)',min:0,max:1000000},rest:{label:'Demanda fuera de horario (kW)',min:0,max:1000000},hours:{label:'Horas laborales',min:0,max:24},panels:{label:'Cantidad de paneles',min:0,max:1000000,integer:true},watts:{label:'Potencia por panel (W)',min:0,max:10000},inverter:{label:'Potencia de inversores (kW)',min:0,max:1000000},battery:{label:'Capacidad de baterías (kWh)',min:0,max:10000000},sun:{label:'Horas solares pico',min:0,max:24}};
export function updateSite(snapshot,project,site,key,value){
 const rule=fields[key];if(!rule||!Object.hasOwn(fields,key)||typeof value!=='string'||!value.trim())throw Error('Introduce un valor válido');
 const n=Number(value);if(!Number.isFinite(n)||n<rule.min||n>rule.max||(rule.integer&&!Number.isInteger(n)))throw Error('Valor fuera de rango');
 const copy=structuredClone(snapshot),target=copy.projects.find(p=>p.id===project)?.sites.find(s=>s.id===site);if(!target)throw Error('Instalación no disponible');target[key]=n;return copy;
}
export function attachmentRefs(value){
 const refs=new Set();function visit(v,depth=0){if(depth>20)throw Error('Estructura inválida');if(!v||typeof v!=='object')return;if(Object.hasOwn(v,'__evAsset')){if(Object.keys(v).length!==1||!hash(v.__evAsset))throw Error('Referencia inválida');refs.add(v.__evAsset);if(refs.size>512)throw Error('Demasiados adjuntos');return}for(const child of Object.values(v))visit(child,depth+1)}visit(value);return [...refs];
}
export async function loadAttachment(snapshot,h,request){if(!attachmentRefs(snapshot).includes(h))throw Error('Adjunto ajeno al expediente');return unpack({__evAsset:h},async key=>(await request('/api/studio/v1/engineering/assets/'+key)).data)}
export function prepareWrite(snapshot,expected,uuid=()=>crypto.randomUUID()){
 if(!rev(expected))throw Error('Revisión inválida');
 return {expected,revision:uuid(),operationId:uuid(),snapshot:structuredClone(snapshot)};
}
export function confirmedWrite(receipt,payload){if(receipt?.ok!==true||receipt.revision!==payload.revision||!rev(receipt.currentRevision))throw Error('Guardado no confirmado; conserva el intento');return {revision:receipt.revision,conflict:receipt.currentRevision!==receipt.revision}}

export function mutationPath(dossier,generation){return dossierPath(dossier,generation).replace('?generation=','/mutations?generation=')}
export function prepareMutation({action,expected,original,snapshot},uuid=()=>crypto.randomUUID()){
 if(!['create','update','delete'].includes(action)||(action==='create'?expected!=='':!rev(expected)))throw Error('Operación inválida');
 const before=original?.projects||[],after=snapshot?.projects||[];
 if(action==='create'&&original||action==='delete'&&snapshot!==null||action!=='delete'&&(!snapshot?.company||!id(snapshot.company.id)))throw Error('Expediente inválido');
 const a=new Set(before.map(p=>p.id)),b=new Set(after.map(p=>p.id));
 if(a.size!==before.length||b.size!==after.length||after.length>500||after.some(p=>!id(p.id)||p.companyId!==snapshot.company.id))throw Error('Proyectos inválidos');
 return {action,expected,revision:uuid(),operationId:uuid(),snapshot:snapshot===null?null:structuredClone(snapshot),added:[...b].filter(x=>!a.has(x)),removed:[...a].filter(x=>!b.has(x))};
}
export function newDossier(name,type,uuid=()=>crypto.randomUUID()){
 if(typeof name!=='string'||!name.trim()||name.trim().length>180||!['Residencial','Empresa privada','Empresa estatal'].includes(type))throw Error('Nombre o tipo inválido');
 return {company:{id:uuid(),name:name.trim(),commercial:'',type,category:'',tax:'',address:'',province:'',municipality:'',contact:'',role:'',phone:'',email:'',contacts:[],notes:'',archived:false},projects:[]};
}
export function newScopedProject(dossier,name,uuid=()=>crypto.randomUUID()){
 if(!id(dossier)||typeof name!=='string'||!name.trim()||name.trim().length>180)throw Error('Nombre de proyecto inválido');
 return {id:uuid(),companyId:dossier,name:name.trim(),objective:'',type:'Personalizado',status:'Borrador',parentId:'',version:'Revisión 1',sites:[{id:uuid(),name:'Instalación principal',work:0,rest:0,hours:8,panels:0,watts:600,inverter:0,battery:0,sun:5,loads:[],materials:[],images:[],files:[],budget:[],tasks:[],scenarios:[],docs:{}}],revisions:[]};
}
