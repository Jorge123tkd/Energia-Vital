import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessRelease,verifyCandidateTree,verifyWorkerTree} from '../studio-release-gate.mjs';
const web='a'.repeat(40),worker='b'.repeat(40),windows='c'.repeat(40);
const make=(scope='web')=>{
 const candidate={web,worker,...(scope==='combined'?{windows}:{})};
 return {schema:1,scope,status:'APROBADO',candidate,requirements:['scoped-editor','scale','visual','recovery','rollback','operator'].map(id=>({id,scope,approved:true,evidence:'fixture evidence',candidate:{...candidate}}))};
};
test('web requires its own evidence for exact web and Worker, not Windows',()=>{
 const r=make();assert.equal(assessRelease(r).ready,true);
 assert.equal(assessRelease({...r,status:'BLOQUEADO'}).ready,false);
 for(const k of ['web','worker'])assert.equal(assessRelease({...r,candidate:{...r.candidate,[k]:'d'.repeat(40)}}).ready,false);
 for(const change of [{approved:false},{evidence:''},{scope:'combined'},{candidate:{web}}]){
  const requirements=r.requirements.map((v,i)=>i===0?{...v,...change}:v);
  assert.equal(assessRelease({...r,requirements}).ready,false);
 }
 assert.throws(()=>assessRelease({...r,scope:'other'}));
 assert.throws(()=>assessRelease({...r,requirements:r.requirements.slice(1)}));
 const old=make('combined');delete old.scope;assert.equal(assessRelease(old).ready,true);
 delete old.candidate.windows;assert.equal(assessRelease(old).ready,false);
});
test('web and Worker working trees remain protected',()=>{
 const webGit=args=>args[0]==='diff'?'docs/STUDIO_RELEASE_GATE.json\n':'';
 assert.equal(verifyCandidateTree(web,webGit),true);
 assert.throws(()=>verifyCandidateTree(web,args=>args[0]==='diff'?'apps/web/src/changed.ts':''));
 assert.throws(()=>verifyCandidateTree(web,args=>args[0]==='status'?' M file':''));
 const workerGit=args=>args[0]==='rev-parse'?worker+'\n':'';
 assert.equal(verifyWorkerTree(worker,workerGit),true);
 assert.throws(()=>verifyWorkerTree(web,workerGit));
 assert.throws(()=>verifyWorkerTree(worker,args=>args[0]==='status'?' M file':worker));
});

test('production V2 selection is separate from QA and the publisher retains exact release checks',()=>{
 const entry=readFileSync(new URL('../../apps/web/src/components/StudioEntrance.svelte',import.meta.url),'utf8');
 const publisher=readFileSync(new URL('../pages-publicacion-controlada.ps1',import.meta.url),'utf8');
 const lines=entry.split('\n').filter(l=>/const scopedWorkspace(Qa|Production)=/.test(l)).join('\n');
 const select=new Function('env',lines.replaceAll('import.meta.env','env')+'\nreturn {qa:scopedWorkspaceQa,production:scopedWorkspaceProduction}');
 for(const qa of ['true','false'])for(const qaV2 of ['true','false'])for(const ui of ['true','false'])for(const prod of ['true','false']){
  const result=select({VITE_QA_MODE:qa,VITE_STUDIO_V2_QA_ENABLED:qaV2,VITE_STUDIO_UI_ENABLED:ui,VITE_STUDIO_V2_PRODUCTION_ENABLED:prod});
  assert.equal(result.qa,qa==='true'&&qaV2==='true');
  assert.equal(result.production,qa==='false'&&qaV2==='false'&&ui==='true'&&prod==='true');
  assert.ok(!(result.qa&&result.production));
 }
 assert.deepEqual(select({}),{qa:false,production:false});
 assert.match(entry,/ready&&isAdministrator&&\(scopedWorkspaceQa\|\|scopedWorkspaceProduction\)/);
 assert.match(publisher,/\$env:VITE_QA_MODE='false'/);
 assert.match(publisher,/\$env:VITE_STUDIO_V2_QA_ENABLED='false'/);
 assert.match(publisher,/\$env:VITE_STUDIO_V2_PRODUCTION_ENABLED=if\(\$HabilitarStudio\)\{'true'\}else\{'false'\}/);
 const gate='scripts/studio-release-gate.mjs --require-approved';
 const flag=publisher.indexOf('$env:VITE_STUDIO_V2_PRODUCTION_ENABLED=if');
 const deploy=publisher.indexOf('pages deploy dist');
 assert.ok(publisher.indexOf(gate)<flag&&publisher.lastIndexOf(gate)>flag&&publisher.lastIndexOf(gate)<deploy);
 assert.match(publisher,/Remove-Item Env:VITE_STUDIO_V2_PRODUCTION_ENABLED/);
});

test('ProView production is opt-in, exact-gated, schema checked and verified after upload',()=>{
 const p=readFileSync(new URL('../pages-publicacion-controlada.ps1',import.meta.url),'utf8');
 assert.match(p,/\[switch\]\$HabilitarProView/);
 assert.match(p,/if\(\$HabilitarProView -and \(!\$HabilitarStudio -or \$RestaurarStudioActual\)\)/);
 assert.match(p,/\$branch=if\(\$HabilitarProView\)\{'feat\/ev-proview'\}/);
 assert.match(p,/PUBLICAR_PAGES_STUDIO_PROVIEW/);
 assert.match(p,/\$env:VITE_PROVIEW_PRODUCTION_ENABLED=if\(\$HabilitarProView\)\{'true'\}else\{'false'\}/);
 assert.equal((p.match(/pages deploy dist/g)||[]).length,1,'Only one actual Pages deploy instruction');
 const deploy=p.indexOf('pages deploy dist');
 for(const before of ['scripts/studio-release-gate.mjs --require-approved','apps/web/tests/proview-release-output.mjs','tables_ready -ne 13','triggers_ready -ne 4','previousDeploymentId=']){
  assert.ok(p.lastIndexOf(before)>=0&&p.lastIndexOf(before)<deploy,before);
 }
 for(const after of ['published-proview-index.html','published-proview-headers.txt','connect-src','frame-ancestors']){
  assert.ok(p.indexOf(after)>deploy,after);
 }
 assert.match(p,/Remove-Item Env:VITE_PROVIEW_PRODUCTION_ENABLED/);
});
