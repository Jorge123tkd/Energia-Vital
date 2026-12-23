import './shop-sitemap.test.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/[[path]].js';
import {browserApiBase,fetchJson,fetchRead,sameOriginPublicMedia,mapPublicMedia} from '../src/lib/network.ts';
const origin='https://bnergiv.com',worker='https://energia-vital-api.astrustrus.workers.dev';
const req=(path,init={})=>new Request(origin+path,init);
const gateway=(request,fetch)=>onRequest({request,env:fetch?{ADMIN_SESSION_API:{fetch}}:{}});
test('Production same-origin, preview/QA remains separate and only old public media links are mapped',()=>{
 assert.equal(browserApiBase(worker,origin,false),'');
 assert.equal(browserApiBase(worker,'https://www.bnergiv.com',false),'');
 assert.equal(browserApiBase(worker,'https://energia-vital-web.pages.dev',false),'');
 assert.equal(browserApiBase(worker,origin,true),worker);
 assert.equal(browserApiBase(worker,'http://localhost:5173',false),worker);
 assert.equal(sameOriginPublicMedia(worker+'/api/public/gallery/image/gallery%2Fphoto.jpg',origin),origin+'/api/public/gallery/image/gallery%2Fphoto.jpg');
 assert.equal(sameOriginPublicMedia(worker+'/api/private/image/secret',origin),worker+'/api/private/image/secret');
 assert.equal(sameOriginPublicMedia(worker+'.example.org/api/public/products/image/x',origin),worker+'.example.org/api/public/products/image/x');
 assert.equal(mapPublicMedia({url:worker+'/api/public/products/image/a'},origin).url,origin+'/api/public/products/image/a');
});
test('Gateway relays the exact path/query/body, bearer and platform IP, never cookies or setup headers',async()=>{
 const response=await gateway(req('/api/admin/products?scope=a',{method:'POST',headers:{Origin:origin,Authorization:'Bearer TEST',Cookie:'secret=not-forwarded','X-Setup-Key':'not-forwarded','CF-Connecting-IP':'192.0.2.2','Content-Type':'application/json'},body:'{"name":"demo"}'}),async upstream=>{
  assert.equal(upstream.url,origin+'/api/admin/products?scope=a');
  assert.equal(upstream.headers.get('Authorization'),'Bearer TEST');assert.equal(upstream.headers.get('CF-Connecting-IP'),'192.0.2.2');
  assert.equal(upstream.headers.get('Cookie'),null);assert.equal(upstream.headers.get('X-Setup-Key'),null);
  assert.equal(await upstream.text(),'{"name":"demo"}');
  return Response.json({ok:true},{headers:{'Set-Cookie':'bad=1','Cache-Control':'public, max-age=3600'}});
 });
 assert.equal(response.status,200);assert.equal(response.headers.get('Set-Cookie'),null);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(await response.json(),{ok:true});
});
test('Existing root routes and encoded public gallery media keep working; no setup/webhook/Studio bypasses',async()=>{
 for(const p of ['/api/notifications','/api/rewards','/api/brigades','/api/brigade-work','/api/public/gallery/image/gallery%2Fdemo.jpg']){
  const r=await gateway(req(p),async r=>{assert.equal(new URL(r.url).pathname,p);return Response.json({ok:true})});assert.equal(r.status,200,p);
 }
 for(const p of ['/api/auth/setup','/api/auth/login','/api/studio/v1/me','/api/admin-session/login','/api/telegram/webhook','/api/telegram/%77ebhook','/api/whatsapp/webhook/','/api/private%2Fsecret','/api/unknown/x']){
  const r=await gateway(req(p),async()=>{throw new Error('not allowed to call binding')});assert.ok([400,404].includes(r.status),p+' => '+r.status);
 }
 const x=await gateway(req('/api/private/orders',{method:'POST',headers:{Origin:'https://example.invalid'}}),async()=>Response.json({}));assert.equal(x.status,403);
 assert.equal((await gateway(req('/api/public/products',{method:'POST'}),async()=>Response.json({}))).status,405);
});
test('Missing binding, redirects and HTML challenge fail closed; 401 JSON remains authoritative',async()=>{
 assert.equal((await gateway(req('/api/auth/me'))).status,503);
 assert.equal((await gateway(req('/api/auth/me'),async()=>Response.redirect('https://example.invalid'))).status,502);
 assert.equal((await gateway(req('/api/auth/me'),async()=>new Response('<html>challenge</html>',{status:403,headers:{'Content-Type':'text/html'}}))).status,502);
 assert.equal((await gateway(req('/api/auth/me'),async()=>Response.json({error:'Unauthorized'},{status:401}))).status,401);
 const health=await gateway(req('/api/conexion'),async u=>{assert.equal(new URL(u.url).pathname,'/health');return Response.json({status:'ok',service:'energia-vital-api'})});
 assert.deepEqual(await health.json(),{pages:true,api:true,code:'ok'});
});
test('JSON transport deadline includes stalled headers and body, and does not interpret an HTML edge error as logout',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=()=>new Promise(()=>{});
  await assert.rejects(fetchJson(origin,{},15),e=>e.code==='NETWORK_TIMEOUT'&&e.status===503);
  globalThis.fetch=async()=>new Response(new ReadableStream({start(){}}),{headers:{'Content-Type':'application/json'}});
  await assert.rejects(fetchJson(origin,{},15),e=>e.code==='NETWORK_TIMEOUT');
  globalThis.fetch=async()=>new Response('<html>wrong</html>',{status:403,headers:{'Content-Type':'text/html'}});
  await assert.rejects(fetchJson(origin,{},100),e=>e.code==='NETWORK_INVALID_RESPONSE'&&e.status===502);
  globalThis.fetch=async()=>Response.json({error:'Unauthorized'},{status:401});
  assert.equal((await fetchJson(origin,{},100)).response.status,401);
 }finally{globalThis.fetch=original}
});
