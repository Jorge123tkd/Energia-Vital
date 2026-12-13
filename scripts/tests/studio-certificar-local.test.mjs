import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {certifyLocal,checkTrees,runtimeVersion,canonicalDirectory,sameDirectory} from '../certificar-studio-web-local.mjs';

test('local certification checks exact Git trees and never approves production',()=>{
 const temp=canonicalDirectory(mkdtempSync(join(tmpdir(),'studio-certify-test-')));
 const root=join(temp,'web'),worker=join(temp,'worker');
 const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  for(const repo of [root,worker]){
   mkdirSync(repo);git(repo,'init','-q');git(repo,'config','user.name','QA');git(repo,'config','user.email','qa@example.invalid');
   writeFileSync(join(repo,'code.txt'),'fixture');git(repo,'add','.');git(repo,'commit','-qm','fixture');
  }
  assert.equal(sameDirectory(root,worker),false);
  assert.equal(sameDirectory(root,join(root,'.')),true);
  const sub=join(root,'subdirectory');mkdirSync(sub);
  assert.equal(sameDirectory(root,sub),false);
  const record={scope:'web',candidate:{web:git(root,'rev-parse','HEAD'),worker:git(worker,'rev-parse','HEAD')}};
  assert.throws(()=>checkTrees(sub,worker,record),/Ruta de repositorio incorrecta/);
  mkdirSync(join(root,'docs'));
  writeFileSync(join(root,'docs','STUDIO_RELEASE_GATE.json'),'evidence only');
  git(root,'add','.');git(root,'commit','-qm','evidence');
  assert.notEqual(checkTrees(root,worker,record).webHead,record.candidate.web);
  const runCase=(label,mode='ok',candidate=record,proview=false)=>{
   const outDir=join(temp,label);mkdirSync(outDir);let calls=0;
   const run=(_node,args,options)=>{
    calls++;
    if(args[0]==='cloudflare/scripts/diagnosticar-candidato-v2.cjs'){
     if(mode!=='missing')writeFileSync(args[1],mode==='wrong-runtime'?'Miniflare 0.0.0\nPASS LOCAL · fixture':mode==='failed-log'?'Miniflare '+runtimeVersion+'\nFAIL runtime\nPASS LOCAL · fixture':'Miniflare '+runtimeVersion+'\nPASS LOCAL · fixture');
     if(mode==='changed-tree')writeFileSync(join(worker,'code.txt'),'modified');
    }
    if(args[0]===join(root,'apps/web/tests/proview-worker-local.mjs')){assert.equal(options.cwd,worker);assert.equal(args[1],worker)}
    return {status:mode==='web-failure'&&args[0]==='--test'||mode==='proview-failure'&&args[0]===join(root,'apps/web/tests/proview-worker-local.mjs')||mode==='migration-failure'&&args[0]==='cloudflare/tests/engineering-v2-migration-runtime.cjs'?1:0,stdout:'fixture',stderr:''};
   };
   const result=certifyLocal({root,worker,record:candidate,outDir,run,proview,notify:()=>{}});
   assert.equal(result.productionApproved,false);
   assert.equal(result.remoteCertified,false);
   assert.deepEqual(JSON.parse(readFileSync(join(outDir,'resumen-certificacion.json'),'utf8')),result);
   return {result,calls};
  };
  const ok=runCase('good');assert.equal(ok.result.ready,true);assert.equal(ok.calls,4);
  assert.match(ok.result.steps.at(-1).diagnosticSha256,/^[a-f0-9]{64}$/);
  for(const mode of ['missing','wrong-runtime','failed-log','web-failure']){
   const bad=runCase(mode,mode);assert.equal(bad.result.ready,false);assert.equal(bad.calls,4);
  }
  const withProview=runCase('proview','ok',record,true);assert.equal(withProview.calls,11);assert.equal(withProview.result.ready,true);
  assert.deepEqual(withProview.result.steps.slice(-7).map(s=>s.name),['proview-regresiones','proview-worker-individual','proview-worker-empresarial','proview-migracion-reversion','proview-gestion-historial','proview-recursos-globales','proview-conciliacion-local']);
  const badProview=runCase('proview-bad','proview-failure',record,true);assert.equal(badProview.result.ready,false);assert.equal(badProview.calls,11);
  const failedMigration=runCase('migration-bad','migration-failure',record,true);assert.equal(failedMigration.result.ready,false);assert.equal(failedMigration.calls,11);
  const wrong=runCase('wrong','ok',{...record,candidate:{...record.candidate,worker:'a'.repeat(40)}});assert.equal(wrong.result.ready,false);assert.equal(wrong.calls,0);
  writeFileSync(join(root,'code.txt'),'dirty');
  const dirty=runCase('dirty');assert.equal(dirty.result.ready,false);assert.equal(dirty.calls,0);
  git(root,'restore','code.txt');
  const changed=runCase('changed','changed-tree');assert.equal(changed.result.ready,false);assert.equal(changed.calls,4);
  git(worker,'restore','code.txt');
  assert.throws(()=>certifyLocal({root,worker,record,outDir:root,notify:()=>{}}),/fuera/);
  assert.throws(()=>checkTrees(root,worker,{...record,scope:'combined'}),/solo web/);
 }finally{rmSync(temp,{recursive:true,force:true})}
});
