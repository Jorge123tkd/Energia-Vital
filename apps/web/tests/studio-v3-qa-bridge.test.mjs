import test from 'node:test';
import assert from 'node:assert/strict';
import {v3QaRequest} from '../lib/studio-v3-qa-bridge.js';
const qa='https://qa.example.invalid',calls=[];
const env={STUDIO_V3_QA_ENABLED:'true',STUDIO_V3_QA_ORIGIN:qa,STUDIO_V3_QA_AUTH:{fetch:async r=>{calls.push(r.url);return Response.json({user:{id:'qa-admin',role:'admin'}})}},STUDIO_V3_QA_API:{fetch:async r=>{calls.push(r.url);return Response.json(r.url.endsWith('/v1/me')?{user:{id:'qa-admin',email:'qa@example.invalid',role:'admin'}}:{mode:'qa-read-only'})}}};
const req=(origin=qa,method='GET',auth=true)=>new Request(origin+'/api/studio/v1/engineering/v3/projects?limit=20',{method,headers:auth?{Authorization:'Bearer a.b.c'}:{}});
test('only explicit QA nonproduction origin, admin identity and read-only requests',async()=>{
 calls.length=0;
 assert.equal((await v3QaRequest(req('https://bnergiv.com'),{...env,STUDIO_V3_QA_ORIGIN:'https://bnergiv.com'})).status,403);
 assert.equal((await v3QaRequest(req(qa,'PUT'),env)).status,405);
 assert.equal((await v3QaRequest(req(qa,'GET',false),env)).status,401);
 assert.equal((await v3QaRequest(req(),{...env,STUDIO_V3_QA_API:null})).status,503);
 assert.equal(calls.length,0);
 assert.equal((await v3QaRequest(req(),env)).status,200);
 assert.deepEqual(calls,['https://bonaire.internal/api/auth/admin/me','https://studio.internal/v1/engineering/v3/projects?limit=20']);
});

test('QA identity does not route through production me endpoint',async()=>{const r=await v3QaRequest(new Request(qa+'/api/studio/v1/engineering/v3/me',{headers:{Authorization:'Bearer a.b.c'}}),env);assert.equal(r.status,200);assert.equal((await r.json()).user.role,'admin');assert.equal(calls.at(-1),'https://studio.internal/v1/me')});

test('QA PATCH is separately gated and limited to exact project detail route',async()=>{
 const calls=[];const e={...env,STUDIO_V3_QA_WRITE_ENABLED:'true',STUDIO_V3_QA_API:{fetch:async r=>{calls.push({url:r.url,method:r.method,body:await r.json()});return Response.json({ok:true})}}};
 const body={generation:'g-'+'a'.repeat(64),expectedRevision:'r1',operationId:'op',changes:{name:'Test'}};
 const patch=(p)=>new Request(qa+'/api/studio/v1/engineering/v3/'+p,{method:'PATCH',headers:{Authorization:'Bearer a.b.c','Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await v3QaRequest(patch('projects/p1'),env)).status,405);
 assert.equal((await v3QaRequest(patch('projects/p1/assets/'+'a'.repeat(64)),e)).status,405);
 assert.equal((await v3QaRequest(patch('companies/c1'),e)).status,405);
 assert.equal(calls.length,0);
 assert.equal((await v3QaRequest(patch('projects/p1'),e)).status,200);
 assert.deepEqual(calls,[{url:'https://studio.internal/v1/engineering/v3/projects/p1',method:'PATCH',body}]);
});

test('creation POST needs its own QA flag and exact collection route',async()=>{
 const calls=[];const e={...env,STUDIO_V3_QA_WRITE_ENABLED:'true',STUDIO_V3_QA_CREATE_ENABLED:'true',STUDIO_V3_QA_API:{fetch:async r=>{calls.push({url:r.url,method:r.method});return Response.json({ok:true})}}};
 const post=p=>new Request(qa+'/api/studio/v1/engineering/v3/'+p,{method:'POST',headers:{Authorization:'Bearer a.b.c','Content-Type':'application/json'},body:'{"fields":{}}'});
 assert.equal((await v3QaRequest(post('companies'),{...e,STUDIO_V3_QA_CREATE_ENABLED:'false'})).status,405);
 assert.equal((await v3QaRequest(post('projects/p1'),e)).status,405);
 assert.equal((await v3QaRequest(post('companies'),e)).status,200);
 assert.deepEqual(calls,[{url:'https://studio.internal/v1/engineering/v3/companies',method:'POST'}]);
});

test('company PATCH and archival require explicit QA lifecycle flag',async()=>{
 const calls=[];const e={...env,STUDIO_V3_QA_WRITE_ENABLED:'true',STUDIO_V3_QA_LIFECYCLE_ENABLED:'true',STUDIO_V3_QA_API:{fetch:async r=>{calls.push(r.url);return Response.json({ok:true})}}};
 const p=(path,changes)=>new Request(qa+'/api/studio/v1/engineering/v3/'+path,{method:'PATCH',headers:{Authorization:'Bearer a.b.c','Content-Type':'application/json'},body:JSON.stringify({changes})});
 const disabled={...e,STUDIO_V3_QA_LIFECYCLE_ENABLED:'false'};
 assert.equal((await v3QaRequest(p('companies/c1',{name:'Nuevo'}),disabled)).status,405);
 assert.equal((await v3QaRequest(p('projects/p1',{lifecycle:{archived:true,reason:'Terminado'}}),disabled)).status,405);
 assert.equal((await v3QaRequest(p('companies/c1',{name:'Nuevo'}),e)).status,200);
 assert.equal(calls.length,1);
});

test('file upload uses isolated flag and streams only exact attachment route with revision',async()=>{
 const calls=[];const g='g-'+'a'.repeat(64),hash='b'.repeat(64);
 const e={...env,STUDIO_V3_QA_WRITE_ENABLED:'true',STUDIO_V3_QA_ASSETS_ENABLED:'true',STUDIO_V3_QA_API:{fetch:async r=>{calls.push({url:r.url,method:r.method,body:await r.text(),revision:r.headers.get('X-Studio-Revision')});return Response.json({ok:true})}}};
 const put=()=>new Request(qa+'/api/studio/v1/engineering/v3/projects/p1/assets/'+hash,{method:'PUT',headers:{Authorization:'Bearer a.b.c','Content-Type':'text/plain;charset=UTF-8','X-Studio-Generation':g,'X-Studio-Revision':'r1'},body:'data:application/pdf;base64,abc='});
 assert.equal((await v3QaRequest(put(),{...e,STUDIO_V3_QA_ASSETS_ENABLED:'false'})).status,405);
 assert.equal((await v3QaRequest(put(),e)).status,200);
 assert.deepEqual(calls,[{url:'https://studio.internal/v1/engineering/v3/projects/p1/assets/'+hash,method:'PUT',body:'data:application/pdf;base64,abc=',revision:'r1'}]);
});
