'use strict';
// Read-only smoke test against actual published data. No cookies, no credentials or mutations.
const assert=require('node:assert/strict');
const API='https://energia-vital-api.astrustrus.workers.dev',SITE='https://bnergiv.com';
async function read(url,accept){
 const r=await fetch(url,{method:'GET',redirect:'manual',headers:{Accept:accept},signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,'Unexpected HTTP '+r.status+' from '+new URL(url).pathname);
 assert.ok(r.headers.get('content-type')?.includes(accept),'Unexpected content type from '+new URL(url).pathname);
 return accept==='application/json'?r.json():r.text();
}
(async()=>{
 let checked=0;
 for(const [kind,key] of [['producto','products'],['servicio','services'],['galeria','gallery']]){
  const list=await read(API+'/api/public/'+key+'?page=1&page_size=20','application/json');
  assert.ok(Array.isArray(list[key]),'Invalid public list: '+key);
  const item=list[key].find(x=>x.is_active&&/^[A-Za-z0-9_-]{1,100}$/.test(x.id));
  if(!item){console.log('[SIN DATOS] '+key+'; no hay publicaciones activas en la muestra.');continue;}
  const url=SITE+'/compartir/'+kind+'/'+encodeURIComponent(item.id);
  const json=await read(url+'?format=json','application/json');
  assert.equal(json.url,url);assert.equal(json.title,(item.name||item.title).trim().slice(0,200));assert.ok(Array.isArray(json.images));
  const html=await read(url,'text/html');
  assert.ok(html.includes('property="og:title"'),'Missing server rendered social preview');
  if(json.images.length)assert.ok(html.includes('property="og:image"'),'Missing social preview image');
  console.log('[OK] Publicacion real: '+kind+' JSON + HTML Open Graph.');
  checked++;
 }
 const missing=await fetch(SITE+'/compartir/producto/00000000-0000-0000-0000-000000000000?format=json',{redirect:'manual',signal:AbortSignal.timeout(20000)});
 assert.equal(missing.status,404,'Unknown publication must not return a success or server error');
 assert.ok(checked>0,'No active publication found; real sharing not verified');
 console.log('[OK] Compartir en produccion: '+checked+' tipos comprobados; ruta inexistente 404.');
})().catch(e=>{console.error('[ERROR] Compartir en produccion:',e.message);process.exitCode=1;});
