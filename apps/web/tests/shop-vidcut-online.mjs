import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {environment} from './shop-vidcut-storage.mjs';
import {onRequest} from '../functions/api/vidcut/[[path]].js';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true}),env=environment(),base=new URL('../dist/evpro/vidcut/',import.meta.url);
const failures=[];let uploads=0,offline=false,commits=0;
async function device(width){
 const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'});
 page.on('pageerror',e=>{console.log('Browser error',e.message);failures.push(e.message)});
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>sessionStorage.setItem('energia_vital_admin_session','a.uno.c'));
 // Fulfil every request locally, including all requests to the simulated Pages origin.
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url()),path=url.pathname;
  if(url.origin!=='https://bnergiv.com')return route.abort();
  if(/^\/[a-z0-9-.]+$/.test(path))return route.fulfill({path:new URL(path.slice(1),base).pathname});
  if(!path.startsWith('/api/vidcut/'))return route.abort();
  if(offline)return route.abort();
  const headers=r.headers(),body=r.postDataBuffer(),method=r.method();
  if(body)headers['content-length']=String(body.length);
  if(method==='PUT')uploads++;
  const result=await onRequest({env,request:new Request(r.url(),{headers,method,body})});
  if(result.ok&&method==='POST'&&/\/[0-9]$/.test(path))commits++;
  if(!result.ok)console.log('Cloud response',method,path,result.status);
  await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())})
 });
 await page.goto('https://bnergiv.com/index.html');await page.waitForSelector('#cloudHome');
 return page
}
const saved=p=>p.waitForFunction(()=>session?.cloud&&!session.cloud.pending&&!session.cloudBusy&&!dirty);
try{
 const first=await device(1320);
 await first.click('#newProj');await first.fill('#projectName','Proyecto privado');await first.click('#submitProject');
 await first.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=1440;c.height=960;
  c.getContext('2d').fillRect(0,0,100,100);
  const blob=await new Promise(r=>c.toBlob(r));
  await importFiles([new File([blob],'panel.png',{type:'image/png'})])
 });
 await first.waitForFunction(()=>!dirty);
 assert.equal(env.VIDCUT_PRIVATE.data.size,0);
 await first.click('#file');await first.click('#saveCloud');await first.click('#confirm');await saved(first);
 assert.equal(uploads,1);assert.equal(commits,1);
 await first.evaluate(()=>seek(.4));await first.waitForTimeout(2800);
 assert.equal(commits,1);
 await first.fill('#title','Edición compartida');await saved(first);
 assert.equal(commits,2);assert.equal(uploads,1);
 const second=await device(390);
 await second.click('#cloudHome');await second.waitForSelector('.openCloud');
 assert.ok(await second.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await second.click('.openCloud');await saved(second);
 assert.deepEqual(await second.evaluate(()=>[state.name,mediaAsset(state.library[0]).file.name,mediaAsset(state.library[0]).width]),['Edición compartida','panel.png',1440]);
 assert.equal(commits,2);
 offline=true;
 await second.click('#file');await second.click('#settings');await second.fill('#projectName','Trabajo sin red');await second.click('#submitProject');await second.waitForFunction(()=>session.blocked&&!dirty);
 assert.equal(commits,2);
 offline=false;await second.evaluate(()=>window.dispatchEvent(new Event('online')));await saved(second);
 assert.equal(commits,3);assert.equal(uploads,1);
 await first.fill('#title','Copia en conflicto');await first.waitForFunction(()=>session.blocked&&!dirty);
 assert.equal(commits,3);assert.ok(await first.evaluate(()=>session.cloud.pending&&state.name==='Copia en conflicto'));
 assert.equal((await second.evaluate(async()=>{const {doc}=await cloudRequest(session.cloud);return doc.state.name})),'Trabajo sin red');
 await second.click('#homeBtn');await second.click('#cloudHome');await second.waitForSelector('.openCloud');
 await second.screenshot({path:process.env.RUNNER_TEMP+'/vidcut/bonaire.png'});
 await second.click('[aria-label^="Eliminar de Bonaire"]');await second.click('#confirm');await second.waitForFunction(()=>$('cloudChecking')?.textContent.includes('Aún no'));
 await second.click('#popup [data-close]');await second.waitForSelector('[aria-label="Continuar Trabajo sin red"]');
 assert.deepEqual(failures,[]);
 console.log('PASS cloud opt-in, two isolated profiles, portable originals, edits without media transfer, no cursor upload, reconnect, conflict, cloud deletion preserving local project')
}finally{await browser.close()}
