import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {onRequest} from '../functions/api/vidcut/[[path]].js';
import {environment} from './shop-vidcut-storage.mjs';
const origin='https://bnergiv.com',id=randomUUID(),bytes=Buffer.from('Bonaire'),hash=createHash('sha256').update(bytes).digest('hex');
function client(env,owner='uno'){
 return async(path='projects',method='GET',data,version='new',extra={})=>{
  const headers={Origin:origin,Authorization:'Bearer a.'+owner+'.c','X-VidCut-Owner':owner,'X-VidCut-Id':id,'X-VidCut-Version':version,...extra};
  let body;
  if(data){
   body=Buffer.isBuffer(data)?data:JSON.stringify(data);
   headers['Content-Type']=Buffer.isBuffer(data)?'application/octet-stream':'application/json';
   headers['Content-Length']=String(Buffer.byteLength(body))
  }
  return onRequest({env,request:new Request(origin+'/api/vidcut/'+path,{method,headers,body})})
 }
}
const plan={name:'Mi álbum',parts:[[hash,bytes.length]]};
const doc={type:'EV-VidCut-1',state:{name:plan.name,library:['foto']},refs:[{name:'foto.jpg',kind:'image',id:'foto',size:bytes.length,blocks:[hash]}]};
test('Private account isolation and strict paths fail closed',async()=>{
 const env=environment(),hit=client(env);
 assert.equal((await client(env,'mod')()).status,403);
 assert.equal((await hit('projects','GET',null,'new',{Authorization:''})).status,401);
 assert.equal((await client(env,'expired')()).status,401);
 assert.equal((await client(env,'client')()).status,403);
 assert.equal((await hit('0/prepare','POST',plan,'new',{Origin:'https://other.test'})).status,403);
 assert.equal((await hit('0/prepare','POST',plan,'new',{'X-VidCut-Owner':'dos'})).status,403);
 assert.equal((await hit('0/%2Fabc')).status,404);
 assert.equal((await hit('0/prepare','POST',{...plan,parts:[['../../bad',7]]})).status,400);
 const large=Array.from({length:129},(_,j)=>[j.toString(16).padStart(64,'0'),8*1024*1024]);
 assert.equal((await hit('0/prepare','POST',{...plan,parts:large})).status,413);
 assert.equal(env.VIDCUT_PRIVATE.data.size,0);
 delete env.VIDCUT_PRIVATE;assert.equal((await hit()).status,503)
});
test('Resumable originals, checksums, no incomplete publication, CAS even on concurrency, scoped deletion',async()=>{
 const env=environment(),hit=client(env),other=client(env,'dos');
 assert.deepEqual((await (await hit('0/prepare','POST',plan)).json()).missing,[hash]);
 assert.equal((await hit('0','POST',doc)).status,422);
 assert.equal((await hit('0/'+hash,'PUT',Buffer.from('xxxxxxx'))).status,503);
 assert.equal((await hit('0/'+hash,'PUT',bytes)).status,200);
 assert.deepEqual((await (await hit('0/prepare','POST',plan)).json()).missing,[]);
 const {version}=await (await hit('0','POST',doc)).json();assert.ok(version);
 assert.equal((await hit('0','POST',doc)).status,409);
 assert.equal((await other('0/'+hash,'GET',null,version)).status,404);
 assert.equal((await (await other()).json()).projects.length,0);
 assert.equal((await (await hit()).json()).projects[0].name,plan.name);
 const chunk=await hit('0/'+hash,'GET',null,version);
 assert.match(chunk.headers.get('Cache-Control'),/no-store/);
 assert.equal(await chunk.text(),'Bonaire');
 const results=await Promise.all([hit('0','POST',doc,version),hit('0','POST',doc,version)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 const newer=(await results.find(x=>x.ok).json()).version;
 assert.deepEqual((await (await hit('0','GET',null,newer)).json()).doc,doc);
 assert.equal((await hit('0','DELETE',null,version)).status,409);
 assert.equal((await hit('0','DELETE',null,newer)).status,200);
 assert.equal((await (await hit()).json()).projects.length,0);
 assert.equal((await hit('0/prepare','POST',plan)).status,200);
 assert.equal([...env.VIDCUT_PRIVATE.data.keys()].some(k=>k.endsWith(hash)),false)
})
