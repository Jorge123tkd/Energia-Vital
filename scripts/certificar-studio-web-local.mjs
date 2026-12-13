// Local evidence only. Does not invoke Wrangler, deploy, migrate, or build Windows.
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifyCandidateTree,verifyWorkerTree} from './studio-release-gate.mjs';

export const runtimeVersion='4.20260730.0';
export const webTests=[
 'scripts/tests/studio-release-web.test.mjs','scripts/tests/studio-reconcile-links.test.mjs','scripts/tests/studio-certificar-local.test.mjs',
 'apps/web/tests/studio-discipline.test.mjs','apps/web/tests/studio-technical-share.test.mjs',
 'apps/web/tests/studio-bridge.test.mjs','apps/web/tests/studio-action-audit.test.mjs',
 'apps/web/tests/studio-project-deletion.test.mjs'
];
const sha256=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
export const canonicalDirectory=path=>realpathSync.native(path);
export function sameDirectory(a,b){
 const x=canonicalDirectory(a),y=canonicalDirectory(b);
 if(x===y)return true;
 if(process.platform!=='win32')return false;
 // Git and Node may use distinct long/8.3 spellings on Windows. Require the
 // actual directory identity, never a name-only or ancestor match.
 const s=statSync(x,{bigint:true}),t=statSync(y,{bigint:true});
 return s.isDirectory()&&t.isDirectory()&&s.ino!==0n&&s.dev===t.dev&&s.ino===t.ino;
}
const inside=(parent,child)=>{const r=relative(parent,child);return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+(process.platform==='win32'?'\\':'/')))};
export function checkTrees(root,worker,record){
 if(record?.scope!=='web')throw Error('El registro debe certificar solo web y Worker.');
 const gitAt=(cwd,args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
 // Enforce the actual checkout roots, not a subfolder of another repository.
 for(const dir of [root,worker]){
  if(!sameDirectory(gitAt(dir,['rev-parse','--show-toplevel']).trim(),dir))throw Error('Ruta de repositorio incorrecta: '+dir);
 }
 verifyCandidateTree(record.candidate?.web,args=>gitAt(root,args));
 verifyWorkerTree(record.candidate?.worker,args=>gitAt(worker,args));
 return {webHead:gitAt(root,['rev-parse','HEAD']).trim(),workerHead:gitAt(worker,['rev-parse','HEAD']).trim()};
}
function npmCli(){
 const bin=dirname(process.execPath);
 const options=[process.env.npm_execpath,join(bin,'node_modules','npm','bin','npm-cli.js'),join(bin,'..','lib','node_modules','npm','bin','npm-cli.js'),'/usr/share/nodejs/npm/bin/npm-cli.js'];
 const found=options.find(p=>p&&existsSync(p)&&p.endsWith('.js'));
 if(!found)throw Error('No se encontro npm-cli.js. Instala Miniflare '+runtimeVersion+' en un entorno temporal y define NODE_PATH.');
 return found;
}
export function certifyLocal({root,worker,record,outDir,installRuntime=false,proview=false,run=spawnSync,notify=console.log}){
 root=canonicalDirectory(root);worker=canonicalDirectory(worker);outDir=canonicalDirectory(outDir);
 if(inside(root,outDir)||inside(worker,outDir))throw Error('Los registros deben estar fuera de ambos repositorios.');
 const summary={schema:1,started:new Date().toISOString(),candidate:record.candidate,node:process.version,platform:process.platform,steps:[],ready:false,remoteCertified:false,productionApproved:false,scope:'local-only'};
 const report=join(outDir,'resumen-certificacion.json');
 const finish=()=>{summary.finished=new Date().toISOString();writeFileSync(report,JSON.stringify(summary,null,2)+'\n',{encoding:'utf8',mode:0o600});notify('Registro: '+report);return summary};
 const step=(name,cwd,args,env=process.env,deferNotice=false)=>{
  const log=join(outDir,name+'.log');
  const result=run(process.execPath,args,{cwd,env,encoding:'utf8',timeout:15*60*1000,maxBuffer:32*1024*1024,windowsHide:true});
  writeFileSync(log,[result.stdout||'',result.stderr||'',result.error?.message||''].join('\n'),{encoding:'utf8',mode:0o600});
  const item={name,pass:result.status===0&&!result.error,exitCode:result.status??null,signal:result.signal??null,log: name+'.log',sha256:sha256(log)};
  summary.steps.push(item);if(!deferNotice){notify((item.pass?'PASS ':'FAIL ')+name);if(!item.pass)notify('  '+log+'\n'+readFileSync(log,'utf8').trim().slice(-5000))}return item;
 };
 try{
  summary.before=checkTrees(root,worker,record);
  const env={...process.env};
  if(installRuntime){
   const prefix=join(outDir,'runtime');
   const result=step('instalar-miniflare-temporal',outDir,[npmCli(),'install','--prefix',prefix,'--no-save','--package-lock=false','--no-audit','--no-fund','miniflare@'+runtimeVersion],env);
   if(result.pass){env.STUDIO_MINIFLARE_ROOT=prefix;env.NODE_PATH=[join(prefix,'node_modules'),env.NODE_PATH].filter(Boolean).join(process.platform==='win32'?';':':')}
  }
  // Run each independent section even when another section fails, to preserve diagnostics.
  step('web-regresiones',root,['--test',...webTests]);
  step('api-prueba-comercial',root,['apps/api/tests/studio-commercial-proof.cjs']);
  step('api-revision-cotizacion',root,['apps/api/tests/studio-quote-revision-guard.cjs']);
  const workerLog=join(outDir,'worker-diagnostico.log');
  const workerStep=step('worker-ejecucion',worker,['cloudflare/scripts/diagnosticar-candidato-v2.cjs',workerLog],env,true);
  if(existsSync(workerLog)){
   workerStep.diagnostic='worker-diagnostico.log';workerStep.diagnosticSha256=sha256(workerLog);
   // A zero exit alone is insufficient: the diagnostic must affirm its exact runtime.
   const lines=readFileSync(workerLog,'utf8').split(/\r?\n/);
   workerStep.pass=workerStep.pass&&lines.includes('Miniflare '+runtimeVersion)&&lines.some(l=>l.startsWith('PASS LOCAL ·'))&&!lines.some(l=>l.startsWith('FAIL '));
  }else workerStep.pass=false;
  notify((workerStep.pass?'PASS ':'FAIL ')+'worker-ejecucion');
  if(proview){
   step('proview-regresiones',root,['--test','apps/web/tests/proview-geometry.test.mjs','apps/web/tests/proview-history.test.mjs','apps/web/tests/proview-terrain.test.mjs','apps/web/tests/proview-editing.test.mjs','apps/web/tests/proview-library.test.mjs','apps/web/tests/proview-scale.test.mjs','apps/web/tests/proview-api-routing.test.mjs'],env);
   step('proview-worker-individual',worker,[join(root,'apps/web/tests/proview-worker-local.mjs'),worker],env);
   step('proview-worker-empresarial',worker,[join(root,'apps/web/tests/proview-worker-local.mjs'),worker,'--shared'],env);
   // Permanent tests from the pinned private Worker, synthetic fixtures only.
   step('proview-migracion-reversion',worker,['cloudflare/tests/engineering-v2-migration-runtime.cjs'],env);
   step('proview-gestion-historial',worker,['cloudflare/tests/engineering-v2-management-runtime.cjs'],env);
   step('proview-recursos-globales',worker,['cloudflare/tests/engineering-v2-globals-runtime.cjs'],env);
   step('proview-conciliacion-local',worker,['--test','cloudflare/tests/engineering_v2_reconcile.test.mjs'],env);
  }
  summary.after=checkTrees(root,worker,record);
  summary.ready=summary.steps.length>=4&&summary.steps.every(s=>s.pass)&&summary.before.webHead===summary.after.webHead&&summary.before.workerHead===summary.after.workerHead;
 }catch(e){summary.error=e.message;summary.ready=false;notify('FAIL '+summary.error)}
 notify(summary.ready?'PASS LOCAL · pendiente evidencia de recuperacion y aprobacion de publicacion':'NO-GO · diagnostico local incompleto o fallido');
 return finish();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const root=fileURLToPath(new URL('..',import.meta.url));
  const args=process.argv.slice(2);
  if(args.some(a=>a!=='--install-runtime'&&a!=='--proview'&&!a.startsWith('--worker='))||args.filter(a=>a.startsWith('--worker=')).length>1)throw Error('Uso: node scripts/certificar-studio-web-local.mjs [--worker=RUTA] [--install-runtime] [--proview]');
  const worker=resolve(args.find(a=>a.startsWith('--worker='))?.slice(9)||process.env.STUDIO_WORKER_REPO||join(root,'..','EV-Pro-Estudio'));
  const record=JSON.parse(readFileSync(join(root,'docs','STUDIO_RELEASE_GATE.json'),'utf8'));
  const outDir=mkdtempSync(join(tmpdir(),'bonaire-certificacion-web-'));
  const result=certifyLocal({root,worker,record,outDir,installRuntime:args.includes('--install-runtime'),proview:args.includes('--proview')});
  if(!result.ready)process.exitCode=1;
 }catch(e){console.error('NO-GO · '+e.message);process.exitCode=1}
}
