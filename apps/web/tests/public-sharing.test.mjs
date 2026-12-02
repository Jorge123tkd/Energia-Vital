import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/compartir/[kind]/[id].js';
const api='https://energia-vital-api.astrustrus.workers.dev';
const image=api+'/api/public/products/image/a';
function fixture(active=1){
 const calls=[];
 const env={ADMIN_SESSION_API:{fetch:async(url,options)=>{calls.push({url,options});if(options.redirect!=='manual')throw new TypeError('Service binding only supports manual/follow');const path=new URL(url).pathname;
 if(path==='/api/public/products/p')return Response.json({product:{id:'p',name:'Panel <script>alert(1)</script>',is_active:active,description:'& energía',internal_notes:'PRIVATE'},images:[{url:image,is_primary:1},{url:'javascript:alert(1)'},{url:'https://example.com/other.jpg'}]});
 if(path==='/api/public/services/s')return Response.json({service:{id:'s',name:'Instalación',is_active:active,image_url:image}});
 if(path==='/api/public/extras/services/s/images')return Response.json({images:[{url:image}]});
 if(path==='/api/public/gallery')return Response.json({gallery:[{id:'g',title:'Obra',is_active:active,url:image}],has_more:false});
 if(path==='/api/public/extras/gallery/g/images')return Response.json({images:[{url:image},{url:'https://example.com/second.jpg'}]});
 return new Response('',{status:404});
 }}};
 const call=(kind,id,suffix='',method='GET')=>onRequest({request:new Request('https://bnergiv.com/compartir/'+kind+'/'+id+suffix,{method,headers:{Cookie:'private=secret',Authorization:'Bearer secret'}}),env,params:{kind,id}});
 return {call,calls};
}
test('public social preview escapes text, excludes private fields and uses public endpoint',async()=>{
 const {call,calls}=fixture();const res=await call('producto','p');assert.equal(res.status,200);const html=await res.text();
 assert.match(html,/property="og:image"/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>|PRIVATE|javascript:/);
 assert.match(html,/catalogo\?product=p/);assert.equal(calls.length,1);assert.deepEqual(calls[0].options.headers,{Accept:'application/json'});
 const json=await (await call('producto','p','?format=json')).json();assert.equal(json.images.length,2);assert.equal(json.url,'https://bnergiv.com/compartir/producto/p');
});
test('service and gallery expose all distinct published photos, not just cover',async()=>{
 const {call}=fixture();for(const [kind,id,n] of [['servicio','s',1],['galeria','g',2]]){const res=await call(kind,id,'?format=json');assert.equal(res.status,200);assert.equal((await res.json()).images.length,n);}
});
test('hidden, invalid and non-read requests fail closed',async()=>{
 const {call,calls}=fixture(0);assert.equal((await call('producto','p')).status,404);assert.equal((await call('galeria','g')).status,404);
 const n=calls.length;assert.equal((await call('constructor','p')).status,404);assert.equal((await call('producto','..')).status,404);assert.equal((await call('producto','p','','POST')).status,405);assert.equal(calls.length,n);
});
test('public cards and admin use the same icon, hidden content has no admin action',()=>{
 const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
 for(const [page,kind] of [['CatalogPage.svelte','producto'],['ServicesPage.svelte','servicio'],['GalleryPage.svelte','galeria']])assert.ok(read(page).includes('SharePublication kind="'+kind+'"'));
 const admin=read('components/AdminContent.svelte');for(const [x,k] of [['p','producto'],['s','servicio'],['g','galeria']])assert.ok(admin.includes('{#if '+x+'.is_active}<SharePublication kind="'+k+'"'));
 const component=read('components/SharePublication.svelte');assert.match(component,/navigator\.canShare\?\.\(\{files\}\)/);assert.match(component,/navigator\.share\(\{files/);assert.match(component,/credentials:'omit'/);
});

test('moderators share public content without opening administrative mutations',()=>{
 const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
 const admin=read('AdminPage.svelte');assert.match(admin,/staffRole === 'operator' && \['products','services','gallery'\]\.includes\(tab\)/);
 assert.match(admin,/staffRole === 'admin' && \(tab === 'products'/);
 assert.match(admin,/staffRole==='admin'&&\['products','services','gallery','site'\]\.includes\(selected\)/);
 const content=read('components/AdminContent.svelte');assert.match(content,/Compartir ahora <SharePublication/);
});

test('Workers service binding uses manual redirects and rejects upstream redirects without following',async()=>{
 let calls=0;
 const env={ADMIN_SESSION_API:{fetch:async(url,options)=>{calls++;assert.equal(options.redirect,'manual');assert.equal(options.method,'GET');assert.deepEqual(options.headers,{Accept:'application/json'});return new Response('',{status:302,headers:{Location:'https://example.com/private'}})}}};
 const response=await onRequest({request:new Request('https://bnergiv.com/compartir/producto/p?format=json'),env,params:{kind:'producto',id:'p'}});
 assert.equal(response.status,503);assert.equal(calls,1);
});
test('upstream non-JSON is rejected with a controlled error',async()=>{
 const env={ADMIN_SESSION_API:{fetch:async()=>new Response('<html>wrong route</html>',{headers:{'Content-Type':'text/html'}})}};
 const r=await onRequest({request:new Request('https://bnergiv.com/compartir/producto/p?format=json'),env,params:{kind:'producto',id:'p'}});
 assert.equal(r.status,503);
});
