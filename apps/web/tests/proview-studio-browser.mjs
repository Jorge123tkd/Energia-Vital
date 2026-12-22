import assert from 'node:assert/strict';
import {encodeMaterialZip,readMaterialFile} from '../src/lib/proview/material-zip.js';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createScene,objectFromMaterial,validateScene} from '../src/lib/proview/geometry.js';
import {createMaterialLibrary} from '../src/lib/proview/material-library.js';
import {encodeScopedLocalProject} from '../src/lib/proview/local-scope.js';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{if(d.type()!=='beforeunload')errors.push('Unexpected native dialog');d.accept()});
 const origin='http://127.0.0.1:5173',scope={dossier:'qa-dossier',project:'qa-project',generation:'qa-generation',site:'qa-site'};
 const path='/api/studio/v2/engineering/dossiers/qa-dossier/projects/qa-project?generation=qa-generation';
 const assets=new Map(),receipts=new Map(),calls=[];let writes=0,drop=true,denyClose=true;
 const catalogPath='/api/studio/v2/engineering/globals/catalog?generation=qa-generation',catalogReceipts=new Map();
 let catalog={generation:scope.generation,kind:'catalog',revision:'catalog-r1',value:{library:[{id:'existing',name:'Existing material'}],templates:[{id:'existing-template',name:'Existing template'}]}},catalogWrites=0,catalogDrop=true;
 let state={dossier:scope.dossier,generation:scope.generation,revision:'r1',project:{id:scope.project,companyId:scope.dossier,name:'QA',sites:[{id:scope.site,name:'Principal',materials:[{id:'manual',name:'Manual',qty:2,unit:'ud'}],budget:[{cost:15}]},{id:'other',name:'Otra',materials:[]}]}};
 // Mock only the old renderer protocol; exercise the actual Svelte parent and actual ProView child.
 await page.route('**/studio-engineering/index.html*',async route=>{
  await route.fulfill({contentType:'text/html',body:`<!doctype html><p id="ready">Renderer QA</p><script>
  addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='evpro-engineering-connect-v1')return;
   const port=e.ports[0];port.onmessage=ev=>{if(ev.data.type==='check-close')port.postMessage({type:'close-state',pending:${denyClose}});if(ev.data.id===1&&ev.data.ok)document.querySelector('#ready').textContent='Renderer listo '+ev.data.result.rev};
   port.start();port.postMessage({id:1,action:'read'});
  });parent.postMessage({type:'evpro-engineering-ready-v2'},'*');
  </script>`});
 });
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),key=url.pathname+url.search,method=req.method();
  assert.equal(url.origin,origin);assert.equal(req.headers().authorization,'Bearer synthetic.qa.only');
  calls.push({key,method});
  const json=(body,status=200)=>route.fulfill({status,json:body});
  if(key===catalogPath){
   if(method==='GET')return json(catalog);
   assert.equal(method,'PUT');const bytes=req.postData(),op=JSON.parse(bytes),previous=catalogReceipts.get(op.operationId);
   if(previous){assert.equal(previous,bytes);return json({ok:true,revision:op.revision,currentRevision:catalog.revision})}
   if(op.expected!==catalog.revision)return json({error:'catalog conflict'},409);
   catalog={...catalog,revision:op.revision,value:op.value};catalogReceipts.set(op.operationId,bytes);catalogWrites++;
   if(catalogDrop){catalogDrop=false;return route.abort('failed')}
   return json({ok:true,revision:op.revision,currentRevision:op.revision});
  }
  if(key===path){
   if(method==='GET')return json(state);
   assert.equal(method,'PUT');const bytes=req.postData(),p=JSON.parse(bytes),previous=receipts.get(p.operationId);
   if(previous){assert.equal(previous,bytes);return json({ok:true,revision:p.revision,currentRevision:state.revision})}
   if(p.expected!==state.revision)return json({error:'conflict'},409);
   assert.ok(assets.has(p.project.sites[0].proview.__evAsset));
   state={...state,revision:p.revision,project:p.project};receipts.set(p.operationId,bytes);writes++;
   if(drop){drop=false;return route.abort('failed')}
   return json({ok:true,revision:p.revision,currentRevision:p.revision});
  }
  const match=key.match(/^\/api\/studio\/v1\/engineering\/assets\/([a-f0-9]{64})$/);
  if(match){
   const hash=match[1];
   if(method==='GET')return assets.has(hash)?json({data:assets.get(hash)}):json({error:'missing'},404);
   assert.equal(method,'PUT');const {data}=JSON.parse(req.postData());assert.equal(createHash('sha256').update(data).digest('hex'),hash);
   assets.set(hash,data);return json({ok:true,hash});
  }
  return json({error:'unexpected synthetic route'},404);
 });
 await page.goto(origin+'/tests/fixtures/proview-studio.html');
 const legacy=page.frameLocator('iframe[title="EV Pro Ingeniería original"]');
 await legacy.getByText('Renderer listo r1').waitFor();
 await page.getByRole('button',{name:'Abrir ProView integrado (QA)'}).click();
 await page.getByText('Guarda o descarta los cambios del editor original antes de abrir ProView.').waitFor();
 assert.equal(writes,0);
 denyClose=false;
 // A fresh inspection allows the original renderer to return a clean close acknowledgement.
 await page.reload();await legacy.getByText('Renderer listo r1').waitFor();
 await page.getByRole('button',{name:'Abrir ProView integrado (QA)'}).click();
 const child=page.frameLocator('iframe[title="ProView QA"]');
 await child.getByText('Diseño nuevo · QA',{exact:true}).waitFor();
 await child.locator('#leftContextTabs [data-context="all"]').click();await child.locator('#rightContextTabs [data-context="all"]').click();
 assert.equal(await page.locator('iframe[title="ProView QA"]').getAttribute('allow'),'fullscreen');
 await child.locator('#fullscreenToggle').click();
 await page.waitForFunction(()=>document.fullscreenElement?.tagName==='IFRAME');
 await child.locator('#fullscreenToggle[aria-pressed="true"]').waitFor();
 await child.locator('#fullscreenToggle').click();
 await page.waitForFunction(()=>!document.fullscreenElement);
 console.log('PASS fullscreen in the actual integrated ProView iframe');
 const sample=await readFile(new URL('../../../docs/proview/bonaire-movilidad.evp-materials.json',import.meta.url),'utf8');
 await child.locator('#materialFile').setInputFiles({name:'flota.zip',mimeType:'application/zip',buffer:Buffer.from(encodeMaterialZip(sample))});
 await child.locator('#libraryPreview').waitFor();
 assert.equal(await child.locator('#packageRows input:checked').count(),6);
 await child.locator('#confirmMaterialImport').click();
 await child.locator('#material').selectOption('ev.proview.bonaire.moto-urbana@1');
 const exported=page.waitForEvent('download');
 await child.locator('#exportOneZip').click();
 const manifest=JSON.parse(new TextDecoder().decode(await readMaterialFile(await readFile(await (await exported).path()))));
 assert.equal(manifest.materials[0].id,'ev.proview.bonaire.moto-urbana');
 console.log('PASS material ZIP preview, import and individual export in Studio');
 await child.locator('#workspaceView').click();await child.locator('#planMode').click();
 assert.equal(await page.locator('iframe[title="EV Pro Ingeniería original"]').count(),0);
 await child.locator('#material').selectOption('ev.proview.solar.fv.320.demo@1');await child.locator('#add').click();
 await child.locator('#visualCustomization summary').click();
 await child.locator('#visualPart').selectOption('frame');
 await child.locator('#visualPartColor').fill('#e5e7eb');
 await child.locator('#applyPartColor').click();
 assert.match(await child.locator('#visualPartState').innerText(),/#e5e7eb/);
 await child.locator('#visualFinish').selectOption('aluminum');
 await child.locator('#applyFinish').click();
 // Actual authenticated parent/child shared catalog flow, including an uncertain ACK.
 await child.locator('#sharedLibrary summary').click();
 await child.locator('#sharedLoad').click();
 await child.locator('#sharedStatus').filter({hasText:'0 referencias compartidas'}).waitFor();
 await child.locator('#sharedMaterial').click();
 await child.locator('dialog[data-proview-decision] [type=submit]').click();
 await child.locator('#sharedRetry').waitFor();
 assert.equal(catalogWrites,1);
 await child.locator('#sharedRetry').click();
 await child.locator('#sharedStatus').filter({hasText:'1 referencias compartidas'}).waitFor();
 assert.equal(catalogWrites,1);assert.equal(catalogReceipts.size,1);
 assert.equal(catalog.value.library[0].id,'existing');assert.equal(catalog.value.templates[0].id,'existing-template');
 await child.locator('#sharedInsert').click();
 await child.locator('#sharedAssembly').click();
 await child.locator('dialog input').fill('Conjunto de prueba');await child.locator('dialog [type=submit]').click();
 await child.locator('dialog[data-proview-decision] [type=submit]').click();
 await child.locator('#sharedStatus').filter({hasText:'2 referencias compartidas'}).waitFor();
 assert.equal(catalogWrites,2);
 assert.equal(catalog.value.library.filter(r=>r.kind==='proview-assembly').length,1);
 await child.locator('#material').selectOption('ev.proview.civil.contenedor.combustible@1');await child.locator('#add').click();
 await child.locator('#visualPart').selectOption('doors');
 await child.locator('#visualPartColor').fill('#ffffff');await child.locator('#applyPartColor').click();
 await child.locator('#visualPart').selectOption('dispenser');
 await child.locator('#visualPartColor').fill('#2967a3');await child.locator('#applyPartColor').click();

 await child.locator('#rightContextTabs [data-context=inventory]').click();await child.locator('#sendInventory').click();
 const review=page.locator('dialog.ev-proview-preview[open]');
 await review.waitFor();assert.equal(await review.locator('select').inputValue(),'new');
 await review.getByRole('button',{name:'Guardar y salir',exact:true}).click();
 await page.locator('dialog[data-proview-decision] [type=submit]').click();
 const retry=page.getByRole('button',{name:'Reintentar guardado QA'});
 await retry.waitFor();assert.equal(writes,1);assert.equal(assets.size,1);
 // A lost receipt must not trap the operator without a portable recovery copy.
 await page.getByRole('button',{name:'Cerrar editor',exact:true}).click();
 await page.getByText('Hay un guardado pendiente. Reintenta la misma operación.',{exact:true}).waitFor();
 assert.equal(await page.locator('iframe[title="ProView QA"]').count(),1);
 const pendingDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Descargar respaldo del diseño'}).click();
 const backup=JSON.parse(await readFile(await (await pendingDownload).path(),'utf8'));
 assert.deepEqual(backup.scope,scope);const savedDesign=JSON.parse(backup.design);
 assert.equal(savedDesign.scene.objects.length,2);
 assert.deepEqual(savedDesign.scene.objects.find(o=>o.geometry==='pvModule').visual,{finish:'aluminum',parts:{frame:'#e5e7eb'}});
 assert.deepEqual(savedDesign.scene.objects.find(o=>o.materialRef.id==='ev.proview.civil.contenedor.combustible').visual,{parts:{doors:'#ffffff',dispenser:'#2967a3'}});
 assert.equal(writes,1);

 await retry.click();
 await legacy.getByText('Renderer listo '+state.revision).waitFor();
 assert.equal(writes,1);assert.equal(receipts.size,1);assert.equal(state.project.sites[0].materials.length,3);
 assert.equal(state.project.sites[0].materials[0].id,'manual');
 assert.deepEqual(state.project.sites[0].budget,[{cost:15}]);assert.deepEqual(state.project.sites[1],{id:'other',name:'Otra',materials:[]});
 await page.getByRole('button',{name:'Abrir ProView integrado (QA)'}).click();
 await child.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 await child.locator('#leftContextTabs [data-context="all"]').click();await child.locator('#rightContextTabs [data-context="all"]').click();
 await child.locator('#workspaceView').click();await child.locator('#planMode').click();
 assert.equal(await child.locator('#drawing polygon[data-id]').count(),2);
 for(const saved of savedDesign.scene.objects){
  await child.locator('#objects').selectOption(saved.id);
  if(!await child.locator('#visualCustomization').evaluate(el=>el.open))await child.locator('#visualCustomization summary').click();
  assert.equal(await child.locator('#visualFinish').inputValue(),saved.visual.finish??'original');
  for(const [part,color] of Object.entries(saved.visual.parts)){
   await child.locator('#visualPart').selectOption(part);
   assert.equal(await child.locator('#visualPartColor').inputValue(),color);
   assert.match(await child.locator('#visualPartState').innerText(),new RegExp(color));
  }
 }
 assert.equal(JSON.parse(Buffer.from(assets.get(state.project.sites[0].proview.__evAsset).split(',')[1],'base64').toString('utf8')).scene.objects.length,2);
 console.log('PASS new fuel material and part colors recovered from immutable asset through Studio parent, including lost ACK');
 assert.equal(calls.filter(x=>x.method==='PUT'&&x.key.includes('/assets/')).length,1);
 await child.locator('#sharedLibrary summary').click();await child.locator('#sharedLoad').click();
 await child.locator('#sharedStatus').filter({hasText:'2 referencias compartidas'}).waitFor();
 assert.equal(catalogWrites,2);
 if(process.env.EV_VISUAL_EVIDENCE){
  await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});
  await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/proview-studio-desktop.png'});
 }
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.ok(await child.locator('body').evaluate(el=>el.scrollWidth<=innerWidth));
 const mobileLayout=await child.locator('body').evaluate(()=>{
  const drawing=document.querySelector('#drawingPanel').getBoundingClientRect(),library=document.querySelector('#libraryPanel').getBoundingClientRect(),surface=document.querySelector('#viewportSurface').getBoundingClientRect();
  return {drawingTop:drawing.top,libraryTop:library.top,viewport:innerHeight,surfaceTop:surface.top,surfaceHeight:surface.height};
 });
 assert.ok(mobileLayout.drawingTop<mobileLayout.viewport/2,'Drawing must be visible immediately on mobile');
 assert.ok(mobileLayout.surfaceTop<mobileLayout.viewport*.6&&mobileLayout.surfaceHeight>=240,'Actual mobile drawing surface must begin within the first 60% of the viewport');
 assert.ok(mobileLayout.libraryTop>mobileLayout.drawingTop,'Drawing must precede the library on mobile');
 const fragment=await child.locator('body').evaluate(()=>location.hash);
 await child.getByRole('link',{name:'Materiales',exact:true}).click();
 assert.equal(await child.locator('body').evaluate(()=>location.hash),fragment);
 await child.getByRole('link',{name:'Plano',exact:true}).click();
 assert.equal(await child.locator('body').evaluate(()=>location.hash),fragment);
 await child.locator('body').evaluate(()=>window.scrollTo(0,0));

 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/proview-studio-mobile.png'});
 await child.locator('body').evaluate(el=>el.dataset.preserve='yes');
 await child.locator('#workspaceFile').click();await child.locator('#studioReview').click();
 await review.locator('select').waitFor();
 assert.equal(await review.locator('select').inputValue(),'only');
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-save-modal.png'});
 await review.getByRole('button',{name:'Guardar',exact:true}).click();
 await review.waitFor({state:'detached'});
 await child.getByText('Diseño guardado en Studio',{exact:true}).waitFor();
 assert.equal(await child.locator('body').getAttribute('data-preserve'),'yes');
 assert.equal(writes,2);assert.equal(state.project.sites[0].materials.length,3);
 // Real large editor round-trip against the isolated transport, not merely a parser benchmark.
 await page.setViewportSize({width:1440,height:900});
 const schema=JSON.parse(await readFile(new URL('../../../docs/proview/material-package.schema.json',import.meta.url),'utf8'));
 const starter=JSON.parse(await readFile(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const scene=validateScene({...createScene('large-browser',200,200),objects:Array.from({length:1000},(_,i)=>objectFromMaterial(starter.materials[0],'scale-'+i,{x:i%100*2,y:Math.floor(i/100)*2,z:1}))});
 const large=encodeScopedLocalProject(scene,lib,scope);
 const start=performance.now();
 await child.locator('#projectFile').setInputFiles({name:'large.json',mimeType:'application/json',buffer:Buffer.from(large)});
 await child.locator('dialog[data-proview-decision] [type=submit]').click();
 await child.getByText('Proyecto completo recuperado',{exact:true}).waitFor();
 assert.equal(await child.locator('#drawing polygon[data-id]').count(),1000);
 const renderMs=performance.now()-start;
 await child.locator('#workspaceFile').click();await child.locator('#studioReview').click();
 await review.waitFor();
 // Another operator advances the revision before this save.
 state={...state,revision:'concurrent-r2'};
 await review.locator('select').selectOption('only');
 await review.getByRole('button',{name:'Guardar',exact:true}).click();
 await page.getByText(/Revisión desactualizada/).waitFor();
 assert.equal(writes,2);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Descargar respaldo del diseño'}).click();
 assert.equal(JSON.parse(JSON.parse(await readFile(await (await download).path(),'utf8')).design).scene.objects.length,1000);
 await page.getByRole('button',{name:'Cerrar editor',exact:true}).click();
 await page.locator('dialog[data-proview-decision] [type=submit]').click();
 await legacy.getByText('Renderer listo concurrent-r2').waitFor();
 assert.equal(writes,2);
 console.log('PROVIEW_BROWSER_SCALE '+JSON.stringify({objects:1000,importAndRenderMs:Math.round(renderMs),bytes:Buffer.byteLength(large),concurrentWriteBlocked:true}));
 assert.deepEqual(errors,[]);
 console.log('PASS real Studio parent + ProView: exclusive switch, atomic inventory save, lost ACK, reload and lazy reopen (synthetic API only)');
}finally{await browser.close()}
