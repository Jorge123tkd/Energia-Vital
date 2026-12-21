import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkStorage} from './vidcut-private.mjs';
test('review is read-only, opt-in creates one fixed private bucket and never modifies a public one',async()=>{
 let exists=false,creates=0,publicAccess=false,domains=[];
 const fetcher=async(url,req)=>{
  const result=value=>Response.json({success:true,result:value});
  if(req.method==='POST'){
   assert.ok(url.endsWith('/r2/buckets'));
   assert.deepEqual(JSON.parse(req.body),{name:'evpro-vidcut-private'});
   creates++;exists=true;return result({})
  }
  assert.equal(req.method,'GET');
  if(!exists)return new Response(null,{status:404});
  if(url.endsWith('/managed'))return result({enabled:publicAccess});
  if(url.endsWith('/custom'))return result({domains});
  return result({name:'evpro-vidcut-private'})
 };
 const check=write=>checkStorage('test','test',write,fetcher);
 assert.equal(await check(false),false);assert.equal(creates,0);
 assert.equal(await check(true),true);assert.equal(await check(true),true);
 publicAccess=true;await assert.rejects(check(true),/privado/);
 publicAccess=false;domains=['test'];await assert.rejects(check(true),/privado/);
 assert.equal(creates,1)
})
