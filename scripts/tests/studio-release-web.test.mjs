import test from 'node:test';
import assert from 'node:assert/strict';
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
