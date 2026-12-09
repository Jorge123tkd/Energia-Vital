// Offline reconciliation only. Input must be minimal, complete metadata from an isolated/frozen QA capture.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const revision=v=>typeof v==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(v);
const bad=msg=>{throw Error(msg)};
export function reconcileLinks(links,index){
 if(links?.format!=='bonaire-links-v1'||index?.format!=='studio-index-v2'||!id(links.capture)||links.capture!==index.capture||index.scope!=='@company'||!id(index.generation)||links.complete!==true||index.complete!==true||!Array.isArray(links.items)||!Array.isArray(index.items)||!Array.isArray(index.registrations))bad('Capturas completas, coordinadas y de metadatos requeridas.');
 const projects=new Map(),requests=new Set(),seen=new Set(),registrations=new Set(),issues=[];
 for(const project of index.registrations){if(!id(project)||registrations.has(project))bad('Registro Studio inválido o duplicado.');registrations.add(project);}
 for(const p of index.items){
  if(!id(p?.project_id)||!id(p.dossier_id)||!revision(p.revision)||p.generation!==index.generation||typeof p.archived!=='boolean'||typeof p.deleted!=='boolean'||projects.has(p.project_id))bad('Índice inválido o duplicado.');
  projects.set(p.project_id,p);
 }
 let active=0,historical=0,matched=0;
 for(const l of links.items){
  if(!id(l?.project_id)||!id(l.request_id)||typeof l.status!=='string'||!l.status||seen.has(l.project_id)||requests.has(l.request_id))bad('Vinculación inválida o duplicada.');
  seen.add(l.project_id);requests.add(l.request_id);
  const closed=['cancelled','completed'].includes(l.status);if(closed)historical++;else active++;
  const p=projects.get(l.project_id),reason=!p?'missing-project':p.deleted?'retired-dossier':p.archived?'archived-dossier':!registrations.has(l.project_id)?'missing-registration':null;
  if(reason)issues.push({project_id:l.project_id,request_id:l.request_id,reason,blocking:!closed});else matched++;
 }
 const unlinkedRegistrations=[...registrations].filter(project_id=>!seen.has(project_id)).sort();
 const blocking=issues.filter(v=>v.blocking).length;
 return {capture:links.capture,generation:index.generation,links:links.items.length,projects:index.items.length,active,historical,matched,blocking,issues,registrations:registrations.size,unlinkedRegistrations,readyForReview:blocking===0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(process.argv.length!==4)bad('Uso: node studio-reconcile-links.mjs enlaces.json indice.json');const result=reconcileLinks(JSON.parse(readFileSync(process.argv[2],'utf8')),JSON.parse(readFileSync(process.argv[3],'utf8')));console.log(JSON.stringify(result,null,2));if(!result.readyForReview)process.exitCode=2}catch(e){console.error(e.message);process.exitCode=1}
}
