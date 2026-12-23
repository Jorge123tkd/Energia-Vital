import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const file=process.argv[2];assert.ok(file,'compiled Pages bundle required');
const bytes=await readFile(file),first=bytes.toString('utf8',0,100).split(/\r?\n/)[0];
let code;
if(first.startsWith('--')){
 const form=await new Response(bytes,{headers:{'Content-Type':'multipart/form-data; boundary='+first.slice(2)}}).formData();
 const metadata=JSON.parse(form.get('metadata'));code=await form.get(metadata.main_module).text();
}else code=bytes.toString('utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const requests=[];
const env={ADMIN_SESSION_API:{fetch:async r=>{requests.push(new URL(r.url).pathname);return Response.json({status:'ok',service:'energia-vital-api'})}},STUDIO_API:{fetch:async()=>Response.json({error:'No autorizado'},{status:403})},ASSETS:{fetch:async()=>new Response('FALLBACK',{status:418})}};
const ctx={waitUntil(){},passThroughOnException(){}};
const hit=(path,init)=>worker.fetch(new Request('https://bnergiv.com'+path,init),env,ctx);
const health=await hit('/api/conexion');assert.equal(health.status,200);assert.equal((await health.json()).api,true);
const session=await hit('/api/admin-session/refresh',{method:'POST',headers:{Origin:'https://bnergiv.com','Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:'{}'});
assert.equal(session.status,401,'Dedicated admin-session bridge must win over wildcard');
const vidcut=await hit('/api/vidcut/projects');
assert.equal(vidcut.status,401,'VidCut private route must win over wildcard');
const studio=await hit('/api/studio/v1/me');
assert.ok([401,403,503].includes(studio.status),'Dedicated Studio bridge must win over wildcard: '+studio.status);
assert.deepEqual(requests,['/health'],'Unauthenticated dedicated paths never invoke commercial gateway');
const blocked=await hit('/api/auth/setup',{method:'POST'});assert.equal(blocked.status,404);
const product=await hit('/api/public/products');assert.equal(product.status,200);assert.deepEqual(requests,['/health','/api/public/products']);
console.log('PASS compiled Pages router preserves specific admin-session and Studio handlers; verifies commercial binding and blocks setup');

const mapEnv = {...env, ADMIN_SESSION_API:{async fetch(request) {
  const resource = new URL(request.url).pathname.split('/').pop();
  return Response.json({[resource]:[{id:'demo',is_active:1}], page:1, has_more:false});
}}};
const sitemap = await worker.fetch(new Request('https://bnergiv.com/sitemap.xml'),mapEnv,ctx);
assert.equal(sitemap.status,200);
assert.match(sitemap.headers.get('Content-Type'),/^application\/xml/);
const xml = await sitemap.text();
for (const path of ['/', '/catalogo?product=demo', '/servicios?service=demo', '/galeria?project=demo']) {
  assert.ok(xml.includes('<loc>https://bnergiv.com' + path + '</loc>'));
}
assert.equal(xml.match(/<loc>/g).length,8);
console.log('PASS compiled Pages /sitemap.xml returns XML without a user session');
