// No Cloudflare access. A passing CI is not production approval.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const required=['scoped-editor','scale','visual','recovery','rollback','operator'];
export function assessRelease(record){
 if(record?.schema!==1||!Array.isArray(record.requirements))throw Error('Registro de certificación inválido.');
 const ids=record.requirements.map(r=>r.id);
 if(ids.length!==required.length||new Set(ids).size!==required.length||required.some(id=>!ids.includes(id)))throw Error('Registro de certificación incompleto.');
 const blockers=record.requirements.filter(r=>r.approved!==true||typeof r.evidence!=='string'||!r.evidence.trim()).map(r=>r.id);
 return {ready:record.status==='APROBADO'&&blockers.length===0,blockers};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const result=assessRelease(JSON.parse(readFileSync(new URL('../docs/STUDIO_RELEASE_GATE.json',import.meta.url),'utf8')));
  console.log(result.ready?'STUDIO: certificación registrada. Aún se requiere aprobación local.':'STUDIO: NO APROBADO. Pendientes: '+result.blockers.join(', '));
  if(!result.ready){const record=JSON.parse(readFileSync(new URL('../docs/STUDIO_RELEASE_GATE.json',import.meta.url),'utf8'));for(const r of record.requirements)if(result.blockers.includes(r.id)&&typeof r.blocker==='string')console.log('- '+r.id+': '+r.blocker);}
  if(process.argv.includes('--require-approved')&&!result.ready)process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1}
}
