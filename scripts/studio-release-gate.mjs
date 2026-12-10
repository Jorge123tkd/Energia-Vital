// No Cloudflare access. A passing CI is not production approval.
import {readFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
const required=['scoped-editor','scale','visual','recovery','rollback','operator'];
const commit=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
export function assessRelease(record){
 if(record?.schema!==1||!Array.isArray(record.requirements))throw Error('Registro de certificación inválido.');
 const ids=record.requirements.map(r=>r.id);
 if(ids.length!==required.length||new Set(ids).size!==required.length||required.some(id=>!ids.includes(id)))throw Error('Registro de certificación incompleto.');
 const c=record.candidate;
 const scope=record.scope??'combined';
 if(!['web','combined'].includes(scope))throw Error('Alcance de certificación inválido.');
 const components=scope==='web'?['web','worker']:['web','worker','windows'];
 const bound=components.every(k=>commit(c?.[k]));
 const blockers=record.requirements.filter(r=>!bound||r.approved!==true||typeof r.evidence!=='string'||!r.evidence.trim()||components.some(k=>r.candidate?.[k]!==c[k])||(scope==='web'&&r.scope!=='web')).map(r=>r.id);
 return {ready:record.status==='APROBADO'&&blockers.length===0,blockers};
}
// A later evidence-only commit may record approvals, but no changed code may inherit them.
export function verifyCandidateTree(candidate,git){
 if(!commit(candidate))throw Error('Commit web certificado inválido.');
 git(['cat-file','-e',candidate+'^{commit}']);
 if(git(['status','--porcelain']).trim())throw Error('Árbol de trabajo modificado; no publicar.');
 const changed=git(['diff','--name-only',candidate,'HEAD','--']).trim().split(/\r?\n/).filter(Boolean);
 if(changed.some(p=>p!=='docs/STUDIO_RELEASE_GATE.json'&&p!=='docs/CONTINUIDAD-STUDIO-V2-2026-12-08.md'))throw Error('El código actual no coincide con el candidato certificado.');
 return true;
}
// A web release still depends on the exact Studio server, never on an EXE.
export function verifyWorkerTree(candidate,git){
 if(!commit(candidate))throw Error('Commit Worker certificado inválido.');
 if(git(['status','--porcelain']).trim())throw Error('Repositorio Worker modificado; no publicar.');
 if(git(['rev-parse','HEAD']).trim()!==candidate)throw Error('Worker local no coincide con el candidato web certificado.');
 return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const record=JSON.parse(readFileSync(new URL('../docs/STUDIO_RELEASE_GATE.json',import.meta.url),'utf8'));
  const result=assessRelease(record);
  if(result.ready&&process.argv.includes('--require-approved')){
   const root=fileURLToPath(new URL('..',import.meta.url));
   const gitAt=(cwd,args)=>execFileSync('git',args,{cwd,encoding:'utf8'});
   verifyCandidateTree(record.candidate.web,args=>gitAt(root,args));
   if(record.scope==='web'){
    const workerRoot=resolve(process.env.STUDIO_WORKER_REPO||resolve(root,'../EV-Pro-Estudio'));
    verifyWorkerTree(record.candidate.worker,args=>gitAt(workerRoot,args));
   }
  }
  console.log(result.ready?'STUDIO: certificación registrada. Aún se requiere aprobación local.':'STUDIO: NO APROBADO. Pendientes: '+result.blockers.join(', '));
  if(!result.ready){const record=JSON.parse(readFileSync(new URL('../docs/STUDIO_RELEASE_GATE.json',import.meta.url),'utf8'));for(const r of record.requirements)if(result.blockers.includes(r.id)&&typeof r.blocker==='string')console.log('- '+r.id+': '+r.blocker);}
  if(process.argv.includes('--require-approved')&&!result.ready)process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1}
}
