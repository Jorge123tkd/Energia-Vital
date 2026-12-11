import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({acceptDownloads:true});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 let manifest={snapshot:null,rev:''},failEngineeringRead=false,failEngineeringWrite=false,loseEngineeringAck=false;let engineeringWrites=0;const assets=new Map();let pdfAvailable=false,pdfFixture=null,pdfRequests=[];
 await page.route('**/api/studio/v1/engineering/**',async route=>{
  const req=route.request(),suffix=new URL(req.url()).pathname.split('/engineering/')[1],method=req.method();
  const reply=(json,status=200)=>route.fulfill({status,json});
  if(suffix==='pdf'&&method==='GET')return reply({available:pdfAvailable});
  if(suffix==='pdf'&&method==='POST'){if(!pdfAvailable||!pdfFixture)return reply({error:'PDF no habilitado'},503);const {html}=req.postDataJSON();pdfRequests.push(html);assert.match(html,/<html/);return reply({pdf:pdfFixture.toString('base64')});}
  if(suffix==='manifest'&&method==='GET')return failEngineeringRead?reply({error:'Red simulada no disponible QA'},503):reply(manifest);
  if(suffix==='manifest'&&method==='PUT'){if(failEngineeringWrite)return reply({error:'Escritura temporalmente no disponible QA'},503);const b=req.postDataJSON();if(b.expected!==manifest.rev)return reply({error:'conflicto QA'},409);manifest={snapshot:b.snapshot,rev:b.rev};engineeringWrites++;if(loseEngineeringAck){loseEngineeringAck=false;return reply({error:'Respuesta perdida QA'},503)}return reply({ok:true,rev:b.rev})}
  if(suffix==='assets/check'&&method==='POST')return reply({present:req.postDataJSON().hashes.filter(h=>assets.has(h))});
  if(/^assets\/[a-f0-9]{64}$/.test(suffix)){const hash=suffix.slice(7);if(method==='GET')return reply({data:assets.get(hash)});const {data}=req.postDataJSON();assert.equal(createHash('sha256').update(data).digest('hex'),hash);assets.set(hash,data);return reply({ok:true,hash})}
  return reply({error:'Ruta no simulada'},404);
 });
 await page.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html');
 const frameEl=await page.waitForSelector('iframe[title="EV Pro Ingeniería original"]');
 const frame=await frameEl.contentFrame();assert.ok(frame);
 await frame.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount,{},{timeout:30000});
 await frame.evaluate(async()=>{const c={...newCompany(),name:'Empresa QA'};state.companies.push(c);const p=newProject(c.id,'Proyecto QA','Prueba de paridad','Personalizado',['Fotovoltaica','Baterías','ATS y respaldo'],['Sede QA']);p.sites[0].work=66;p.sites[0].panels=120;p.sites[0].watts=600;state.projects.push(p);touch();await manualSaveNow()});
 assert.ok(manifest.snapshot.projects.length===1);
 // Exercise the actual managed renderer and authenticated parent transport.
 await frame.evaluate(async()=>{setAutoSave(false);await manualSaveNow()});
 const previousRevision=manifest.rev;failEngineeringWrite=true;
 await frame.evaluate(async()=>{state.projects[0].name='Proyecto QA edición pendiente';touch();await manualSaveNow()});
 assert.equal(manifest.rev,previousRevision);assert.ok(await frame.evaluate(()=>pendingSave()&&!engineeringCanClose()));
 failEngineeringWrite=false;await frame.evaluate(async()=>{state.projects[0].name='Proyecto QA';touch();await manualSaveNow()});assert.notEqual(manifest.rev,previousRevision);assert.equal(manifest.snapshot.projects[0].name,'Proyecto QA');assert.equal(await frame.evaluate(()=>pendingSave()),false);
 // A successful commit whose acknowledgement is lost must not cause a false conflict.
 const writesBeforeLoss=engineeringWrites;loseEngineeringAck=true;
 await frame.evaluate(async()=>{state.projects[0].name='Proyecto QA respuesta perdida';touch();await manualSaveNow()});
 assert.equal(manifest.snapshot.projects[0].name,'Proyecto QA respuesta perdida');assert.ok(await frame.evaluate(()=>pendingSave()&&!!offlineUnconfirmed));
 await frame.evaluate(async()=>{state.projects[0].name='Proyecto QA';touch();await manualSaveNow()});
 assert.equal(manifest.snapshot.projects[0].name,'Proyecto QA');assert.equal(engineeringWrites,writesBeforeLoss+2);assert.ok(await frame.evaluate(()=>!pendingSave()&&!offlineConflict&&!offlineUnconfirmed));
 failEngineeringRead=true;await frame.evaluate(async()=>{await syncManaged(true)});await frame.locator('#managedSyncDialog[open]').waitFor();assert.match(await frame.locator('#managedSyncMessage').textContent(),/No se confirmó la sincronización/);assert.equal(await frame.locator('#managedSyncProgress').isVisible(),false);assert.ok(await frame.evaluate(()=>managedSyncEnded>=managedSyncStarted));
 await frame.locator('#managedSyncClose').click();failEngineeringRead=false;
 assert.equal(await frame.evaluate(()=>{const input=document.createElement('input');document.body.append(input);input.focus();const allowed=canInstallOnlineRevision(true,offlineEditVersion);input.remove();return allowed}),false);
 await frame.evaluate(async()=>{setAutoSave(true);await manualSaveNow()});console.log('PASS managed save and sync: failed write keeps dirty state, retry confirms revision, failed sync does not claim completion, active input protected');
 const audit=await frame.evaluate(()=>{const result=[],p=state.projects[0];const inspect=()=>{const root=document.getElementById('main');const handlers=[];const unresolved=[];for(const el of root.querySelectorAll('[onclick],[onchange],[oninput],[onsubmit]'))for(const attr of ['onclick','onchange','oninput','onsubmit']){const code=el.getAttribute(attr);if(!code)continue;handlers.push(code);const first=code.match(/^([A-Za-z_$][\w$]*)\s*\(/);if(first&&first[1]!=='void'&&typeof ({$: $,site:site}[first[1]]??globalThis[first[1]])!=='function')unresolved.push(first[1])}return {page,controls:root.querySelectorAll('button,input,select,textarea').length,handlers,unresolved}};for(const [key] of MAIN){nav(key);result.push(inspect())}for(const [key] of SUB){openProject(p.id,key);result.push(inspect())}return result});
 console.log('Engineering audit: '+JSON.stringify(audit.map(({page,controls,unresolved})=>({page,controls,unresolved}))));assert.equal(audit.length,22);assert.deepEqual(audit.flatMap(x=>x.unresolved),[]);for(const row of audit){assert.ok(row.controls>0,row.page);for(const code of row.handlers)new Function('event',code)}
 console.log('PASS 22 engineering views in real Chromium: '+JSON.stringify(audit.map(x=>[x.page,x.controls])));
 // Real private image viewer: gallery, comparison, staging and report selection.
 const viewerPng='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r1sAAAAASUVORK5CYII=';
 await frame.evaluate(data=>{const p=state.projects[0],s=p.sites[0];s.images=[{assetId:'qa-original-viewer',name:'Original QA.png',type:'Original',zone:'Techo QA',caption:'Original',data,publish:false},{assetId:'qa-proposal-viewer',name:'Propuesta QA.png',type:'Propuesta',zone:'Techo QA',caption:'Propuesta',data,publish:false,originalId:'qa-original-viewer'}];openProject(p.id,'visuals')},viewerPng);
 const trigger=frame.getByRole('button',{name:'Ampliar imagen: Propuesta QA.png',exact:true}).first();
 await trigger.click();const viewer=frame.locator('#evImageViewer[open]');await viewer.waitFor();
 await viewer.locator('[data-viewer-fit]:enabled').waitFor();assert.match(await viewer.locator('#evImageViewerMeta').textContent(),/Archivo original/);
 assert.equal(await frame.evaluate(()=>canRefreshManaged()),false);
 const viewerViewport=page.viewportSize();await page.setViewportSize({width:390,height:844});const mobileViewer=await viewer.evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight}});assert.ok(mobileViewer.left>=0&&mobileViewer.top>=0&&mobileViewer.right<=mobileViewer.w&&mobileViewer.bottom<=mobileViewer.h,JSON.stringify(mobileViewer));await page.setViewportSize(viewerViewport);
 assert.equal(await viewer.locator('img').getAttribute('src'),viewerPng);
 await viewer.getByRole('button',{name:'Aumentar zoom'}).click();assert.equal(await viewer.locator('[data-viewer-percent]').textContent(),'150%');
 await viewer.getByRole('button',{name:'Ajustar',exact:true}).click();assert.equal(await viewer.locator('[data-viewer-percent]').textContent(),'100%');
 await viewer.getByRole('button',{name:'Cerrar visor'}).click();await viewer.waitFor({state:'detached'});assert.equal(await trigger.evaluate(e=>e===document.activeElement),true);
 await frame.getByRole('button',{name:'Ampliar imagen: Original QA.png',exact:true}).click();await viewer.waitFor();await page.keyboard.press('Escape');await viewer.waitFor({state:'detached'});
 await frame.evaluate(()=>sub('originals'));await frame.getByRole('button',{name:'Ampliar imagen: Original QA.png',exact:true}).click();await viewer.waitFor();await viewer.getByRole('button',{name:'Cerrar visor'}).click();
 await frame.evaluate(()=>{sub('visuals');imageDialog(true)});
 await frame.locator('#imageFiles').setInputFiles({name:'Nueva QA.png',mimeType:'image/png',buffer:Buffer.from(viewerPng.split(',')[1],'base64')});
 await frame.getByRole('button',{name:'Ampliar imagen: Nueva QA.png',exact:true}).click();await viewer.waitFor();await viewer.getByRole('button',{name:'Cerrar visor'}).click();assert.ok(await frame.locator('#dialog[open]').isVisible());await frame.locator('#dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
 await frame.evaluate(()=>sub('export'));const picker=frame.locator('details').filter({hasText:'Fotografías y propuestas'}).last();await picker.locator('summary').click();
 const pick=frame.locator('.report-pick').filter({hasText:'Propuesta'}).first();const before=await pick.locator('input[type=checkbox]').isChecked();
 await pick.getByRole('button',{name:'Ampliar imagen: Propuesta QA.png',exact:true}).click();await viewer.waitFor();await viewer.getByRole('button',{name:'Cerrar visor'}).click();assert.equal(await pick.locator('input[type=checkbox]').isChecked(),before);
 assert.ok(await frame.evaluate(()=>site().images.every(a=>!a.publish)));
 await frame.evaluate(()=>{site().images=[];pendingImages=[];render()});
 console.log('PASS shared image viewer: proposal, original, comparison, staging, report permission unchanged, original bytes, zoom and Escape');
 // Evidence only: screenshots do not constitute visual approval.
 if(process.env.EV_VISUAL_EVIDENCE){
  const dir=process.env.EV_VISUAL_EVIDENCE;await mkdir(dir,{recursive:true});
  const routes=await frame.evaluate(()=>({main:MAIN.map(x=>x[0]),sub:SUB.map(x=>x[0]),project:state.projects[0].id}));
  const original=page.viewportSize();const scrollCoverage=[];const modalCoverage=[];
  const captureView=async(name,width)=>{
   const root=await frame.evaluate(()=>{window.scrollTo(0,0);const e=document.scrollingElement;return {height:e.scrollHeight,viewport:e.clientHeight}});
   await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'});
   if(![1366,390].includes(width))return;
   const max=Math.max(0,root.height-root.viewport),step=Math.max(100,Math.floor(root.viewport*.8)),positions=[];
   for(let y=step;y<max;y+=step)positions.push(y);if(max)positions.push(max);
   const chosen=positions.length<=32?positions:[...positions.slice(0,31),max];
   const actual=[];for(let i=0;i<chosen.length;i++){const at=await frame.evaluate(y=>{window.scrollTo(0,y);return window.scrollY},chosen[i]);actual.push(at);await page.screenshot({path:dir+'/'+name+'-scroll-'+(i+1)+'.png',animations:'disabled'});}
   scrollCoverage.push({name,...root,planned:positions.length,captured:actual,complete:chosen.length===positions.length&&(!max||Math.abs((actual.at(-1)??0)-max)<=2)&&actual.every((y,i)=>y>(actual[i-1]??0)&&y-(actual[i-1]??0)<=root.viewport+2)});await frame.evaluate(()=>window.scrollTo(0,0));
  };
  for(const [width,height] of [[1920,1080],[1366,768],[768,1024],[390,844]]){
   await page.setViewportSize({width,height});
   for(const [kind,keys] of [['main',routes.main],['sub',routes.sub]])for(const key of keys){
    await frame.evaluate(({kind,key,project})=>kind==='main'?nav(key):openProject(project,key),{kind,key,project:routes.project});
    if(kind==='sub'&&key==='materials'&&width===390){
     const layout=await frame.evaluate(()=>{const r=document.querySelector('.ev-inventory-scroll'),table=r?.querySelector('table'),name=table?.querySelector('td:first-child');if(!r||!table||!name)return null;const original=r.scrollLeft;r.scrollLeft=r.scrollWidth;const reached=r.scrollLeft;r.scrollLeft=original;return {viewport:document.documentElement.clientWidth,region:r.clientWidth,table:table.getBoundingClientRect().width,name:name.getBoundingClientRect().width,overflow:r.scrollWidth-r.clientWidth,reached}});
     assert.ok(layout,'mobile suggestions table is present');assert.ok(layout.region<=layout.viewport+1,'scroll must remain inside the mobile viewport');assert.ok(layout.table>=829&&layout.name>=194,'readable material columns must not collapse');assert.ok(layout.overflow>0&&layout.reached>=layout.overflow-2,'last inventory action column must be reachable horizontally');
    }
    await captureView(width+'x'+height+'-'+kind+'-'+key,width);
   }
   await frame.evaluate(()=>showCompany(state.companies[0].id));
   await captureView(width+'x'+height+'-company-detail',width);
  }
  const cases=['dossier','project','project-edit','library-material','load-equipment','survey-source','gallery','supplier','template','encrypted-backup'];
  for(const [width,height] of [[1366,768],[390,844]]){
   await page.setViewportSize({width,height});
   for(const name of cases){
    await frame.evaluate(name=>{const p=state.projects[0];
     if(name==='dossier'){nav('companies');companyDialog()}
     else if(name==='project'){nav('projects');projectDialog(p.companyId)}
     else if(name==='project-edit'){openProject(p.id,'overview');editProject(p.id)}
     else if(name==='library-material'){nav('library');libDialog()}
     else if(name==='load-equipment'){openProject(p.id,'loads');addEquipmentDialog()}
     else if(name==='survey-source'){openProject(p.id,'survey');dataSourcesDialog(false,true)}
     else if(name==='gallery'){openProject(p.id,'originals');imageDialog(false)}
     else if(name==='supplier'){openProject(p.id,'export');supplierDialog()}
     else if(name==='template'){nav('templates');templateDialog()}
     else if(name==='encrypted-backup'){nav('backups');backupPasswordDialog()}
    },name);
    await frame.locator('#dialog[open]').waitFor();
    const d=await frame.locator('#dialog').evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,x:r.x,y:r.y,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,title:el.querySelector('h2')?.textContent,viewportWidth:innerWidth,viewportHeight:innerHeight}});
    assert.ok(d.width>0&&d.height>0&&d.x>=-2&&d.x+d.width<=d.viewportWidth+2&&d.y>=-2&&d.y+d.height<=d.viewportHeight+2,JSON.stringify({name,d}));
    const initialScroll=await frame.locator('#dialog').evaluate(el=>el.scrollTop);assert.ok(initialScroll<=2,JSON.stringify({name,initialScroll}));
    await page.screenshot({path:dir+'/'+width+'x'+height+'-modal-'+name+'.png',animations:'disabled'});
    const dialog=frame.locator('#dialog');const usable=await dialog.evaluate(el=>Math.max(60,el.clientHeight-(el.querySelector('.ev-dialog-heading')?.getBoundingClientRect().height||0)-(el.querySelector('.ev-dialog-footer')?.getBoundingClientRect().height||0)));const maxScroll=Math.max(0,d.scrollHeight-d.clientHeight),modalStep=Math.max(40,Math.floor(usable*.75)),modalPositions=[];for(let y=modalStep;y<maxScroll;y+=modalStep)modalPositions.push(y);if(maxScroll)modalPositions.push(maxScroll);const modalActual=[];for(const [i,y] of modalPositions.entries()){const actualY=await dialog.evaluate((el,y)=>{el.scrollTop=y;return el.scrollTop},y);modalActual.push(actualY);await page.screenshot({path:dir+'/'+width+'x'+height+'-modal-'+name+(i===modalPositions.length-1?'-end':'-scroll-'+(i+1))+'.png',animations:'disabled'});}const modalComplete=(!maxScroll||Math.abs((modalActual.at(-1)??0)-maxScroll)<=2)&&modalActual.every((y,i)=>y>(modalActual[i-1]??0)&&y-(modalActual[i-1]??0)<=usable+2);
    if(name==='load-equipment'){
     const picker=frame.locator('#equipmentPicker');assert.ok(await picker.locator('.ev-equipment-result').count()<=12);
     const next=picker.getByRole('button',{name:'Siguiente',exact:true});if(await next.count()&&await next.isEnabled()){await next.click();assert.match(await picker.getByRole('status').textContent(),/página 2 de/);await frame.locator('#equipmentSearch').fill('QA-no-existe-123456');assert.equal(await picker.locator('.ev-equipment-result').count(),0);await frame.locator('#equipmentSearch').fill('');assert.match(await picker.getByRole('status').textContent(),/página 1 de/);}
    }
    modalCoverage.push({name,width,height,...d,initialScroll,usable,captured:modalActual,complete:modalComplete});
    await frame.locator('#dialog').getByRole('button',{name:'Cerrar ventana',exact:true}).click();assert.equal(await frame.locator('#dialog[open]').count(),0);
   }
  }
  await writeFile(dir+'/visual-coverage.json',JSON.stringify({scrollCoverage,modalCoverage,notes:'Automatic captures only. complete=false identifies gaps, and additional states still need visual inspection.'},null,2));
  if(original)await page.setViewportSize(original);
  console.log('EVIDENCE: 92 initial views, scroll samples and 20 modal instances; inspect coverage JSON; no automatic approval.');

 }
 // All commercial navigation destinations reach the real authenticated parent.
 for(const section of ['team','catalog','backup','inventory','finance','publication']){
  await frame.locator('[data-studio-section="'+section+'"]').click();await page.getByTestId('business-section').filter({hasText:section}).waitFor();await page.getByRole('button',{name:'Volver a ingeniería',exact:true}).click();
 }

 // Regression for the customer's PDF: the original global SVG width rule
 // pushed the corporate name outside the page. Exercise actual print geometry.
 const brandedDocuments=await frame.evaluate(()=>{
  const c=state.companies[0],p=state.projects[0];
  const cfg=reportConfig(p);cfg.sections=['summary'];cfg.scenarios=['active'];
  return [companyExportSummaryHTML(c,[p]),supplierPrintable(p,p.sites,{code:'RFQ-QA',recipient:'Proveedor ficticio QA',group:false}),reportHTML(p,cfg),clientPage('Identidad larga','<section>QA</section>',false,'',{name:'Bonaire Energía Vital · '+ 'Nombre empresarial muy largo '.repeat(3),division:'División de ingeniería y proyectos',footer:'Bonaire'})];
 });
 const corporatePage=await context.newPage();
 await corporatePage.route('**/*',r=>r.abort());
 for(let n=0;n<brandedDocuments.length;n++){
  await corporatePage.setViewportSize({width:n===1?1030:702,height:1020});
  await corporatePage.emulateMedia({media:'print'});
  await corporatePage.setContent(brandedDocuments[n]);
  const layout=await corporatePage.locator('.ev-client-header').first().evaluate(h=>{
   const logo=h.querySelector('.ev-brand-mark'),name=h.querySelector('.ev-brand-copy'),title=h.querySelector('h1'),r=h.getBoundingClientRect(),a=logo.getBoundingClientRect(),b=name.getBoundingClientRect(),t=title.getBoundingClientRect();
   return {width:r.width,height:r.height,logoWidth:a.width,logoHeight:a.height,logoLeft:a.left,logoRight:a.right,copyLeft:b.left,copyRight:b.right,headerLeft:r.left,headerRight:r.right,titleRight:t.right,copyOverflow:name.scrollWidth-name.clientWidth,visibleName:name.textContent};
  });
  assert.ok(layout.logoWidth>=40&&layout.logoWidth<=50,JSON.stringify(layout));
  assert.ok(Math.abs(layout.logoWidth-layout.logoHeight)<1,JSON.stringify(layout));
  assert.ok(layout.copyLeft>=layout.logoRight&&layout.copyRight<=layout.headerRight+1&&layout.titleRight<=layout.headerRight+1,JSON.stringify(layout));
  assert.ok(layout.copyOverflow<=1&&layout.height<220,JSON.stringify(layout));
  assert.match(layout.visibleName,/Bonaire/);
  const pdf=await corporatePage.pdf({printBackground:true,preferCSSPageSize:true});
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.ok(pdf.length>1000);if(n===0)pdfFixture=pdf;
  if(process.env.EV_VISUAL_EVIDENCE)await writeFile(process.env.EV_VISUAL_EVIDENCE+'/engineering-document-'+n+'.pdf',pdf);
 }
 await corporatePage.close();
 console.log('PASS corporate PDF layout: summary, RFQ, coverless report and long brand name; bounded original SVG and complete identity');
 await frame.evaluate(()=>openProject(state.projects[0].id,'export'));
 await frame.getByRole('button',{name:'Vista previa de resumen',exact:true}).click();
 const overlay=page.getByRole('dialog',{name:'Vista previa de informe'});await overlay.waitFor();
 const print=overlay.getByRole('button',{name:'Imprimir / guardar PDF'});assert.ok(await print.isDisabled());
 await overlay.getByRole('checkbox').check();await print.waitFor();await page.waitForFunction(()=>!document.querySelector('.output-actions button.primary').disabled);
 // Actual browser frame is isolated, printable and populated; intercept only the
 // OS-dependent print dialog to assert the user action reaches window.print().
 const reportFrame=await (await page.waitForSelector('iframe[title="Documento de informe sin scripts"]')).contentFrame();
 assert.ok(reportFrame);await reportFrame.evaluate(()=>{window.print=()=>{window.__qaPrinted=true}});await print.click();assert.equal(await reportFrame.evaluate(()=>window.__qaPrinted),true);
 const htmlDownload=page.waitForEvent('download');await overlay.getByRole('button',{name:'Descargar HTML',exact:true}).click();const html=await htmlDownload;assert.match(html.suggestedFilename(),/\.html$/);const reviewedHtml=await readFile(await html.path(),'utf8');assert.match(reviewedHtml,/Proyecto QA/);assert.match(reviewedHtml,/Content-Security-Policy/);assert.doesNotMatch(reviewedHtml,/<script(?:\s|>)/i);assert.doesNotMatch(reviewedHtml,/<button(?:\s|>)/i);
 await overlay.getByRole('button',{name:'Confirmar revisión y volver'}).click();await frame.waitForFunction(()=>document.getElementById('reviewed').checked);
 await frame.getByRole('button',{name:'Guardar revisión del informe',exact:true}).click();await frame.locator('#modalForm button[type=submit]').click();
 await frame.waitForFunction(()=>!document.getElementById('dialog').open&&!pendingSave(),{},{timeout:30000});
 assert.equal(manifest.snapshot.projects[0].reportHistory.length,1);assert.ok(assets.size>0);
 // Reload the real app and ensure an archived revision can be opened again.
 await page.reload();const fresh=await (await page.waitForSelector('iframe[title="EV Pro Ingeniería original"]')).contentFrame();await fresh.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount,{},{timeout:30000});await fresh.evaluate(()=>openProject(state.projects[0].id,'export'));
 assert.equal(await fresh.evaluate(()=>project().reportHistory.length),1);
 await fresh.getByRole('button',{name:'Descargar copia',exact:true}).click();const save=page.getByRole('dialog',{name:'Guardar archivo'});await save.waitFor();const archivedPromise=page.waitForEvent('download');await save.getByRole('button',{name:'Descargar archivo',exact:true}).click();const archived=await archivedPromise;assert.match(await readFile(await archived.path(),'utf8'),/Proyecto QA/);

 // Test direct print/PDF controls and the downloadable interactive delivery.
 await fresh.locator('#reviewed').check();
 for(const button of ['Imprimir resumen cliente','Guardar PDF']){
  await fresh.getByRole('button',{name:button,exact:true}).click();await overlay.waitFor();
  const printable=await (await page.waitForSelector('iframe[title="Documento de informe sin scripts"]')).contentFrame();
  await printable.evaluate(()=>{window.print=()=>{window.__qaPrinted=true}});
  await overlay.getByRole('button',{name:'Imprimir / guardar PDF'}).click();
  assert.equal(await printable.evaluate(()=>window.__qaPrinted),true);
  await overlay.getByRole('button',{name:'Confirmar revisión y volver'}).click();
  await fresh.waitForFunction(()=>document.getElementById('reviewed').checked);
 }
 async function takeZip(button){
  await fresh.getByRole('button',{name:button,exact:true}).click();
  await save.waitFor();
  const event=page.waitForEvent('download');await save.getByRole('button',{name:'Descargar archivo',exact:true}).click();
  const file=await event;return readFile(await file.path());
 }
 const {inflateRawSync}=await import('node:zlib');
 function zipEntries(bytes){
  const entries=new Map();let eocd=-1;
  for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(bytes.readUInt32LE(p)===0x06054b50){eocd=p;break}
  assert.ok(eocd>=0,'ZIP without central directory');
  let p=bytes.readUInt32LE(eocd+16),count=bytes.readUInt16LE(eocd+10);
  for(let n=0;n<count;n++){
   assert.equal(bytes.readUInt32LE(p),0x02014b50);
   const method=bytes.readUInt16LE(p+10),size=bytes.readUInt32LE(p+20),nameLen=bytes.readUInt16LE(p+28),extra=bytes.readUInt16LE(p+30),comment=bytes.readUInt16LE(p+32),offset=bytes.readUInt32LE(p+42);
   const name=bytes.subarray(p+46,p+46+nameLen).toString('utf8');
   assert.equal(bytes.readUInt32LE(offset),0x04034b50);
   const start=offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28),raw=bytes.subarray(start,start+size);
   assert.ok([0,8].includes(method));entries.set(name,method===8?inflateRawSync(raw):raw);p+=46+nameLen+extra+comment;
  }return entries;
 }
 const delivery=zipEntries(await takeZip('Descargar ZIP'));
 assert.ok(delivery.has('index.html'));assert.ok(delivery.has('Informe_ejecutivo.html'));
 const simulator=[...delivery.keys()].find(n=>n.endsWith('_simulador.html'));assert.ok(simulator);
 const exported=await context.newPage();const exportErrors=[];exported.on('pageerror',e=>exportErrors.push(e.message));
 await exported.route('**/*',r=>r.abort());await exported.setContent(delivery.get(simulator).toString('utf8'));
 await exported.locator('#results').getByRole('heading',{name:/Resultados de simulación/}).waitFor();
 await exported.getByRole('button',{name:'48 h',exact:true}).click();
 await exported.locator('#results').getByRole('heading',{name:/48 h/}).waitFor();
 assert.deepEqual(exportErrors,[]);await exported.close();
 console.log('PASS direct print, save PDF dispatch and actual ZIP with interactive simulator 24/48 hours');

 // Production-style top-level routes: reload the same project tab and navigate back.
 const routed=await context.newPage();const routedCalls=[];
 await routed.route('**/api/studio/v1/engineering/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;routedCalls.push([req.method(),p]);
  if(req.method()==='GET'&&p.endsWith('/manifest'))return route.fulfill({json:{rev:'routing-r1',snapshot:{companies:[{id:'route-c',name:'Expediente rutas QA'}],projects:[{id:'route-p',companyId:'route-c',name:'Proyecto rutas QA',sites:[{id:'route-s',name:'Instalación rutas QA',modules:[],loads:[],materials:[],images:[],files:[]}]}],library:[],templates:[]}}});
  return route.fulfill({status:403,json:{error:'Solo lectura rutas QA'}});
 });
 const routeUrl='http://127.0.0.1:5173/tests/fixtures/studio-parity.html?routing=1';
 await routed.goto(routeUrl+'#/ingenieria/proyectos/route-p/route-s/loads');
 const getRoutedFrame=async()=>{const f=await (await routed.waitForSelector('iframe[title="EV Pro Ingeniería original"]')).contentFrame();await f.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount,{},{timeout:30000});return f};
 let routedFrame=await getRoutedFrame();
 assert.equal(await routedFrame.evaluate(()=>page),'loads');
 await routedFrame.evaluate(()=>sub('simulation'));
 await routed.waitForFunction(()=>location.hash==='#/ingenieria/proyectos/route-p/route-s/simulation');
 await routed.reload();routedFrame=await getRoutedFrame();assert.equal(await routedFrame.evaluate(()=>page),'simulation');
 await routedFrame.evaluate(()=>sub('engineering'));await routed.waitForFunction(()=>location.hash.endsWith('/engineering'));
 await routed.goBack();await routedFrame.waitForFunction(()=>page==='simulation');
 await routedFrame.evaluate(()=>EVContractProject.open('route-p'));await routed.waitForFunction(()=>location.hash==='#/comercial/contracts/route-p');
 await routed.reload();await routed.getByTestId('business-section').waitFor();assert.equal(await routed.getByTestId('business-section').textContent(),'contracts');
 await routed.getByRole('button',{name:'Volver a ingeniería',exact:true}).click();await routed.waitForFunction(()=>location.hash.startsWith('#/ingenieria/'));
 assert.ok(routedCalls.every(([method])=>method==='GET'));await routed.close();
 console.log('PASS top-level routing: deep link, reload, browser back and commercial project');
 // Exercise the actual company ZIP and MessageChannel route, using genuine
 // PDF bytes rendered above by Chromium as the isolated API response.
 pdfAvailable=true;
 await fresh.getByRole('button',{name:'Vista previa de resumen',exact:true}).click();
 await overlay.waitFor();
 const direct=overlay.getByRole('button',{name:'Descargar PDF directo',exact:true});await direct.waitFor();
 await overlay.getByRole('checkbox').check();await page.waitForFunction(()=>[...document.querySelectorAll('.output-actions button')].some(b=>b.textContent==='Descargar PDF directo'&&!b.disabled));
 const directEvent=page.waitForEvent('download');await direct.click();const directFile=await directEvent;
 assert.match(directFile.suggestedFilename(),/\.pdf$/);assert.equal((await readFile(await directFile.path())).subarray(0,5).toString(),'%PDF-');
 await overlay.getByRole('button',{name:'Confirmar revisión y volver'}).click();
 await fresh.waitForFunction(()=>document.getElementById('reviewed').checked);
 await fresh.evaluate(()=>companyExportDialog(state.companies[0].id,'summary'));
 await fresh.locator('input[name=evCompanyProject]').first().check();
 await fresh.locator('input[name=review]').check();
 await fresh.getByRole('button',{name:'Descargar ZIP de empresa',exact:true}).click();
 await save.waitFor();
 const enterpriseEvent=page.waitForEvent('download');
 await save.getByRole('button',{name:'Descargar archivo',exact:true}).click();
 const enterpriseDownload=await enterpriseEvent;
 const enterprise=zipEntries(await readFile(await enterpriseDownload.path()));
 assert.ok(enterprise.has('00_Resumen_General_Empresa.pdf'));
 assert.equal(enterprise.get('00_Resumen_General_Empresa.pdf').subarray(0,5).toString(),'%PDF-');
 const nested=zipEntries(enterprise.get('01_Informes_de_Proyectos.zip'));
 assert.ok([...nested.keys()].some(x=>x.endsWith('/Informe_Actual.pdf')));
 assert.ok([...nested.keys()].some(x=>x.includes('/Historico/')&&x.endsWith('.pdf')));
 for(const [name,bytes] of nested)assert.equal(bytes.subarray(0,5).toString(),'%PDF-',name);
 assert.ok(pdfRequests.length>=3);
 await fresh.waitForFunction(()=>!document.getElementById('dialog').open);
 console.log('PASS corporate ZIP contains PDF summary, PDF per project and PDF historical revision via real parent bridge (mock service)');
 await fresh.evaluate(()=>backupCompany(state.companies[0].id));await save.waitFor();const backupPromise=page.waitForEvent('download');await save.getByRole('button',{name:'Descargar archivo',exact:true}).click();const backup=await backupPromise;assert.equal(JSON.parse(await readFile(await backup.path(),'utf8')).projects.length,1);
 // Actual AES-GCM renderer recovery with a fictional attachment; no private data.
 const recovery=await fresh.evaluate(async()=>{
  const payload={kind:'project',companies:[],projects:[{id:'backup-fixture',companyId:state.companies[0].id,name:'Recuperado QA',sites:[{...emptySite('Sede recuperada'),files:[{name:'QA.txt',data:'data:text/plain;base64,UUE='}]}]}],library:[],templates:[]};
  const password='QA respaldo temporal 2026';
  const encrypted=await encryptBackup(payload,password);
  const decoded=await decryptBackup(encrypted,password);
  let wrong=false,tampered=false;
  try{await decryptBackup(encrypted,'QA contraseña incorrecta')}catch{wrong=true}
  const bad={...encrypted,cipher:(encrypted.cipher[0]==='A'?'B':'A')+encrypted.cipher.slice(1)};
  try{await decryptBackup(bad,password)}catch{tampered=true}
  const original=copy(state),oldAuto=autoSaveEnabled;
  autoSaveEnabled=false;
  let result;
  try{
   importWorkspace(decoded);const added=state.projects.find(p=>p.name==='Recuperado QA');
   result={wrong,tampered,attachment:decoded.projects[0].sites[0].files[0].data,originalPreserved:JSON.stringify(state.projects.find(p=>p.id===original.projects[0].id))===JSON.stringify(original.projects[0]),separate:added?.companyId!==original.companies[0].id,copyId:added?.id!=='backup-fixture',count:state.projects.length===original.projects.length+1};
  }finally{state=original;autoSaveEnabled=oldAuto;touch();await manualSaveNow()}
  return result;
 });
 assert.deepEqual(recovery,{wrong:true,tampered:true,attachment:'data:text/plain;base64,UUE=',originalPreserved:true,separate:true,copyId:true,count:true});
 console.log('PASS encrypted renderer backup: wrong password and tamper rejected, attachment preserved, import as isolated copy');
 // Universal dossier regression: use the actual form, preserve existing records and IDs.
 const original=await fresh.evaluate(()=>({company:state.companies[0].id,project:state.projects[0].id}));
 await fresh.evaluate(()=>nav('companies'));
 await fresh.getByRole('button',{name:'+ Nuevo expediente',exact:true}).click();
 const form=fresh.locator('#modalForm');
 await form.locator('[name=type]').selectOption('Residencial');
 assert.equal(await form.locator('[name=tax]').isVisible(),false);
 assert.equal(await form.locator('[name=tax]').isEnabled(),false);
 await form.locator('[name=type]').selectOption('Empresa estatal');
 assert.equal(await form.locator('[name=tax]').isVisible(),true);
 await form.locator('[name=type]').selectOption('Empresa privada');
 assert.equal(await form.locator('[name=tax]').isEnabled(),true);
 await form.locator('[name=type]').selectOption('Residencial');
 await form.locator('[name=name]').fill('Vivienda QA');
 await form.locator('[name=phone]').fill('55555555');
 await form.getByRole('button',{name:'Guardar expediente',exact:true}).click();
 await fresh.waitForFunction(()=>!document.getElementById('dialog').open);
 const residential=await fresh.evaluate(()=>state.companies.find(c=>c.name==='Vivienda QA'));
 assert.equal(residential.type,'Residencial');assert.equal(residential.tax,'');
 await fresh.getByRole('button',{name:'+ Nuevo proyecto',exact:true}).click();
 assert.equal(await fresh.locator('#modalForm [name=companyId]').inputValue(),residential.id);
 await fresh.locator('#modalForm button[type=submit]').click();
 await fresh.waitForFunction(()=>!document.getElementById('dialog').open&&project()?.companyId===companyId);
 await fresh.evaluate(async()=>{await manualSaveNow()});
 assert.ok(manifest.snapshot.projects.some(p=>p.id===original.project&&p.companyId===original.company));
 assert.ok(manifest.snapshot.projects.some(p=>p.companyId===residential.id));
 await fresh.getByRole('button',{name:'Gestión comercial residencial',exact:true}).click();
 await page.getByTestId('business-section').filter({hasText:'residential'}).waitFor();
 await page.getByRole('button',{name:'Volver a ingeniería',exact:true}).click();
 console.log('PASS universal dossier: adaptive fields, original IDs, associated project and commercial navigation');
 // Destructive operations are exercised only against the synthetic manifest.
 await fresh.evaluate(async()=>{const c={...newCompany(),name:'Eliminación QA'};state.companies.push(c);for(let i=0;i<14;i++)state.projects.push(newProject(c.id,'Eliminar QA '+i,'','Personalizado',['Fotovoltaica'],['Sede QA']));touch();await manualSaveNow();showCompany(c.id)});
 await fresh.getByRole('button',{name:'Seleccionar proyectos',exact:true}).click();
 await fresh.getByRole('button',{name:'Seleccionar todos (14)',exact:true}).click();
 await fresh.getByRole('button',{name:'Eliminar seleccionados (14)',exact:true}).click();
 await fresh.locator('#modalForm').getByRole('button',{name:'Cancelar',exact:true}).click();
 assert.equal(await fresh.evaluate(()=>state.projects.filter(p=>p.companyId===companyId).length),14);
 await fresh.getByRole('button',{name:'Eliminar seleccionados (14)',exact:true}).click();
 await fresh.locator('#modalForm input[name=confirmed]').check();
 await fresh.locator('#modalForm button[type=submit]').click();
 await fresh.waitForFunction(()=>!pendingSave()&&!document.getElementById('dialog').open,{},{timeout:30000});
 assert.equal(await fresh.evaluate(()=>state.projects.filter(p=>p.companyId===companyId).length),0);
 await fresh.evaluate(async()=>{const c=company(companyId);state.projects.push(newProject(c.id,'Eliminar expediente QA','','Personalizado',['Fotovoltaica'],['Sede QA']));touch();await manualSaveNow();render()});
 const deleted=await fresh.evaluate(()=>companyId);
 await fresh.evaluate(()=>deleteCompany(companyId));
 await fresh.locator('#modalForm input[name=confirmed]').check();
 await fresh.locator('#modalForm button[type=submit]').click();
 await fresh.waitForFunction(()=>!pendingSave()&&!document.getElementById('dialog').open,{},{timeout:30000});
 assert.ok(!manifest.snapshot.companies.some(c=>c.id===deleted));
 assert.ok(!manifest.snapshot.projects.some(p=>p.companyId===deleted));
 assert.ok(manifest.snapshot.projects.some(p=>p.id===original.project));
 console.log('PASS confirmed bulk deletion across pages, cancellation, dossier cascade and persisted unrelated project');

 assert.deepEqual(errors,[]);console.log('PASS Chromium: approval, print dispatch, real HTML download, persisted report and company backup; simulated API only');

 const commercialVisual=[];
 const captureCommercial=async(p,name)=>{if(!process.env.EV_VISUAL_EVIDENCE)return;const old=p.viewportSize();try{for(const [width,height] of [[1366,768],[390,844]]){await p.setViewportSize({width,height});const scope=p.getByTestId('commercial-visual-scope');await scope.waitFor();const geometry=await scope.evaluate(el=>{const s=getComputedStyle(el);return {padding:parseFloat(s.paddingLeft),theme:s.getPropertyValue('--ev-ink').trim(),viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,scopeWidth:el.getBoundingClientRect().width}});assert.equal(geometry.padding,width>=640?20:16,JSON.stringify({name,geometry}));assert.equal(geometry.theme,'#18323a',JSON.stringify({name,geometry}));commercialVisual.push({name,width,height,...geometry,horizontalOverflow:geometry.documentWidth>width+2});await p.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/'+width+'x'+height+'-commercial-'+name+'.png',animations:'disabled',fullPage:true});}}finally{if(old)await p.setViewportSize(old);}};
 // Run the actual commercial component against isolated fixtures. Verify every
 // posted body in the same browser used for the engineering tests.
 const commercial=await context.newPage();commercial.on('dialog',d=>d.accept());
 const posts=[],orders=[{id:'order1',project_id:'p1',supplier_id:'supplier1',supplier_name:'Proveedor QA',currency:'USD',reference:'PO-QA',status:'ordered'},{id:'other',project_id:'p2',supplier_id:'supplier1',supplier_name:'Proveedor QA',currency:'EUR',reference:'Otro pedido',status:'ordered'}];
 await commercial.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  const reply=json=>route.fulfill({status:200,json});
  if(req.method()==='POST'){posts.push({path,body:req.postDataJSON()});return reply({ok:true})}
  if(path==='/api/warehouse/items')return reply({items:[{id:'item1',name:'Panel QA',unit:'unit'}],next:null});
  if(path==='/api/warehouse/procurement/suppliers')return reply({suppliers:[{id:'supplier1',name:'Proveedor QA',active:1}],next:null});
  if(path==='/api/warehouse/procurement/orders')return reply({orders,next:null});
  if(path==='/api/warehouse/procurement/orders/order1')return reply({order:orders[0],lines:[{id:'line1',name:'Panel QA',unit:'unit',outstanding_milli:2000,received_milli:1000}]});
  if(path==='/api/business-finance/payables')return reply({payables:[{id:'pay1',project_id:'p1',supplier_name:'Proveedor QA',document_reference:'Factura QA',currency:'USD',outstanding_minor:5000},{id:'pay2',project_id:'p2',supplier_name:'Otro proveedor',currency:'EUR',outstanding_minor:9000},{id:'paid',project_id:'p1',supplier_name:'Pagado',currency:'USD',outstanding_minor:0}],next:null});
  return route.fulfill({status:404,json:{error:'Ruta QA no encontrada'}});
 });
 const go=mode=>commercial.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?commercial='+mode);
 const field=name=>commercial.locator('[name="'+name+'"]');
 const submit=async()=>{await commercial.getByRole('button',{name:'Confirmar registro',exact:true}).click();await commercial.getByText('Operación confirmada por el servidor.',{exact:true}).waitFor()};
 await go('inventory');await commercial.getByRole('button',{name:'Registrar movimiento',exact:true}).click();await field('kind').waitFor();await captureCommercial(commercial,'warehouse-movement');
 assert.equal(await field('projectId').count(),0);await field('kind').selectOption('issue');assert.ok(await field('workId').isVisible());await field('kind').selectOption('receive');assert.equal(await field('workId').count(),0);
 await field('itemId').selectOption('item1');await field('quantity').fill('2.5');await field('reference').fill('Entrada QA');await submit();
 assert.equal(posts.at(-1).body.quantityMilli,2500);assert.equal(posts.at(-1).body.projectId,null);assert.equal(posts.at(-1).body.workId,null);
 await go('orders');await commercial.getByRole('button',{name:'Gestionar pedido y recepción',exact:true}).click();await commercial.locator('select').filter({has:commercial.locator('option[value="order1"]')}).selectOption('order1');await field('decision').waitFor();await captureCommercial(commercial,'purchase-receipt');
 assert.deepEqual(await field('decision').locator('option').evaluateAll(o=>o.map(x=>x.value)),['','receive']);
 await field('lineId').selectOption('line1');await field('quantity').fill('2');await field('reference').fill('Recepción QA');await submit();assert.equal(posts.at(-1).path,'/api/warehouse/procurement/receipts');assert.equal(posts.at(-1).body.quantityMilli,2000);
 await go('finance');await commercial.getByRole('button',{name:'Registrar obligación documentada',exact:true}).click();await field('purchaseOrderId').waitFor();await captureCommercial(commercial,'obligation');
 assert.deepEqual(await field('purchaseOrderId').locator('option').evaluateAll(o=>o.map(x=>x.value)),['','order1']);await field('purchaseOrderId').selectOption('order1');assert.equal(await field('currency').count(),0);assert.equal(await field('supplierId').count(),0);
 await field('amount').fill('40.50');await field('reference').fill('Factura QA');await field('date').fill('2025-01-01');await field('evidence').fill('Evidencia ficticia de una factura QA');await submit();assert.deepEqual({supplier:posts.at(-1).body.supplierId,currency:posts.at(-1).body.currency,order:posts.at(-1).body.purchaseOrderId,amount:posts.at(-1).body.amountMinor},{supplier:'supplier1',currency:'USD',order:'order1',amount:4050});
 await commercial.getByRole('button',{name:'Registrar pago a proveedor',exact:true}).click();await field('obligationId').waitFor();assert.deepEqual(await field('obligationId').locator('option').evaluateAll(o=>o.map(x=>x.value)),['','pay1']);
 await field('obligationId').selectOption('pay1');await field('amount').fill('51');await field('reference').fill('Pago QA');await field('date').fill('2025-01-01');await field('evidence').fill('Evidencia ficticia de pago QA');await commercial.getByRole('button',{name:'Confirmar registro',exact:true}).click();await commercial.getByText('El pago supera el saldo pendiente.',{exact:true}).waitFor();assert.equal(posts.length,3);await captureCommercial(commercial,'payment-error');
 await field('amount').fill('25');await submit();assert.equal(posts.at(-1).body.obligationId,'pay1');assert.equal(posts.at(-1).body.amountMinor,2500);
 console.log('PASS commercial browser: stock receipt, procurement receipt, project obligation and payment, invalid overpayment rejected');
 // Verify the real commercial component, not merely navigation to a placeholder.
 const residentialPage=await context.newPage();residentialPage.on('dialog',d=>d.accept());
 let link=null,linkAttempts=0,created=0,registered=0;
 await residentialPage.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method();
  const reply=(json,status=200)=>route.fulfill({status,json});
  if(p==='/api/studio/v1/engineering/manifest')return reply({snapshot:{companies:[{id:'c1',type:'Residencial',name:'Vivienda QA',phone:'55555555'}],projects:[{id:'p1',companyId:'c1',name:'Solar QA',objective:'Respaldo de vivienda'}]},rev:'qa'});
  if(p==='/api/quotes/residential/project/p1')return link?reply({request_id:link,customer_type:'persona',status:'pending'}):reply({error:'Sin vínculo'},404);
  if(p==='/api/quotes/residential/requests/r1')return reply({revision:1,request:{status:'pending'},survey:{mode:'partial',lines:[{kind:'material',name:'Panel QA',unit:'unit',required_milli:8000,client_milli:5000,warehouse_milli:2000}]}});
  if(p==='/api/warehouse/procurement/shortages/p1')return reply({requirements:[{item_id:'item1',name:'Panel QA',unit:'unit',required_milli:3000,reserved_milli:1000,uncovered_milli:2000,shared_available_milli:1000,ordered_not_received_milli:1000}],next:null});
  if(p==='/api/warehouse/items')return reply({items:[{id:'item1',name:'Panel QA',unit:'unit',available_milli:1000}],next:null});

  if(p==='/api/admin-customers/requests'&&method==='GET'){assert.equal(url.searchParams.get('customer_type'),'persona');return reply({requests:[{id:'r1',title:'Solicitud original QA',customer_type:'persona',status:'pending',customer_name:'Vivienda QA'}],total:1})}
  if(p==='/api/admin-customers/requests'&&method==='POST'){created++;return reply({id:'unexpected'},201)}
  if(p==='/api/studio/v1/projects'&&method==='POST'){registered++;assert.equal(request.postDataJSON().id,'p1');return reply({id:'p1'},registered===1?201:409)}
  if(p==='/api/quotes/residential/project/p1/link'&&method==='POST'){linkAttempts++;assert.equal(request.postDataJSON().requestId,'r1');if(linkAttempts===1)return reply({error:'Fallo temporal QA'},503);link='r1';return reply({link:{request_id:link,project_id:'p1'}},201)}
  return reply({error:'Ruta de expediente QA no simulada'},404);
 });
 const residentialUrl='http://127.0.0.1:5173/tests/fixtures/studio-parity.html?commercial=residential';
 await residentialPage.goto(residentialUrl);
 await residentialPage.getByRole('button',{name:'Vincular solicitud',exact:true}).click();
 await residentialPage.getByRole('button',{name:'Reintentar vinculación de la misma solicitud',exact:true}).waitFor();
 assert.ok(await residentialPage.getByRole('button',{name:'+ Nueva solicitud para este proyecto',exact:true}).isDisabled());
 await residentialPage.getByRole('button',{name:'Reintentar vinculación de la misma solicitud',exact:true}).click();
 await residentialPage.getByRole('button',{name:'Abrir expediente comercial original',exact:true}).waitFor({state:'attached'});
 assert.equal(created,0);assert.equal(linkAttempts,2);
 await residentialPage.reload();
 await residentialPage.getByRole('button',{name:'Abrir expediente comercial original',exact:true}).waitFor();
 assert.equal(await residentialPage.getByRole('button',{name:'Vincular solicitud',exact:true}).count(),0);
 assert.ok(await residentialPage.getByRole('button',{name:'+ Nueva solicitud para este proyecto',exact:true}).isDisabled());
 await residentialPage.getByText('Materiales y disponibilidad del proyecto',{exact:true}).waitFor();
 await residentialPage.getByText('Necesidad: 3 · Reservado: 1 · Faltante: 2',{exact:true}).waitFor();
 await residentialPage.getByRole('button',{name:'Gestionar reserva y materiales',exact:true}).click();
 await residentialPage.locator('select[name=kind]').waitFor();await captureCommercial(residentialPage,'residential-reservation');
 assert.equal(await residentialPage.locator('select[name=kind]').inputValue(),'reserve');
 assert.equal(await residentialPage.locator('select[name=kind] option[value=receive]').count(),0);
 assert.equal(await residentialPage.locator('input[name=projectId]').inputValue(),'p1');
 assert.match(await residentialPage.locator('select[name=itemId] option[value=item1]').textContent(),/Libre: 1/);
 console.log('PASS residential material browser: forecasts separated from actual requirements and fixed project reservation');
 console.log('PASS residential commercial browser: original request, retry without duplication, persistent link');
 // Commercial output from the actual Svelte components; no private credentials or production data.
 const docPage=await context.newPage();
 const qaItems=Array.from({length:60},(_,i)=>({description:'Material y servicio QA '+(i+1)+' · referencia técnica de prueba',quantity:2,unit_price_usd_cents:1000,line_total_usd_cents:2000}));
 const qaQuote={id:'q1',request_id:'r1',title:'Instalación QA',request_title:'Instalación QA',customer_name:'Cliente ficticio QA',version_no:1,total_cents:120000,subtotal_cents:120000,taxes_cents:0,freight_cents:0,discount_cents:0,items:qaItems};
 const terms=Object.fromEntries(['subject','supplier','customer','site','scope','schedule','obligations','changes','delivery','warranty','payment'].map(k=>[k,'Texto de prueba QA para '+k+'. '.repeat(4)]));terms.document_date='2026-01-01';
 let delivered=false;
 await docPage.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/quotes/contracts/q1')return route.fulfill({json:{quote:qaQuote,draft:{reference:'CTR-QA',revision:1,created_at:'2026-01-01',terms},today:'2026-01-01'}});
  if(path==='/api/quotes/contracts/execution/delivery/q1')return route.fulfill({json:{context:{customer_name:'Cliente ficticio QA',contract_reference:'CTR-QA',work_reference:'OT-QA',scope:'Instalación y comprobaciones de prueba QA',warranty_terms:'Garantía ficticia para la prueba visual'},checks:{completed:1,pending:0,outstanding:0},delivery:delivered?{reference:'ENT-QA',customer_name:'Cliente ficticio QA',delivered_on:'2026-01-01',summary:'Instalación y comprobaciones de prueba QA',warranty_terms:'Garantía ficticia para la prueba visual',warranty_end:'2027-01-01',sha256:'a'.repeat(64)}:null}});
  return route.fulfill({status:404,json:{error:'Ruta QA no simulada'}});
 });
 const docUrl='http://127.0.0.1:5173/tests/fixtures/studio-parity.html?commercial=';
 const rendered=await context.newPage();await rendered.route('**/*',r=>r.abort());
 const evidence=async(name,html)=>{
  assert.match(html,/class="ev-doc-header"/);assert.match(html,/class="ev-doc-logo"/);
  await rendered.setViewportSize({width:794,height:1123});await rendered.emulateMedia({media:'print'});await rendered.setContent(html);
  const geometry=await rendered.locator('.ev-doc-header').evaluate(h=>{const logo=h.querySelector('.ev-doc-logo').getBoundingClientRect(),r=h.getBoundingClientRect();return {logo:logo.width,inside:logo.left>=r.left&&logo.right<=r.right}});
  assert.ok(geometry.inside&&geometry.logo>=40&&geometry.logo<=50,JSON.stringify(geometry));
  if(name==='commercial-offer'){const gaps=await rendered.locator('dl.terms dt').evaluateAll(nodes=>nodes.map(el=>{const range=document.createRange();range.selectNodeContents(el);return el.nextElementSibling.getBoundingClientRect().left-range.getBoundingClientRect().right}));assert.ok(gaps.length===7&&gaps.every(g=>g>=5),JSON.stringify(gaps));}
  if(name==='commercial-contract'||name==='commercial-offer')assert.equal(await rendered.locator('tbody tr').count(),60);
  const bytes=await rendered.pdf({printBackground:true,preferCSSPageSize:true});assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.length>1000);
  if(process.env.EV_VISUAL_EVIDENCE)await writeFile(process.env.EV_VISUAL_EVIDENCE+'/'+name+'.pdf',bytes);
 };
 const readDownload=async(name)=>{const d=docPage.waitForEvent('download');await docPage.getByRole('button',{name,exact:true}).click();return readFile(await (await d).path(),'utf8')};
 await docPage.goto(docUrl+'document-contract');
 await docPage.getByRole('button',{name:'Descargar HTML imprimible',exact:true}).waitFor();await captureCommercial(docPage,'contract');
 await evidence('commercial-contract',await readDownload('Descargar HTML imprimible'));
 await docPage.goto(docUrl+'document-offer');await evidence('commercial-offer',await readDownload('Oferta QA'));
 const interceptPrint=()=>docPage.evaluate(()=>{window.__qaPrinted='';window.open=()=>({document:{open(){},write(html){window.__qaPrinted=html},close(){}},focus(){},print(){},opener:null})});
 await docPage.goto(docUrl+'document-delivery');await docPage.getByRole('button',{name:'Entrega y garantía',exact:true}).click();
 await docPage.getByLabel('Fecha de entrega',{exact:true}).fill('2026-01-01');await captureCommercial(docPage,'delivery');await interceptPrint();
 await docPage.getByRole('button',{name:'Imprimir / guardar acta como PDF',exact:true}).click();await evidence('commercial-delivery',await docPage.evaluate(()=>window.__qaPrinted));
 delivered=true;await docPage.reload();await docPage.getByRole('button',{name:'Entrega y garantía',exact:true}).click();await docPage.getByRole('button',{name:'Imprimir / guardar garantía como PDF',exact:true}).waitFor();await captureCommercial(docPage,'warranty');await interceptPrint();
 await docPage.getByRole('button',{name:'Imprimir / guardar garantía como PDF',exact:true}).click();await evidence('commercial-warranty',await docPage.evaluate(()=>window.__qaPrinted));
 if(process.env.EV_VISUAL_EVIDENCE)await writeFile(process.env.EV_VISUAL_EVIDENCE+'/commercial-visual-coverage.json',JSON.stringify(commercialVisual,null,2));
 console.log('PASS real commercial document rendering: 60-line contract and offer, delivery, warranty; PDF evidence requires visual review');
 await rendered.close();await docPage.close();
 // Guided contract flow in the actual component: new model, sequential fields,
 // review, PDF, visible messaging before PDF and acceptance without leaving.
 const flow=await context.newPage();flow.on('dialog',d=>d.accept());
 const simple={id:'simplificado-v1',title:'Contrato de suministro e instalación',digest:'qa-model-digest',sections:[{number:1,title:'Objeto',paragraphs:['Texto contractual QA']}],annexes:['Acta QA']};
 let draft=null,approved=null,decision=null,flowPdfCalls=0,flowReads=0,scopeRevoked=false,scopeReads=0,scopeSigned=null;
 await flow.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method(),reply=(json,status=200)=>route.fulfill({json,status});
  if(path==='/api/quotes/contracts/q1'&&method==='GET'){flowReads++;return reply({quote:{...qaQuote,customer_type:'persona',customer_decision:decision},draft,approved,today:'2026-01-01',model_catalog:{allowed:[simple.id],models:[simple]}})}
  if(path==='/api/quotes/contracts/q1'&&method==='POST'){const b=req.postDataJSON();assert.equal(b.template_id,simple.id);assert.equal(b.template_sha256,simple.digest);draft={reference:b.reference,revision:1,edit_token:'qa-edit',created_at:'2026-01-01',terms:b};return reply({draft},201)}
  if(path==='/api/quotes/contracts/q1/approve'){assert.equal(req.postDataJSON().reviewed,true);approved={revision:1};return reply({approved},201)}
  if(path==='/api/admin-customers/requests')return reply({requests:[]});
  if(path==='/api/quotes/contracts/q1/delivery-capability'){scopeReads++;assert.deepEqual(Object.fromEntries(new URL(req.url()).searchParams),{dossier:'c1',generation:'g1',revision:'r1',project:'p1'});return scopeRevoked?reply({error:'Revisión revocada QA'},409):reply({can_deliver:true,quote_id:'q1',request_id:'r1',reference:draft.reference,revision:draft.revision,edit_token:draft.edit_token})}
  if(path==='/api/quotes/contracts/q1/signed'&&method==='POST'){assert.deepEqual(Object.fromEntries(new URL(req.url()).searchParams),{dossier:'c1',generation:'g1',revision:'r1',project:'p1'});scopeSigned=req.postDataJSON();assert.equal(scopeSigned.revision,1);return reply({signed:{revision:1}},201)}
  if(path==='/api/studio/v1/engineering/pdf'&&method==='POST'){flowPdfCalls++;return reply({pdf:Buffer.from('%PDF-1.4\nQA').toString('base64')})}
  if(path==='/api/quotes/q1/customer-decision'){assert.equal(req.postDataJSON().decision,'accept');decision='accept';return reply({decision})}
  return reply({error:'Ruta no simulada'},404);
 });
 await flow.goto(docUrl+'document-contract');
 await flow.getByTestId('contract-flow-release').waitFor();
 assert.ok(await flow.getByRole('button',{name:'WhatsApp',exact:true}).isDisabled());
 const next=()=>flow.getByRole('button',{name:'Continuar →',exact:true}).click();
 await next();
 await flow.getByLabel('Identificación legal de Bonaire',{exact:false}).fill('Bonaire QA');
 await flow.getByLabel('Lugar de ejecución',{exact:false}).fill('Dirección QA');
 await next();
 for(const label of ['Alcance y exclusiones','Plazos y programación','Obligaciones de las partes','Cambios, cancelaciones e incumplimientos','Entrega y conformidad'])await flow.getByLabel(label,{exact:false}).fill('Condiciones de prueba QA');
 await next();
 for(const label of ['Garantías y limitaciones','Condiciones y conformidad de pago'])await flow.getByLabel(label,{exact:false}).fill('Condiciones de prueba QA');
 await next();
 for(const label of ['Equipos aportados por el cliente','Condiciones técnicas y seguridad','Garantía de equipos por marca','Avisos al prestador','Avisos al cliente','Garantía de instalación y montaje','Garantía de revisión'])await flow.getByLabel(label,{exact:false}).fill('Condiciones de prueba QA');
 await flow.getByRole('button',{name:'Guardar borrador y revisar →',exact:true}).click();
 await flow.getByLabel('Nota de revisión administrativa/jurídica',{exact:false}).fill('Revisión de las condiciones de prueba QA');
 await flow.getByLabel('Confirmo que esta versión ha sido revisada',{exact:false}).check();
 await flow.getByRole('button',{name:'Aprobar para firma',exact:true}).click();
 const wa=flow.getByRole('button',{name:'Guardar PDF y abrir WhatsApp',exact:true});
 await wa.waitFor();assert.ok(await wa.isDisabled());
 const readsBeforePhone=flowReads;
 const phone=flow.getByLabel('Teléfono del cliente (código de país)',{exact:true});
 await phone.fill('+5355551234');
 await flow.getByRole('button',{name:'Generar contrato PDF',exact:true}).click();
 await flow.getByLabel('Revisé este PDF aprobado',{exact:false}).check();assert.equal(flowPdfCalls,1);
 await flow.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Guardar PDF y abrir WhatsApp'&&!b.disabled),{},{timeout:10000}).catch(async e=>{throw Error('WhatsApp no habilitado: '+JSON.stringify(await flow.evaluate(()=>({phone:document.querySelector('input[type=tel]')?.value,checks:Array.from(document.querySelectorAll('input[type=checkbox]')).map(x=>({checked:x.checked,label:x.parentElement?.textContent?.trim()})),status:Array.from(document.querySelectorAll('[role=status],[role=alert]')).map(x=>x.textContent)}))),{cause:e})});
 assert.ok(await wa.isEnabled());assert.ok(await flow.getByRole('button',{name:'Guardar PDF y abrir Telegram',exact:true}).isEnabled());
 assert.equal(await phone.inputValue(),'+5355551234');assert.equal(flowReads,readsBeforePhone,'Editing recipient and generating PDF must not reload contract');
 // Exercise both real click handlers without contacting third-party services.
 await flow.evaluate(()=>{window.__qaChatUrls=[];window.open=(url)=>{window.__qaChatUrls.push(String(url));return null}});
 for(const [button,url] of [[wa,'https://wa.me/5355551234'],[flow.getByRole('button',{name:'Guardar PDF y abrir Telegram',exact:true}),'https://t.me/+5355551234']]){
  const downloaded=flow.waitForEvent('download');await button.click();assert.match((await downloaded).suggestedFilename(),/\.pdf$/);
  assert.equal(await flow.evaluate(()=>window.__qaChatUrls.at(-1)),url);
 }
 const downloaded=flow.waitForEvent('download');await flow.getByRole('button',{name:'Guardar PDF',exact:true}).click();assert.match((await downloaded).suggestedFilename(),/\.pdf$/);
 await flow.getByLabel('Evidencia de aceptación real',{exact:false}).fill('Mensaje real documentado de prueba QA');
 await flow.getByRole('button',{name:'Registrar aceptación documentada',exact:true}).click();
 await flow.getByRole('button',{name:'Registrar copia firmada',exact:true}).waitFor();
 await flow.reload();await flow.getByRole('button',{name:'Registrar copia firmada',exact:true}).waitFor();
 await flow.goto(docUrl+'document-contract&scoped=1');await flow.getByText('Revisión interna finalizada.',{exact:false}).waitFor();assert.equal(await flow.getByRole('button',{name:'Generar contrato PDF',exact:true}).count(),0);
 await flow.goto(docUrl+'document-contract&scoped=1&delivery=1');await flow.getByRole('button',{name:'Generar contrato PDF',exact:true}).waitFor();
 const beforeScopedPdf=flowPdfCalls;scopeRevoked=true;await flow.getByRole('button',{name:'Generar contrato PDF',exact:true}).click();await flow.getByText('Revisión revocada QA',{exact:false}).waitFor();assert.equal(flowPdfCalls,beforeScopedPdf);
 scopeRevoked=false;await flow.getByRole('button',{name:'Generar contrato PDF',exact:true}).click();await flow.getByRole('button',{name:'Guardar PDF',exact:true}).waitFor();assert.equal(flowPdfCalls,beforeScopedPdf+1);assert.equal(scopeReads,3);
 scopeRevoked=true;await flow.getByRole('button',{name:'Guardar PDF',exact:true}).click();await flow.getByText('Revisión revocada QA',{exact:false}).waitFor();assert.equal(scopeReads,4);
 scopeRevoked=false;const scopeDownload=flow.waitForEvent('download');await flow.getByRole('button',{name:'Guardar PDF',exact:true}).click();assert.match((await scopeDownload).suggestedFilename(),/\.pdf$/);assert.equal(scopeReads,5);
 await flow.getByLabel('Fecha de firma',{exact:true}).fill('2026-01-01');await flow.getByLabel('Evidencia y comprobación',{exact:true}).fill('Firma documental de prueba QA');await flow.getByLabel('Documento PDF firmado',{exact:true}).setInputFiles({name:'firmado-qa.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nQA firmado')});await flow.getByLabel('Revisé la identidad, ambas firmas',{exact:false}).check();await flow.getByRole('button',{name:'Registrar copia firmada',exact:true}).click();await flow.getByText('Copia firmada registrada con huella SHA-256.',{exact:false}).waitFor();assert.equal(scopeSigned.revision,1);
 await flow.close();console.log('PASS guided contract flow: legacy and scoped delivery, revoked proof, confirmed PDF and exact signed revision');

 // Budget editor must center in the real viewport, start a fresh version empty,
 // preserve prior versions, and import only explicitly checked materials.
 const quotePage=await context.newPage();quotePage.on('dialog',d=>d.accept());
 const oldQuote={...qaQuote,items:[{description:'Partida anterior QA',quantity:2,unit_price_usd_cents:1000,line_total_usd_cents:2000}],status:'approved_internal',created_by_email:'qa@example.invalid',created_at:'2026-01-01',updated_at:'2026-01-01',currency:'USD',valid_until:'2026-12-31',internal_notes:'PRIVATE-ZIP-QA'};
 let quoteSaved=null;
 await quotePage.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  if(p==='/api/quotes/requests/r1'&&req.method()==='GET')return route.fulfill({json:{versions:[oldQuote],decisions_available:true}});
  if(p==='/api/quotes/requests/r1/versions'&&req.method()==='POST'){quoteSaved=req.postDataJSON();return route.fulfill({status:201,json:{version_no:2}})}
  if(p==='/api/quotes/contracts/q1')return route.fulfill({json:{today:'2026-01-01',quote:{...oldQuote,customer_decision:null}}});
  if(p==='/api/quotes/tariffs')return route.fulfill({json:{tariffs:[],next:null}});
  return route.fulfill({status:404,json:{error:'Ruta de prueba no simulada'}});
 });
 await quotePage.goto(docUrl+'quote-editor');
 const zipDownload=quotePage.waitForEvent('download');await quotePage.getByRole('button',{name:'Descargar ZIP comercial aprobado',exact:true}).click();
 const approvedZip=await zipDownload;assert.match(approvedZip.suggestedFilename(),/\.zip$/);const zipBytes=await readFile(await approvedZip.path());assert.equal(zipBytes.readUInt32LE(0),0x04034b50);assert.ok(zipBytes.includes(Buffer.from('presupuesto.html')));assert.ok(zipBytes.includes(Buffer.from('Partida anterior QA')));assert.ok(!zipBytes.includes(Buffer.from('PRIVATE-ZIP-QA')));
 await quotePage.getByRole('button',{name:'+ Nuevo presupuesto',exact:true}).click();
 const quoteDialog=quotePage.getByRole('dialog',{name:'Borrador interno de cotización'});
 await quoteDialog.waitFor();
 for(const size of [{width:1366,height:768},{width:390,height:844}]){
  await quotePage.setViewportSize(size);
  const geometry=await quoteDialog.evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:innerWidth-r.right,top:r.top,bottom:innerHeight-r.bottom,modal:e.matches(':modal')}});
  assert.ok(geometry.modal&&Math.abs(geometry.left-geometry.right)<3&&Math.abs(geometry.top-geometry.bottom)<3&&geometry.left>=0&&geometry.top>=0,JSON.stringify(geometry));
 }
 await quotePage.setViewportSize({width:1366,height:768});
 assert.equal(await quoteDialog.getByLabel('Descripción',{exact:true}).count(),0);
 await quoteDialog.getByRole('button',{name:'Usar partidas de versión anterior',exact:true}).click();
 assert.equal(await quoteDialog.getByLabel('Descripción',{exact:true}).inputValue(),'Partida anterior QA');
 await quoteDialog.getByRole('button',{name:'Vaciar partidas',exact:true}).click();
 await quoteDialog.getByRole('button',{name:/Traer del inventario del proyecto/}).click();
 assert.ok(await quoteDialog.getByRole('checkbox',{name:/Cantidad pendiente QA/}).isDisabled());
 await quoteDialog.getByRole('checkbox',{name:/Panel seleccionado QA/}).check();
 await quoteDialog.getByRole('button',{name:'Añadir 1 seleccionadas',exact:true}).click();
 assert.equal(await quoteDialog.getByLabel('Descripción',{exact:true}).count(),1);
 assert.equal(await quoteDialog.getByLabel('Descripción',{exact:true}).inputValue(),'Panel seleccionado QA');
 assert.equal(await quoteDialog.getByLabel('Cantidad',{exact:true}).inputValue(),'3');
 assert.equal(await quoteDialog.getByLabel('Precio unitario USD',{exact:true}).inputValue(),'');
 await quoteDialog.getByLabel('Precio unitario USD',{exact:true}).fill('100');
 await quoteDialog.getByRole('button',{name:'Guardar borrador del presupuesto',exact:true}).click();
 await quoteDialog.waitFor({state:'hidden'});assert.equal(quoteSaved.items.length,1);assert.equal(quoteSaved.items[0].unit_price_usd_cents,10000);assert.equal(quoteSaved.expected_latest_id,'q1');
 await quotePage.close();console.log('PASS budget editor: centered desktop/mobile, fresh empty quote, explicit previous version, selected inventory and manually confirmed sale price');
 // Full StudioEntrance; intercept all requests using fictional accounts.
 const entrancePage=await context.newPage();let identity='worker',catalogState='success',sessionDenied=false,projectAccess=true,sectionAccess=true,saveAccess=true;let entranceCalls=[];
 await entrancePage.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;entranceCalls.push({method:req.method(),path});
  const reply=(json,status=200)=>route.fulfill({status,json});
  if(path.endsWith('/projects/assigned-qa/sections/task-qa')&&req.method()==='PUT')return saveAccess?reply({revision:2}):reply({error:'Permiso retirado QA'},403);
  if(req.method()!=='GET')return reply({error:'Escritura no autorizada en QA'},405);
  if(path.endsWith('/studio/v1/me'))return sessionDenied?reply({error:'Acceso denegado QA'},403):reply({user:{email:'personal@example.invalid',role:identity}});
  if(path.endsWith('/studio/v1/projects'))return reply({projects:projectAccess?[{id:'assigned-qa',name:'Expediente asignado QA'}]:[],next:null});
  if(path.endsWith('/projects/assigned-qa/sections'))return sectionAccess?reply({sections:[{section_id:'task-qa',audience:'technical',revision:1},{section_id:'task-other',audience:'technical',revision:1}]}):reply({error:'Permiso retirado QA'},403);
  if(path.endsWith('/projects/assigned-qa/sections/task-qa')||path.endsWith('/projects/assigned-qa/sections/task-other'))return sectionAccess?reply({section_id:path.split('/').at(-1),revision:1,body:{title:'Tarea privada de prueba QA',status:'pending',dueDate:''}}):reply({error:'Permiso retirado QA'},403);
  if(path.endsWith('/studio/v1/catalog'))return catalogState==='error'?reply({error:'Catálogo temporalmente no disponible QA'},503):reply({products:catalogState==='empty'?[]:[{id:'catalog-qa',name:'Panel QA visible',brand:'QA',model:'PV',publishedStock:2}],hasMore:false});
  return reply({error:'Ruta no simulada QA'},404);
 });
 const enter=section=>entrancePage.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?entrance=1'+(section?'&section='+section:''));
 const captureEntrance=async name=>{if(!process.env.EV_VISUAL_EVIDENCE)return;const old=entrancePage.viewportSize();try{for(const [width,height] of [[1366,768],[390,844]]){await entrancePage.setViewportSize({width,height});await entrancePage.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/'+width+'x'+height+'-entrance-'+name+'.png',animations:'disabled',fullPage:true});}}finally{if(old)await entrancePage.setViewportSize(old);}};
 for(const restricted of ['inventory','finance','team','backup','publication','contracts','residential','catalog']){entranceCalls=[];await enter(restricted);await entrancePage.getByText('Acceso de administrador requerido.',{exact:true}).waitFor();assert.deepEqual(entranceCalls.map(c=>c.path),['/api/studio/v1/me']);assert.equal(await entrancePage.locator('iframe').count(),0);if(restricted==='inventory')await captureEntrance('worker-denied');}
 entranceCalls=[];await enter('');await entrancePage.getByText('Expediente asignado QA',{exact:true}).waitFor();await entrancePage.getByText('Panel QA visible',{exact:true}).waitFor();
 assert.equal(await entrancePage.locator('iframe').count(),0);assert.equal(await entrancePage.getByRole('button',{name:'Vincular expediente',exact:true}).count(),0);assert.ok(entranceCalls.every(c=>['/api/studio/v1/me','/api/studio/v1/projects','/api/studio/v1/catalog'].includes(c.path)));await captureEntrance('worker-assigned');
 await entrancePage.getByRole('button',{name:'Abrir secciones del proyecto',exact:true}).click();await entrancePage.getByRole('button',{name:'task-qa · rev. 1',exact:true}).click();await entrancePage.getByLabel('Tarea',{exact:true}).waitFor();assert.equal(await entrancePage.getByLabel('Tarea',{exact:true}).inputValue(),'Tarea privada de prueba QA');await captureEntrance('worker-task');
 sectionAccess=false;await entrancePage.getByRole('button',{name:'task-other · rev. 1',exact:true}).click();await entrancePage.getByText('El acceso a estas secciones ya no está autorizado.',{exact:false}).waitFor();assert.equal(await entrancePage.getByLabel('Tarea',{exact:true}).count(),0);await captureEntrance('worker-section-revoked');
 sectionAccess=true;await entrancePage.getByRole('button',{name:'Actualizar secciones',exact:true}).click();await entrancePage.getByRole('button',{name:'task-qa · rev. 1',exact:true}).click();await entrancePage.getByLabel('Tarea',{exact:true}).fill('Cambio ficticio QA');saveAccess=false;await entrancePage.getByRole('button',{name:'Guardar tarea',exact:true}).click();await entrancePage.getByText('El acceso a estas secciones ya no está autorizado.',{exact:false}).waitFor();assert.equal(await entrancePage.getByLabel('Tarea',{exact:true}).count(),0);await captureEntrance('worker-write-revoked');
 projectAccess=false;await entrancePage.getByRole('button',{name:'Actualizar proyectos asignados',exact:true}).click();await entrancePage.getByText('No hay expedientes vinculados a colaboración.',{exact:false}).waitFor();assert.equal(await entrancePage.getByRole('region',{name:'Proyecto EV Pro Studio'}).count(),0);await captureEntrance('worker-assignment-removed');projectAccess=true;
 identity='admin';entranceCalls=[];await enter('catalog');await entrancePage.getByText('Panel QA visible',{exact:true}).waitFor();await captureEntrance('admin-catalog');
 catalogState='error';await entrancePage.getByRole('button',{name:'Buscar',exact:true}).click();await entrancePage.getByText('Catálogo temporalmente no disponible QA',{exact:true}).waitFor();assert.equal(await entrancePage.getByText('Panel QA visible',{exact:true}).count(),0);await captureEntrance('catalog-error');
 catalogState='empty';await entrancePage.getByRole('button',{name:'Buscar',exact:true}).click();await entrancePage.getByText('No hay productos activos publicados en el catálogo de Bonaire.',{exact:true}).waitFor();await captureEntrance('catalog-empty');
 sessionDenied=true;entranceCalls=[];await enter('finance');await entrancePage.getByText('Tu cuenta no tiene acceso a Studio.',{exact:true}).waitFor();assert.deepEqual(entranceCalls.map(c=>c.path),['/api/studio/v1/me']);await captureEntrance('session-denied');
 await entrancePage.close();console.log('PASS StudioEntrance real: worker limited to assigned projects, hosted admin module denied before queries, catalogue error clears stale products, empty and session denied states');

 // Read-only startup directory must not download private attachment contents.
 const directory=await context.newPage();const directoryCalls=[];await directory.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;directoryCalls.push(path);return route.fulfill({status:200,json:{rev:'qa-directory',snapshot:{companies:Array.from({length:125},(_,i)=>({id:'c'+i,name:'Expediente índice '+i})),projects:[{id:'p1',name:'Proyecto índice QA',companyId:'c124',files:[{__evAsset:'a'.repeat(64)}]}]}}})});await directory.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?directory=1');await directory.getByText('125 expedientes · 1–50',{exact:true}).waitFor();assert.equal(await directory.getByRole('button',{name:'Consultar proyectos',exact:true}).count(),50);await directory.getByLabel('Buscar expediente',{exact:true}).fill('Proyecto índice QA');await directory.getByRole('button',{name:'Buscar',exact:true}).click();await directory.getByText('1 expedientes · 1–1',{exact:true}).waitFor();await directory.getByRole('button',{name:'Consultar proyectos',exact:true}).click();await directory.getByText('Proyecto índice QA · Sin estado',{exact:true}).waitFor();assert.deepEqual(directoryCalls,['/api/studio/v1/engineering/manifest']);assert.equal(await directory.locator('iframe').count(),0);await directory.close();console.log('PASS quick directory: pagination and search without downloading attachments or opening editor');
 // V2 scoped editor: fixture only, no global reads/writes; selected attachment is fetched on demand.
 const scoped=await context.newPage();scoped.on('dialog',d=>d.accept());const scopedCalls=[],scopedWrites=[];let qaDocumentUnavailable=true;
 const qaAsset='data:text/plain;base64,UUE=',qaHash=(await import('node:crypto')).createHash('sha256').update(qaAsset).digest('hex');
 const qaImage='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r1sAAAAASUVORK5CYII=',qaImageHash=(await import('node:crypto')).createHash('sha256').update(qaImage).digest('hex');
 const scopedSnapshot={company:{id:'c1',name:'Expediente V2 QA'},projects:[{id:'p1',companyId:'c1',name:'Proyecto V2 QA',status:'Borrador',sites:[{id:'s1',name:'Sede QA',work:66,rest:20,images:[{name:'Propuesta selectiva QA',type:'Propuesta',data:{__evAsset:qaImageHash}}],files:[{name:'Ficha técnica QA.txt',type:'Documento',publish:false,data:{__evAsset:qaHash}}]}]},...Array.from({length:50},(_,i)=>({id:'p'+String(i+2).padStart(3,'0'),companyId:'c1',name:'Proyecto índice '+(i+2),status:'Borrador',sites:[]}))]};
 const projectIndex=scopedSnapshot.projects.map(({id,name,status})=>({id,name,status}));
 await scoped.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),path=url.pathname;scopedCalls.push([req.method(),path]);const root='/api/studio/v2/engineering/dossiers';
  if(path===root)return route.fulfill({json:{generation:'g1',items:[{id:'c1',name:'Expediente V2 QA',type:'Empresa',projectCount:51,archived:0},{id:'c2',name:'No abrir QA',type:'Empresa',projectCount:0,archived:0}],next:null}});
  if(path===root+'/c1/projects'){assert.equal(url.searchParams.get('limit'),'50');assert.equal(url.searchParams.get('generation'),'g1');const after=url.searchParams.get('after'),q=url.searchParams.get('q');if(after)assert.equal(url.searchParams.get('indexRevision'),'7');const rows=q?projectIndex.filter(x=>x.name.includes(q)):projectIndex;const items=after?rows.slice(50):rows.slice(0,50);return route.fulfill({json:{generation:'g1',indexRevision:7,items,next:!after&&rows.length>50?items.at(-1).id:null}})}
  if(path===root+'/c1/projects/p1'&&req.method()==='GET')return route.fulfill({json:{generation:'g1',revision:'r0',dossier:'c1',project:scopedSnapshot.projects[0]}});
  if(path===root+'/c1/projects/p1'&&req.method()==='PUT'){const b=req.postDataJSON();scopedWrites.push(b);if([1,3].includes(scopedWrites.length))return route.fulfill({status:503,json:{error:'Confirmación perdida QA'}});return route.fulfill({json:{ok:true,revision:b.revision,currentRevision:b.revision,replayed:true}})}
  if(path==='/api/studio/v1/engineering/assets/'+qaHash)return qaDocumentUnavailable?route.fulfill({status:503,json:{error:'Documento temporalmente no disponible QA'}}):route.fulfill({json:{data:qaAsset}});
  if(path==='/api/studio/v1/engineering/assets/'+qaImageHash)return route.fulfill({json:{data:qaImage}});
  return route.fulfill({status:500,json:{error:'Ruta inesperada QA'}});
 });
 await scoped.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?v2=1');await scoped.getByText('Expediente V2 QA',{exact:true}).waitFor();assert.equal(scopedCalls.length,1);
 await scoped.getByRole('button',{name:'Consultar proyectos: Expediente V2 QA',exact:true}).click();const projectList=scoped.getByRole('region',{name:'Índice de proyectos V2'});await projectList.getByRole('button',{name:'Abrir proyecto: Proyecto V2 QA',exact:true}).waitFor();assert.equal(await projectList.getByRole('button',{name:/^Abrir proyecto:/}).count(),50);
 await projectList.getByRole('button',{name:'Proyectos siguientes',exact:true}).click();await projectList.getByRole('button',{name:'Abrir proyecto: Proyecto índice 51',exact:true}).waitFor();assert.equal(await projectList.getByRole('button',{name:/^Abrir proyecto:/}).count(),1);
 await projectList.getByRole('button',{name:'Proyectos anteriores',exact:true}).click();await projectList.getByRole('button',{name:'Abrir proyecto: Proyecto V2 QA',exact:true}).waitFor();
 await projectList.getByRole('textbox',{name:'Buscar proyecto V2'}).fill('Proyecto V2 QA');await projectList.getByRole('button',{name:'Buscar proyectos',exact:true}).click();await projectList.getByRole('button',{name:'Abrir proyecto: Proyecto V2 QA',exact:true}).waitFor();assert.equal(await projectList.getByRole('button',{name:/^Abrir proyecto:/}).count(),1);
 assert.deepEqual(scopedCalls.map(([,p])=>p),['/api/studio/v2/engineering/dossiers',...Array(4).fill('/api/studio/v2/engineering/dossiers/c1/projects')]);
 await projectList.getByRole('button',{name:'Abrir proyecto: Proyecto V2 QA',exact:true}).click();await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).waitFor();
 assert.equal(scopedCalls.length,6);assert.equal(scopedCalls.at(-1)[1],'/api/studio/v2/engineering/dossiers/c1/projects/p1');assert.equal(await scoped.getByRole('region',{name:'Gestión del expediente'}).count(),0);assert.equal(await scoped.getByLabel('Proyecto V2',{exact:true}).locator('option').count(),1);await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).fill('70');await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).blur();
 await scoped.getByRole('button',{name:'Guardar proyecto',exact:true}).click();await scoped.getByText('Confirmación perdida QA',{exact:true}).waitFor();assert.equal(await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).isEnabled(),false);
 await scoped.getByRole('button',{name:'Reintentar mismo guardado',exact:true}).click();await scoped.getByText('Proyecto guardado correctamente.',{exact:true}).waitFor();assert.deepEqual(scopedWrites[0],scopedWrites[1]);assert.deepEqual(Object.keys(scopedWrites[0]).sort(),['expected','operationId','project','revision']);assert.equal(scopedWrites[0].project.sites[0].work,70);assert.deepEqual(scopedWrites[0].project.sites[0].images,scopedSnapshot.projects[0].sites[0].images);assert.deepEqual(scopedWrites[0].project.sites[0].files,scopedSnapshot.projects[0].sites[0].files);
 assert.equal(scopedCalls.filter(([,p])=>p.includes('/assets/')).length,0);
 await scoped.getByRole('button',{name:'Ampliar imagen: Propuesta selectiva QA',exact:true}).click();const selectiveViewer=scoped.getByRole('dialog',{name:'Propuesta selectiva QA'});await selectiveViewer.getByRole('img',{name:'Propuesta selectiva QA'}).waitFor();assert.equal(await selectiveViewer.getByRole('img').getAttribute('src'),qaImage);assert.deepEqual(scopedCalls.filter(([,p])=>p.includes('/assets/')).map(([,p])=>p),['/api/studio/v1/engineering/assets/'+qaImageHash]);
 await selectiveViewer.getByRole('button',{name:'Aumentar zoom'}).click();await selectiveViewer.getByText('150%',{exact:true}).waitFor();await selectiveViewer.getByRole('button',{name:'Cerrar visor'}).click();assert.equal(await selectiveViewer.count(),0);
 const docButton=scoped.getByRole('button',{name:'Descargar documento: Ficha técnica QA.txt',exact:true});
 await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).fill('71');await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).blur();
 await docButton.click();await scoped.getByText('Documento temporalmente no disponible QA',{exact:true}).waitFor();assert.equal(await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).inputValue(),'71');assert.equal(await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).isEnabled(),true);assert.equal(await scoped.getByRole('button',{name:'Guardar proyecto',exact:true}).isEnabled(),true);
 qaDocumentUnavailable=false;const assetDownload=scoped.waitForEvent('download');await docButton.click();const docDownload=await assetDownload;assert.equal(docDownload.suggestedFilename(),'Ficha técnica QA.txt');await scoped.getByText('Adjunto verificado y descargado.',{exact:true}).waitFor();assert.deepEqual(scopedCalls.filter(([,p])=>p.includes('/assets/')).map(([,p])=>p),['/api/studio/v1/engineering/assets/'+qaImageHash,'/api/studio/v1/engineering/assets/'+qaHash,'/api/studio/v1/engineering/assets/'+qaHash]);assert.equal(await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).inputValue(),'71');assert.ok(!scopedCalls.some(([,p])=>p.includes('/manifest')||p.endsWith('/c2')||p.endsWith('/c1')));
 // Simulate browser connectivity notifications without bypassing the mock API.
 const network=async value=>scoped.evaluate(online=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:online});window.dispatchEvent(new Event(online?'online':'offline'))},value);
 await network(false);await scoped.getByText('Sin conexión · los cambios abiertos permanecen en memoria; no recargues ni cierres la página.',{exact:true}).waitFor();
 await scoped.getByRole('checkbox',{name:'Autoguardado del proyecto',exact:true}).check();
 await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).fill('72');await scoped.getByLabel('Demanda laboral (kW)',{exact:true}).blur();
 assert.equal(await scoped.getByRole('button',{name:'Guardar proyecto',exact:true}).isEnabled(),false);await scoped.waitForTimeout(1200);assert.equal(scopedWrites.length,2);
 await network(true);await scoped.getByText('Confirmación perdida QA',{exact:true}).waitFor();assert.equal(scopedWrites.length,3);await scoped.waitForTimeout(1200);assert.equal(scopedWrites.length,3);
 await network(false);await network(true);await scoped.getByText('Proyecto guardado correctamente.',{exact:true}).waitFor();assert.equal(scopedWrites.length,4);assert.deepEqual(scopedWrites[2],scopedWrites[3]);assert.equal(scopedWrites[3].project.sites[0].work,72);assert.equal(scopedWrites[3].expected,scopedWrites[1].revision);
 assert.ok(!scopedCalls.some(([,p])=>p.includes('/manifest')||p.endsWith('/c2')||p.endsWith('/c1')));
 await scoped.getByRole('button',{name:'Volver a proyectos',exact:true}).click();await scoped.getByRole('region',{name:'Índice de proyectos V2'}).getByRole('button',{name:'Abrir proyecto: Proyecto V2 QA',exact:true}).waitFor();assert.equal(scopedCalls.at(-1)[1],'/api/studio/v2/engineering/dossiers/c1/projects');await scoped.close();
 console.log('PASS V2 scoped editor: one dossier, exact write retry and attachment on demand');
 // B2.3c web: authenticated selective catalog, exact retry, no dossier or manifest payload.
 const catalogPage=await context.newPage(),catalogCalls=[],catalogWrites=[];
 catalogPage.on('dialog',d=>d.accept());
 let catalogRevision='cat-r0',catalogValue={library:[{id:'m1',name:'Panel QA',family:'Solar',privateCost:123}],templates:[{id:'t1',name:'Plantilla QA',modules:['Fotovoltaica'],criteria:{sun:5}}]};
 await catalogPage.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;catalogCalls.push([req.method(),p]);
  if(p==='/api/studio/v2/engineering/dossiers')return route.fulfill({json:{generation:'g1',items:[],next:null}});
  if(p==='/api/studio/v2/engineering/globals/catalog'){
   if(req.method()==='GET')return route.fulfill({json:{generation:'g1',kind:'catalog',revision:catalogRevision,value:catalogValue}});
   const op=req.postDataJSON();catalogWrites.push(op);
   if(catalogWrites.length===1){catalogValue=op.value;catalogRevision=op.revision;return route.fulfill({status:503,json:{error:'Confirmación catálogo perdida QA'}})}
   if(catalogWrites.length===2){assert.deepEqual(op,catalogWrites[0]);return route.fulfill({json:{ok:true,revision:op.revision,currentRevision:op.revision,replayed:true}})}
   return route.fulfill({status:409,json:{error:'Conflicto catálogo QA'}});
  }
  return route.fulfill({status:404,json:{error:'Ruta QA inesperada'}});
 });
 await catalogPage.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?v2=1&catalogqa=1');
 await catalogPage.getByRole('button',{name:'Abrir biblioteca V2',exact:true}).click();
 await catalogPage.getByRole('button',{name:'Editar Panel QA',exact:true}).click();
 await catalogPage.getByLabel('Nombre de referencia',{exact:true}).fill('Panel QA actualizado');
 await catalogPage.getByRole('button',{name:'Aplicar referencia',exact:true}).click();
 await catalogPage.getByRole('button',{name:'Guardar catálogo',exact:true}).click();
 await catalogPage.getByText('Confirmación catálogo perdida QA',{exact:true}).waitFor();
 await catalogPage.getByRole('button',{name:'Reintentar catálogo',exact:true}).click();
 await catalogPage.getByText('Catálogo guardado correctamente.',{exact:true}).waitFor();
 assert.equal(catalogWrites[0].value.library[0].privateCost,123);assert.deepEqual(catalogWrites[0].value.templates,catalogValue.templates);
 await catalogPage.getByRole('button',{name:'Plantillas',exact:true}).click();
 await catalogPage.getByRole('button',{name:'Eliminar Plantilla QA',exact:true}).click();
 await catalogPage.getByRole('button',{name:'Guardar catálogo',exact:true}).click();
 await catalogPage.getByText('Conflicto catálogo QA',{exact:true}).waitFor();
 assert.equal(await catalogPage.getByRole('button',{name:'Descargar borrador privado',exact:true}).isEnabled(),true);
 assert.equal(await catalogPage.getByRole('button',{name:'Cerrar catálogo',exact:true}).isEnabled(),false);
 assert.ok(catalogCalls.every(([method,p])=>p==='/api/studio/v2/engineering/globals/catalog'||(method==='GET'&&p==='/api/studio/v2/engineering/dossiers')));
 await catalogPage.getByRole('button',{name:'Descartar y cerrar',exact:true}).click();await catalogPage.close();
 console.log('PASS B2.3c web catalog: authenticated route, exact retry, preserved fields, conflict guard');
 // V2 structural management UI; fake server maintains the exact revision and metadata.
 const manager=await context.newPage();const managementPayloads=[];let epochV2=0,recordsV2=new Map(),loseAck=true;
 await manager.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),parts=url.pathname.split('/'),id=parts[6],method=req.method();
  if(!id)return route.fulfill({json:{generation:'g1',indexRevision:epochV2,items:[...recordsV2.values()].map(r=>({id:r.snapshot.company.id,name:r.snapshot.company.name,type:r.snapshot.company.type,archived:Number(r.snapshot.company.archived),projectCount:r.snapshot.projects.length})),next:null}});
  if(method==='GET'){const r=recordsV2.get(id);return route.fulfill(r?{json:{generation:'g1',...r}}:{status:404,json:{error:'No disponible'}})}
  const b=req.postDataJSON();managementPayloads.push(b);
  const existing=recordsV2.get(id);
  if(b.action==='create'&&existing?.revision===b.revision)return route.fulfill({json:{ok:true,revision:b.revision,currentRevision:b.revision,deleted:false,replayed:true}});
  if(b.action==='delete')recordsV2.delete(id);else recordsV2.set(id,{revision:b.revision,snapshot:b.snapshot});epochV2++;
  if(b.action==='create'&&loseAck){loseAck=false;return route.fulfill({status:503,json:{error:'ACK perdido creación QA'}})}
  return route.fulfill({json:{ok:true,revision:b.revision,currentRevision:b.revision,deleted:b.action==='delete',replayed:false}});
 });
 await manager.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?v2=1');
 const dialog=manager.getByRole('dialog');
 await manager.getByRole('button',{name:'Nuevo expediente',exact:true}).click();await dialog.getByLabel('Nombre del registro').fill('Expediente gestión QA');await dialog.getByRole('button',{name:'Confirmar',exact:true}).click();
 await dialog.getByText('ACK perdido creación QA',{exact:true}).waitFor();await dialog.getByRole('button',{name:'Reintentar operación',exact:true}).click();
 await manager.getByText('Expediente gestión QA',{exact:true}).waitFor();assert.deepEqual(managementPayloads[0],managementPayloads[1]);
 await manager.getByRole('button',{name:'Abrir expediente',exact:true}).click();
 for(const name of ['Proyecto uno','Proyecto dos']){await manager.getByRole('button',{name:'Nuevo proyecto',exact:true}).click();await dialog.getByLabel('Nombre del registro').fill(name);if(name==='Proyecto uno')await dialog.getByRole('checkbox',{name:'Ingeniería civil',exact:true}).uncheck();await dialog.getByRole('button',{name:'Confirmar',exact:true}).click();await manager.getByRole('checkbox',{name:'Seleccionar '+name,exact:true}).waitFor();assert.deepEqual(managementPayloads.at(-1).snapshot.projects.at(-1).sites[0].disciplineScope,{electrical:true,civil:name!=='Proyecto uno',development:true})}
 await manager.getByRole('button',{name:'Alternativa Proyecto uno',exact:true}).click();await dialog.getByLabel('Nombre del registro').fill('Alternativa QA');await dialog.getByRole('button',{name:'Confirmar',exact:true}).click();await manager.getByRole('checkbox',{name:'Seleccionar Alternativa QA',exact:true}).waitFor();const variant=managementPayloads.at(-1).snapshot.projects.at(-1);assert.equal(variant.parentId,managementPayloads.at(-1).snapshot.projects[0].id);assert.equal(variant.status,'Borrador');assert.deepEqual(variant.sites[0].disciplineScope,{electrical:true,civil:false,development:true});assert.notEqual(variant.sites[0].id,managementPayloads.at(-1).snapshot.projects[0].sites[0].id);
 await manager.getByRole('checkbox',{name:'Seleccionar todos los proyectos',exact:true}).check();await manager.getByRole('button',{name:'Eliminar selección',exact:true}).click();await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(managementPayloads.length,5);
 await manager.getByRole('button',{name:'Eliminar selección',exact:true}).click();await dialog.getByRole('button',{name:'Confirmar eliminación',exact:true}).click();await manager.getByText('Proyectos · 0',{exact:true}).waitFor();assert.equal(managementPayloads.at(-1).removed.length,3);
 await manager.getByRole('button',{name:'Eliminar expediente',exact:true}).click();await dialog.getByRole('button',{name:'Confirmar eliminación',exact:true}).click();await manager.getByText('No hay expedientes en esta página.',{exact:true}).waitFor();assert.equal(managementPayloads.at(-1).action,'delete');await manager.close();console.log('PASS V2 management UI: exact create retry, multi-selection cancel/confirm and full dossier removal');
 // Recovery UI in Chromium: history inspection, isolated pending operation, exact replay and reload.
 const recoveryPage=await context.newPage();recoveryPage.on('dialog',dialog=>dialog.accept());let restored=false,attempts=[];
 const historical={company:{id:'recovery-c',name:'Recuperación QA',type:'Residencial',archived:false},projects:[{id:'recovery-p',companyId:'recovery-c',name:'Proyecto recuperable QA',status:'Borrador',sites:[{id:'recovery-s',name:'Sede QA',work:66}]}]};
 await recoveryPage.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname;
  if(p.endsWith('/dossiers'))return route.fulfill({json:{generation:'g1',indexRevision:restored?2:1,items:restored?[{id:'recovery-c',name:'Recuperación QA',type:'Residencial',archived:0,projectCount:1}]:[],next:null}});
  if(p.endsWith('/retired'))return route.fulfill({json:{generation:'g1',indexRevision:1,items:[{id:'recovery-c',name:'Recuperación QA',revision:'r-deleted'}],next:null}});
  if(p.endsWith('/history'))return route.fulfill({json:{generation:'g1',revision:'r-deleted',currentRevision:'r-deleted',deleted:true,company:{id:'recovery-c',name:'Recuperación QA'},projects:[{id:'recovery-p',name:'Proyecto recuperable QA',status:'Borrador',retired:true}]}});
  if(p.endsWith('/mutations')){const b=req.postDataJSON();attempts.push(b);restored=true;if(attempts.length===1)return route.fulfill({status:503,json:{error:'ACK perdido restauración QA'}});return route.fulfill({json:{ok:true,revision:b.revision,currentRevision:b.revision,deleted:false,replayed:true}})}
  if(p.endsWith('/recovery-c'))return route.fulfill({json:{generation:'g1',revision:attempts.at(-1).revision,snapshot:historical}});
  return route.fulfill({status:500,json:{error:'Ruta no prevista QA'}});
 });
 await recoveryPage.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?v2=1');
 await recoveryPage.getByRole('button',{name:'Expedientes retirados',exact:true}).click();
 await recoveryPage.getByRole('button',{name:'Consultar revisión',exact:true}).click();
 await recoveryPage.getByRole('button',{name:'Recuperar expediente completo',exact:true}).click();
 await recoveryPage.getByText('ACK perdido restauración QA',{exact:true}).waitFor();
 assert.equal(await recoveryPage.getByRole('button',{name:'Cerrar historial',exact:true}).isEnabled(),false);
 await recoveryPage.getByRole('button',{name:'Reintentar restauración',exact:true}).click();
 await recoveryPage.getByText('Restauración confirmada correctamente.',{exact:true}).waitFor();
 assert.deepEqual(attempts[0],attempts[1]);assert.deepEqual(attempts[0].added,['recovery-p']);assert.equal(attempts[0].sourceRevision,'r-deleted');
 await recoveryPage.getByRole('button',{name:'Abrir expediente',exact:true}).click();
 await recoveryPage.getByLabel('Demanda laboral (kW)',{exact:true}).waitFor();assert.equal(await recoveryPage.getByLabel('Demanda laboral (kW)',{exact:true}).inputValue(),'66');
 await recoveryPage.close();console.log('PASS V2 recovery UI: retained IDs, exact retry and reloaded technical content');
 // B1: real original renderer scoped inspection; writes cannot hit either manifest or V2.
 const inspectionPage=await context.newPage(),inspectionCalls=[];inspectionPage.on('dialog',d=>d.accept());
 const inspectionSnapshot={company:{id:'inspection-c',name:'Inspección QA'},projects:[{id:'inspection-p',companyId:'inspection-c',name:'Diseño QA',sites:[{id:'inspection-s',name:'Sede QA',work:66,panels:120}]}]};
 await inspectionPage.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;inspectionCalls.push([req.method(),p]);
  if(req.method()==='GET'&&p==='/api/studio/v2/engineering/globals/catalog')return route.fulfill({json:{generation:'g1',kind:'catalog',revision:'catalog-r1',value:{library:[{id:'material-qa',name:'Panel biblioteca QA'}],templates:[]}}});
  if(req.method()==='GET'&&p==='/api/studio/v2/engineering/globals/preferences')return route.fulfill({json:{generation:'g1',kind:'preferences',revision:'prefs-r1',value:{__evStudioPrefs:{autoSaveEnabled:false}}}});
  if(req.method()==='GET'&&p==='/api/studio/v2/engineering/dossiers/inspection-c')return route.fulfill({json:{generation:'g1',revision:'inspection-r1',snapshot:inspectionSnapshot}});
  return route.fulfill({status:500,json:{error:'Ruta no prevista en inspección'}});
 });
 await inspectionPage.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?inspect=inspection-c&globals=1');
 const inspectionFrame=await (await inspectionPage.waitForSelector('iframe[title="EV Pro Ingeniería original"]')).contentFrame();
 await inspectionFrame.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount,{},{timeout:30000});
 const scopedViews=await inspectionFrame.evaluate(()=>{const seen=[];for(const [key] of MAIN){nav(key);seen.push(page)}for(const [key] of SUB){openProject(state.projects[0].id,key);seen.push(page)}return {seen,companies:state.companies.map(c=>c.id),projects:state.projects.map(p=>p.id)}});
 assert.equal(scopedViews.seen.length,22);assert.deepEqual(scopedViews.companies,['inspection-c']);assert.deepEqual(scopedViews.projects,['inspection-p']);assert.equal(await inspectionFrame.evaluate(()=>state.library[0].id),'material-qa');assert.equal(await inspectionFrame.evaluate(()=>autoSaveEnabled),false);
 await inspectionFrame.evaluate(async()=>{state.projects[0].sites[0].work=70;touch();await manualSaveNow()});
 assert.equal(await inspectionFrame.evaluate(()=>pendingSave()),true);
 assert.ok(inspectionCalls.every(([method,p])=>method==='GET'&&['/api/studio/v2/engineering/dossiers/inspection-c','/api/studio/v2/engineering/globals/catalog','/api/studio/v2/engineering/globals/preferences'].includes(p)));
 await inspectionPage.getByRole('button',{name:'Salir de inspección',exact:true}).click();await inspectionPage.getByText('exit',{exact:true}).waitFor();await inspectionPage.close();console.log('PASS B1 original renderer: 22 scoped views, no global manifest and writes rejected');
 // Original renderer project inspection: project metadata only, gallery on demand, output closed.
 const originalSelective=await context.newPage(),originalSelectiveCalls=[];originalSelective.on('dialog',d=>d.accept());
 const qaThumbnail=await originalSelective.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=16;c.getContext('2d').fillRect(0,0,16,16);return c.toDataURL('image/jpeg',0.72)}),qaThumbnailHash=createHash('sha256').update(qaThumbnail).digest('hex');
 const selectiveProject={...inspectionSnapshot.projects[0],sites:[{...inspectionSnapshot.projects[0].sites[0],images:[{name:'Imagen original selectiva QA',type:'Propuesta',data:{__evAsset:qaImageHash}}],files:[{name:'Documento selectivo QA.txt',data:{__evAsset:qaHash}}]}]};
 const thumbnailProject=structuredClone(selectiveProject);thumbnailProject.sites[0].images[0].thumbnail={__evAsset:qaThumbnailHash};
 await originalSelective.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;originalSelectiveCalls.push([req.method(),p]);if(p==='/api/studio/v2/engineering/dossiers/inspection-c/projects/inspection-p'&&req.method()==='GET')return route.fulfill({json:{generation:'g1',revision:'inspection-r1',dossier:'inspection-c',project:thumbnailProject}});if(p==='/api/studio/v1/engineering/assets/'+qaThumbnailHash)return route.fulfill({json:{data:qaThumbnail}});if(p==='/api/studio/v1/engineering/assets/'+qaImageHash)return route.fulfill({json:{data:qaImage}});if(p==='/api/studio/v1/engineering/assets/'+qaHash)return route.fulfill({json:{data:qaAsset}});return route.fulfill({status:500,json:{error:'Ruta inesperada selectiva'}})});
 await originalSelective.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?inspect=inspection-c&project=inspection-p');
 const selectiveOriginalFrame=await (await originalSelective.waitForSelector('iframe[title="EV Pro Ingeniería original"]')).contentFrame();await selectiveOriginalFrame.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount);
 assert.equal(await selectiveOriginalFrame.evaluate(()=>selectiveAssets),true);assert.equal(originalSelectiveCalls.filter(([,p])=>p.includes('/assets/')).length,0);
 await selectiveOriginalFrame.evaluate(()=>openProject(state.projects[0].id,'loads'));assert.equal(originalSelectiveCalls.filter(([,p])=>p.includes('/assets/')).length,0);
 await selectiveOriginalFrame.evaluate(()=>openProject(state.projects[0].id,'visuals'));const originalThumb=selectiveOriginalFrame.getByRole('button',{name:'Ampliar imagen: Imagen original selectiva QA',exact:true});await selectiveOriginalFrame.waitForFunction(()=>document.querySelector('#main img[data-ev-gallery-image]')?.getAttribute('src')?.startsWith('data:image/jpeg'));assert.ok(originalSelectiveCalls.some(([,p])=>p.endsWith(qaThumbnailHash)));assert.ok(!originalSelectiveCalls.some(([,p])=>p.endsWith(qaImageHash)));await originalThumb.click();await selectiveOriginalFrame.locator('#evImageViewer img').waitFor();await selectiveOriginalFrame.waitForFunction(()=>document.querySelector('#evImageViewer img')?.getAttribute('src')?.startsWith('data:image/png'));
 await selectiveOriginalFrame.getByRole('button',{name:'Cerrar visor',exact:true}).click();
 assert.ok(originalSelectiveCalls.filter(([,p])=>p.includes('/assets/')).every(([,p])=>p.endsWith(qaImageHash)||p.endsWith(qaThumbnailHash)));
 await selectiveOriginalFrame.evaluate(()=>openProject(state.projects[0].id,'docs'));const docOriginal=originalSelective.waitForEvent('download');await selectiveOriginalFrame.getByRole('button',{name:'Descargar',exact:true}).click();assert.equal((await docOriginal).suggestedFilename(),'Documento selectivo QA.txt');
 await selectiveOriginalFrame.evaluate(async()=>{try{await EVEngineeringStore.assetRead('a'.repeat(64));throw Error('No se rechazó')}catch(e){if(e.code!==403)throw e}});
 assert.ok(originalSelectiveCalls.every(([method,p])=>method==='GET'&&(p.includes('/projects/inspection-p')||p.endsWith(qaImageHash)||p.endsWith(qaThumbnailHash)||p.endsWith(qaHash))));
 await originalSelective.close();console.log('PASS original renderer single project, lazy gallery and document, foreign asset rejected');
 // Explicit original QA capabilities: scoped deltas, ACK retry, private copy and preview.
 const originalEdit=await context.newPage(),originalEditCalls=[],originalEditWrites=[];originalEdit.on('dialog',d=>d.accept());
 let originalConfirmed=structuredClone(selectiveProject),originalRev='qa-r0';const originalAlternativeWrites=[],projectScopedCatalogWrites=[];let originalCatalogRev='cat-project-r1';let originalCatalogValue={library:[{id:'catalog-panel-qa',name:'Panel catálogo QA',opaque:'conservar'}],templates:[]};const originalSibling={...structuredClone(selectiveProject),id:'qa-sibling',name:'Hermano privado'};let scopedCommercialMode='valid',commercialContextReads=0,qaDirectAttempts=0,qaProtectAttempts=0,scopedDraft=null,scopedDraftWrites=0,backupConflict=false,backupConflictReads=0;const qaScopedQuote={id:'qa-commercial-quote',request_id:'scoped-commercial-r1',title:'Presupuesto selectivo QA',version_no:1,total_cents:12300,subtotal_cents:12300,taxes_cents:0,freight_cents:0,discount_cents:0,valid_until:'2099-12-31',status:'approved_internal',items:[{description:'Panel QA',quantity:1,unit_price_usd_cents:12300,line_total_usd_cents:12300}],internal_notes:'NO-EXPORTAR-QA'};const addedRaw='data:text/plain;base64,SG9sYSBRQQ==',addedHash=createHash('sha256').update(addedRaw).digest('hex');let addedAttempts=0;
 originalConfirmed.sites[0].images[0].publish=true;originalConfirmed.sites[0].opaquePrivate={preserve:'QA'};
 await originalEdit.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;originalEditCalls.push([req.method(),p]);
 if(req.method()==='GET'&&p==='/api/studio/v2/engineering/dossiers')return route.fulfill({json:{generation:'g1',items:[{id:'inspection-c',name:'Inspección QA',type:'Empresa',projectCount:2,archived:0},{id:'unrelated-c',name:'Expediente ajeno QA',type:'Empresa',projectCount:1,archived:0}],next:null}});
 if(req.method()==='GET'&&p==='/api/studio/v2/engineering/dossiers/inspection-c/projects'){assert.equal(new URL(req.url()).searchParams.get('generation'),'g1');return route.fulfill({json:{generation:'g1',indexRevision:7,items:[{id:'inspection-p',name:'Diseño QA',status:'Borrador'},{id:'qa-sibling',name:'Hermano privado',status:'Borrador'}],next:null}})}
 if(p==='/api/studio/v2/engineering/dossiers/inspection-c/projects/inspection-p'){
  if(req.method()==='GET'){if(new URL(req.url()).searchParams.get('view')==='commercial'){commercialContextReads++;const company={id:'inspection-c',name:inspectionSnapshot.company.name,archived:false,type:inspectionSnapshot.company.type};const project={id:originalConfirmed.id,companyId:originalConfirmed.companyId,name:originalConfirmed.name,sites:originalConfirmed.sites.map(({id,name,autoMaterials,materials})=>({id,name,autoMaterials,materials}))};return route.fulfill({json:{generation:'g1',revision:originalRev,dossier:'inspection-c',company,project}})}return route.fulfill({json:{generation:'g1',revision:backupConflict&&++backupConflictReads===2?'qa-conflict-backup':originalRev,dossier:'inspection-c',project:originalConfirmed}})}
  if(req.method()==='PUT'){const body=req.postDataJSON();originalEditWrites.push(body);if(originalEditWrites.length===1)return route.fulfill({status:503,json:{error:'ACK técnico perdido QA'}});originalConfirmed=body.project;originalRev=body.revision;return route.fulfill({json:{ok:true,revision:originalRev,currentRevision:originalRev,replayed:true}})}
 }
 if(p==='/api/studio/v2/engineering/dossiers/inspection-c'&&req.method()==='GET')return route.fulfill({json:{generation:'g1',revision:originalRev,snapshot:{company:inspectionSnapshot.company,projects:[originalConfirmed,originalSibling]}}});
 if(p==='/api/studio/v2/engineering/dossiers/inspection-c/mutations'&&req.method()==='POST'){const op=req.postDataJSON();originalAlternativeWrites.push(op);if(originalAlternativeWrites.length===1)return route.fulfill({status:503,json:{error:'Confirmación de alternativa perdida QA'}});originalRev=op.revision;return route.fulfill({json:{ok:true,revision:originalRev,currentRevision:originalRev,deleted:false,replayed:true}})}
 if(p==='/api/studio/v1/engineering/pdf'&&req.method()==='GET')return route.fulfill({json:{available:true}});
 if(p==='/api/studio/v1/engineering/pdf'&&req.method()==='POST'){const body=req.postDataJSON();assert.match(body.html,/QA · COPIA TÉCNICA PRIVADA · NO AUTORIZADA PARA ENTREGA/);return route.fulfill({json:{pdf:Buffer.from('%PDF-1.4\nQA privado').toString('base64')}})}
 if(p==='/api/quotes/contracts/project/inspection-p'&&req.method()==='GET'){if(scopedCommercialMode.startsWith('missing-'))return route.fulfill({status:404,json:{error:'Sin vínculo QA'}});return route.fulfill({json:{project_id:scopedCommercialMode==='foreign-link'?'qa-sibling':'inspection-p',request_id:'scoped-commercial-r1',title:'Cliente selectivo QA'}})}
 if(p==='/api/quotes/contracts/project/inspection-p/capabilities'&&req.method()==='GET'){assert.deepEqual(Object.fromEntries(new URL(req.url()).searchParams),{dossier:'inspection-c',generation:'g1',revision:originalRev});return scopedCommercialMode==='needs-registration'?route.fulfill({json:{project_id:'inspection-p',mode:'v2',can_link:true,requires_registration:true,can_edit_drafts:false,request_id:'scoped-commercial-r1'}}):scopedCommercialMode==='draft-enabled'?route.fulfill({json:{project_id:'inspection-p',mode:'v2',can_link:true,can_create_contact:true,can_edit_drafts:true,request_id:'scoped-commercial-r1'}}):scopedCommercialMode==='missing-enabled'?route.fulfill({json:{project_id:'inspection-p',mode:'v2',can_link:true,can_create_contact:true}}):route.fulfill({status:403,json:{error:'No habilitado QA'}})}
 if(p==='/api/quotes/contracts/project/inspection-p/link'&&req.method()==='POST'){assert.equal(scopedCommercialMode,'needs-registration');assert.deepEqual(req.postDataJSON(),{requestId:'scoped-commercial-r1'});assert.deepEqual(Object.fromEntries(new URL(req.url()).searchParams),{dossier:'inspection-c',generation:'g1',revision:originalRev});qaProtectAttempts++;scopedCommercialMode='draft-enabled';return route.fulfill({json:{link:{project_id:'inspection-p',request_id:'scoped-commercial-r1'},replayed:true}})}
 if(p==='/api/quotes/contracts/project/inspection-p/direct'&&req.method()==='POST'){assert.deepEqual(Object.fromEntries(new URL(req.url()).searchParams),{dossier:'inspection-c',generation:'g1',revision:originalRev});assert.equal(req.postDataJSON().customer_type,'mipyme');if(++qaDirectAttempts===1)return route.fulfill({status:409,json:{error:'Revisión desactualizada QA'}});scopedCommercialMode='valid';return route.fulfill({json:{link:{project_id:'inspection-p',request_id:'scoped-commercial-r1'}}})}
 if(p==='/api/quotes/contracts/qa-commercial-quote'&&req.method()==='GET'){assert.equal(new URL(req.url()).searchParams.get('contract_models'),'1');return route.fulfill({json:{quote:{...qaScopedQuote,request_id:scopedCommercialMode==='foreign-contract'?'other-request':'scoped-commercial-r1'},today:'2026-12-08',draft:{revision:1},approved:{revision:1},issued:null,signed:null}})}
 if(p==='/api/quotes/requests/scoped-commercial-r1'&&req.method()==='GET')return route.fulfill({json:{versions:scopedCommercialMode==='draft-enabled'?(scopedDraft?[scopedDraft]:[]):[qaScopedQuote]}});
 if(p==='/api/quotes/requests/scoped-commercial-r1/versions'&&req.method()==='POST'){assert.equal(scopedCommercialMode,'draft-enabled');assert.deepEqual(Object.fromEntries(new URL(req.url()).searchParams),{dossier:'inspection-c',generation:'g1',revision:originalRev,project:'inspection-p'});const body=req.postDataJSON();assert.equal(body.expected_latest_id,null);assert.equal(body.items[0].description,'Panel QA V2');assert.equal(body.items[0].unit_price_usd_cents,10000);scopedDraftWrites++;scopedDraft={...qaScopedQuote,...body,id:'qa-scoped-draft',status:'draft',created_at:'2026-12-08T12:00:00Z',updated_at:'2026-12-08T12:00:00Z',created_by_email:'qa@example.invalid',items:body.items.map(i=>({...i,line_total_usd_cents:i.quantity*i.unit_price_usd_cents})),total_cents:10000,subtotal_cents:10000};return route.fulfill({json:{id:scopedDraft.id,version_no:1}})}
 if(p==='/api/quotes/tariffs'&&req.method()==='GET')return route.fulfill({json:{items:[],next:null}});
 if(p==='/api/studio/v2/engineering/dossiers/inspection-c/history'&&req.method()==='GET')return route.fulfill({json:{generation:'g1',currentRevision:originalRev,deleted:false,items:[{revision:originalRev,expected:'qa-r0',action:'update'}],next:null}});
 if(p==='/api/studio/v2/engineering/globals/catalog'){
 if(req.method()==='GET')return route.fulfill({json:{generation:'g1',kind:'catalog',revision:originalCatalogRev,value:originalCatalogValue}});
 if(req.method()==='PUT'){const op=req.postDataJSON();projectScopedCatalogWrites.push(op);if(projectScopedCatalogWrites.length===1)return route.fulfill({status:503,json:{error:'ACK catálogo perdido QA'}});originalCatalogRev=op.revision;originalCatalogValue=op.value;return route.fulfill({json:{ok:true,revision:op.revision,currentRevision:op.revision,replayed:true}})}
 }
 if(p==='/api/studio/v1/engineering/assets/'+addedHash&&req.method()==='PUT'){assert.deepEqual(req.postDataJSON(),{data:addedRaw});if(++addedAttempts===1)return route.fulfill({status:503,json:{error:'Subida interrumpida QA'}});return route.fulfill({json:{ok:true,hash:addedHash}})}
 if(p==='/api/studio/v1/engineering/assets/'+addedHash&&req.method()==='GET')return route.fulfill({json:{data:addedRaw}});
 if(p==='/api/studio/v1/engineering/assets/'+qaImageHash)return route.fulfill({json:{data:qaImage}});
 if(p==='/api/studio/v1/engineering/assets/'+qaHash)return route.fulfill({json:{data:qaAsset}});
 return route.fulfill({status:500,json:{error:'Ruta QA inesperada'}})});
 await originalEdit.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?v2workspace=1');
 await originalEdit.getByRole('button',{name:'Consultar proyectos: Inspección QA',exact:true}).waitFor();
 assert.deepEqual(originalEditCalls,[['GET','/api/studio/v2/engineering/dossiers']]);
 await originalEdit.getByRole('button',{name:'Consultar proyectos: Inspección QA',exact:true}).click();
 await originalEdit.getByRole('button',{name:'Abrir proyecto: Diseño QA',exact:true}).waitFor();
 assert.deepEqual(originalEditCalls,[['GET','/api/studio/v2/engineering/dossiers'],['GET','/api/studio/v2/engineering/dossiers/inspection-c/projects']]);
 await originalEdit.getByRole('button',{name:'Abrir proyecto: Diseño QA',exact:true}).click();
 const originalEditFrame=await (await originalEdit.waitForSelector('iframe[title="EV Pro Ingeniería original"]')).contentFrame();await originalEditFrame.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount);
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'overview'));
 const civilToggle=originalEditFrame.locator('#nav button[aria-controls="discipline-nav-civil"]');
 await civilToggle.click();assert.equal(await civilToggle.getAttribute('aria-expanded'),'true');
 const electricalToggle=originalEditFrame.locator('#nav button[aria-controls="discipline-nav-electrical"]');
 await electricalToggle.click();assert.equal(await civilToggle.getAttribute('aria-expanded'),'false');
 assert.equal(await electricalToggle.getAttribute('aria-expanded'),'true');
 await civilToggle.click();assert.equal(await electricalToggle.getAttribute('aria-expanded'),'false');
 assert.equal(await originalEditFrame.locator('details[name="ev-project-discipline"][open]').count(),0);
 const overviewCards=originalEditFrame.locator('details[name="ev-project-discipline"]');
 await overviewCards.nth(0).locator('summary').click();assert.equal(await originalEditFrame.locator('details[name="ev-project-discipline"][open]').count(),1);
 await overviewCards.nth(1).locator('summary').click();assert.equal(await originalEditFrame.locator('details[name="ev-project-discipline"][open]').count(),1);
 assert.equal(await overviewCards.nth(0).getAttribute('open'),null);
 await originalEditFrame.locator('#discipline-nav-civil').getByRole('button',{name:/Levantamiento y diseño civil/}).click();
 const civilPanel=originalEditFrame.locator('section.panel').filter({has:originalEditFrame.getByRole('heading',{name:'Ingeniería civil · datos y revisión',exact:true})});
 await civilPanel.getByLabel('Largo útil (m)',{exact:true}).fill('12.5');
 await civilPanel.getByLabel('Ancho útil (m)',{exact:true}).fill('8');
 await civilPanel.getByLabel('Fuente de medidas / documento',{exact:true}).fill('Medición de prueba');
 await civilPanel.getByLabel('Estado de revisión',{exact:true}).selectOption('Preliminar');
 const takeoffPanel=originalEditFrame.locator('section.panel').filter({has:originalEditFrame.getByRole('heading',{name:'Despiece civil preliminar',exact:true})});
 await takeoffPanel.getByLabel('Número de perfiles',{exact:true}).fill('4');
 await takeoffPanel.getByLabel('Longitud por perfil (m)',{exact:true}).fill('6');
 await takeoffPanel.getByLabel('Reserva de material (%)',{exact:true}).fill('10');
 await takeoffPanel.getByLabel('Referencia de plano o medición del despiece',{exact:true}).fill('Plano QA');
 assert.equal(await takeoffPanel.getByRole('button',{name:'Incorporar partida civil',exact:true}).count(),1);
 assert.equal(await originalEditFrame.evaluate(()=>site().materials.length),0);

 const devToggle=originalEditFrame.locator('#nav button[aria-controls="discipline-nav-development"]');
 await devToggle.click();
 await originalEditFrame.locator('#discipline-nav-development').getByRole('button',{name:/Coordinación y cronograma/}).click();
 const devPanel=originalEditFrame.locator('section.panel').filter({has:originalEditFrame.getByRole('heading',{name:'Desarrollo de ingeniería · coordinación',exact:true})});
 await devPanel.getByLabel('Interfaces civil-eléctrica y dependencias',{exact:true}).fill('Validar espacio y anclajes antes de dimensionar');
 await originalEditFrame.evaluate(()=>{openProject(state.projects[0].id,'loads');site().work=78;site().docs['Memoria descriptiva']='Memoria QA';site().loads.push({name:'Bomba QA',kw:2,qty:1,sim:100,start:8,hours:3});site().materials.push({id:'material-qa-delta',name:'Panel QA',qty:2,unit:'ud',discipline:'electrical'},{id:'material-civil-qa',name:'Perfil QA',qty:3,unit:'m',discipline:'civil'});site().tasks.push({id:'task-qa-delta',name:'Montaje QA',progress:25});site().budget.push({name:'Mano de obra QA',qty:1,cost:100,currency:'USD'});site().materialCosts['material-qa-delta']={cost:'25',currency:'USD'};site().simHours=48;touch()});
 await originalEditFrame.evaluate(()=>manualSaveNow());assert.equal(originalEditWrites.length,1);assert.equal(await originalEditFrame.evaluate(()=>dirty),true);
 await originalEditFrame.evaluate(()=>manualSaveNow());assert.equal(originalEditWrites.length,2);assert.deepEqual(originalEditWrites[0],originalEditWrites[1]);assert.equal(originalConfirmed.sites[0].work,78);assert.equal(originalConfirmed.sites[0].loads[0].kw,2);assert.equal(originalConfirmed.sites[0].materials[0].qty,2);assert.equal(originalConfirmed.sites[0].materials[1].discipline,'civil');assert.deepEqual(originalConfirmed.sites[0].civilEngineering,{length:12.5,width:8,source:'Medición de prueba',review:'Preliminar'});assert.deepEqual(originalConfirmed.sites[0].civilTakeoff,{profileCount:4,profileLength:6,reserve:10,source:'Plano QA'});assert.equal(originalConfirmed.sites[0].developmentEngineering.interfaces,'Validar espacio y anclajes antes de dimensionar');assert.equal(originalConfirmed.sites[0].tasks[0].progress,25);assert.equal(originalConfirmed.sites[0].budget[0].cost,100);assert.equal(originalConfirmed.sites[0].materialCosts['material-qa-delta'].cost,'25');assert.equal(originalConfirmed.sites[0].simHours,48);assert.equal(originalConfirmed.sites[0].docs['Memoria descriptiva'],'Memoria QA');assert.deepEqual(originalConfirmed.sites[0].opaquePrivate,{preserve:'QA'});assert.deepEqual(originalConfirmed.sites[0].files,selectiveProject.sites[0].files);
 assert.equal(await originalEditFrame.evaluate(()=>dirty),false);assert.equal(originalEditCalls.filter(([,p])=>p.includes('/assets/')).length,0);
 await originalEditFrame.getByRole('button',{name:'Vista previa técnica QA',exact:true}).click();await originalEdit.getByRole('dialog',{name:'Vista previa de informe',exact:true}).waitFor();assert.equal(await originalEdit.getByRole('button',{name:'Imprimir / guardar PDF',exact:true}).count(),0);assert.equal(originalEditCalls.filter(([,p])=>p.endsWith(qaHash)).length,0);await originalEdit.getByRole('button',{name:'Cerrar / volver',exact:true}).click();
 backupConflict=true;backupConflictReads=0;await originalEditFrame.getByRole('button',{name:'Copia privada del proyecto confirmado',exact:true}).click();await originalEdit.getByRole('alert').filter({hasText:'La revisión cambió durante la recuperación'}).waitFor();await originalEditFrame.waitForFunction(()=>!selectiveBusy);assert.equal(backupConflictReads,2);assert.equal(await originalEdit.getByRole('dialog',{name:'Guardar archivo',exact:true}).count(),0);await originalEdit.getByRole('button',{name:'Cerrar aviso',exact:true}).click();backupConflict=false;
 await originalEditFrame.getByRole('button',{name:'Copia privada del proyecto confirmado',exact:true}).click();await originalEdit.getByRole('dialog',{name:'Guardar archivo',exact:true}).waitFor();const privateCopy=originalEdit.waitForEvent('download');await originalEdit.getByRole('button',{name:'Descargar archivo',exact:true}).click();const copied=await privateCopy;assert.equal(copied.suggestedFilename(),'QA-proyecto-inspection-p.json');const copyBody=JSON.parse(await readFile(await copied.path(),'utf8'));assert.equal(copyBody.kind,'studio-v2-private-project-copy');assert.equal(copyBody.scope,'project-only');assert.equal(copyBody.revision,originalRev);assert.equal(copyBody.project.sites[0].work,78);assert.equal(copyBody.project.sites[0].images[0].data,qaImage);assert.equal(copyBody.project.sites[0].files[0].data,qaAsset);assert.ok(originalEditCalls.some(([,p])=>p.endsWith(qaHash)));
 assert.equal(originalEditCalls.filter(([,p])=>p.endsWith('/globals/catalog')).length,0);
 await originalEditFrame.getByRole('button',{name:'Consultar biblioteca y plantillas QA',exact:true}).click();await originalEditFrame.waitForFunction(()=>selectiveCatalogLoaded);assert.equal(await originalEditFrame.evaluate(()=>state.library[0].name),'Panel catálogo QA');assert.equal(originalEditCalls.filter(([,p])=>p.endsWith('/globals/catalog')).length,1);
 await originalEditFrame.evaluate(()=>{putCatalogEditorRow('library','catalog-panel-qa',{...state.library[0],name:'Panel actualizado QA'});render()});await originalEditFrame.getByRole('button',{name:'Guardar biblioteca QA · pendiente',exact:true}).click();await originalEditFrame.waitForFunction(()=>!!scopedCatalogPending&&!scopedCatalogBusy);assert.equal(projectScopedCatalogWrites.length,1);await originalEditFrame.getByRole('button',{name:'Guardar biblioteca QA · pendiente',exact:true}).click();await originalEditFrame.waitForFunction(()=>!scopedCatalogDirty&&!scopedCatalogBusy);assert.deepEqual(projectScopedCatalogWrites[0],projectScopedCatalogWrites[1]);assert.equal(originalCatalogValue.library[0].name,'Panel actualizado QA');assert.equal(originalCatalogValue.library[0].opaque,'conservar');assert.equal(originalEditWrites.length,2);
 await originalEditFrame.evaluate(()=>{setAutoSave(true);site().images[0].caption='Metadatos QA';site().work=79;touch()});await originalEditFrame.waitForFunction(()=>!dirty&&!selectiveBusy,{},{timeout:10000});assert.equal(originalEditWrites.length,3);assert.equal(originalConfirmed.sites[0].images[0].caption,'Metadatos QA');assert.equal(originalConfirmed.sites[0].work,79);
 await originalEditFrame.evaluate(raw=>{setAutoSave(false);site().files.push({assetId:'new-doc-qa',name:'Nuevo QA.txt',data:raw,publish:false});touch()},addedRaw);
 await originalEditFrame.evaluate(()=>manualSaveNow());assert.equal(addedAttempts,1);assert.equal(originalEditWrites.length,3);assert.equal(await originalEditFrame.evaluate(()=>dirty),true);
 await originalEditFrame.evaluate(()=>manualSaveNow());assert.equal(addedAttempts,2);assert.equal(originalEditWrites.length,4);assert.deepEqual(originalConfirmed.sites[0].files.at(-1).data,{__evAsset:addedHash});assert.deepEqual(await originalEditFrame.evaluate(()=>site().files.at(-1).data),{__evAsset:addedHash});assert.equal(await originalEditFrame.evaluate(()=>dirty),false);assert.deepEqual(originalConfirmed.sites[0].files[0],selectiveProject.sites[0].files[0]);
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'overview'));
 const civilInventoryNav=originalEditFrame.locator('#discipline-nav-civil');
 if(await civilToggle.getAttribute('aria-expanded')!=='true')await civilToggle.click();
 await civilInventoryNav.getByRole('button',{name:/Inventario civil/}).click();
 assert.equal(await originalEditFrame.getByLabel('Filtrar partidas manuales').inputValue(),'civil');
 const manualPanel=originalEditFrame.locator('section.panel').filter({has:originalEditFrame.getByRole('heading',{name:'Partidas manuales e importadas',exact:true})});
 assert.deepEqual(await manualPanel.getByLabel('Material',{exact:true}).evaluateAll(nodes=>nodes.map(n=>n.value)),['Perfil QA']);
 await originalEditFrame.getByLabel('Filtrar partidas manuales').selectOption('electrical');
 assert.deepEqual(await manualPanel.getByLabel('Material',{exact:true}).evaluateAll(nodes=>nodes.map(n=>n.value)),['Panel QA']);
 await originalEditFrame.getByLabel('Filtrar partidas manuales').selectOption('all');
 assert.equal(await manualPanel.getByLabel('Material',{exact:true}).count(),2);
 // Discipline filters are view-only: keep source indexes and historical unclassified assets.
 const writesBeforeFilters=originalEditWrites.length;
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'visuals'));
 const imageFilter=originalEditFrame.getByLabel('Filtrar imágenes por disciplina',{exact:true});
 await imageFilter.selectOption('civil');
 assert.equal(await originalEditFrame.locator('.ev-gallery-grid [data-ev-gallery-image]').count(),0);
 await imageFilter.selectOption('unclassified');
 assert.deepEqual(await originalEditFrame.locator('.ev-gallery-grid [data-ev-gallery-image]').evaluateAll(nodes=>nodes.map(n=>n.dataset.evGalleryImage)),['0']);
 await imageFilter.selectOption('all');
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'docs'));
 const documentFilter=originalEditFrame.getByLabel('Filtrar documentos por disciplina',{exact:true});
 await documentFilter.selectOption('civil');
 assert.equal(await originalEditFrame.getByText('Documento selectivo QA.txt',{exact:true}).count(),0);
 await documentFilter.selectOption('unclassified');
 assert.equal(await originalEditFrame.getByText('Documento selectivo QA.txt',{exact:true}).count(),1);
 await documentFilter.selectOption('all');
 assert.equal(originalEditWrites.length,writesBeforeFilters);
 assert.equal(await originalEditFrame.evaluate(()=>dirty),false);

 const commercialToggle=originalEditFrame.locator('#nav button[aria-controls="discipline-nav-commercial"]');if(await commercialToggle.getAttribute('aria-expanded')!=='true')await commercialToggle.click();
 await originalEditFrame.locator('#discipline-nav-commercial').getByRole('button',{name:/Presentación y ZIP/}).click();
 assert.equal(await originalEditFrame.getByRole('button',{name:'Guardar PDF',exact:true}).count(),0);assert.equal(await originalEditFrame.getByRole('button',{name:'Descargar ZIP',exact:true}).count(),0);
 const internalReportCalls=originalEditCalls.filter(([,p])=>p.includes('/assets/')).length;
 await originalEditFrame.getByLabel('Alcance del informe interno',{exact:true}).selectOption('civil');
 await originalEditFrame.getByRole('button',{name:'Vista previa interna por disciplina',exact:true}).click();
 const disciplinePreview=originalEdit.getByRole('dialog',{name:'Vista previa de informe',exact:true});await disciplinePreview.waitFor();
 const disciplineReportFrame=await (await originalEdit.waitForSelector('iframe[title="Documento de informe sin scripts"]')).contentFrame();
 await disciplineReportFrame.getByText('INFORME INTERNO · PRELIMINAR · NO AUTORIZADO PARA ENTREGA',{exact:true}).waitFor();
 assert.equal(await disciplineReportFrame.getByText('Perfil QA',{exact:true}).count(),1);
 assert.equal(await disciplineReportFrame.getByText('Panel QA',{exact:true}).count(),0);
 assert.equal(await disciplineReportFrame.getByText('Mano de obra QA',{exact:true}).count(),0);
 assert.equal(await disciplinePreview.getByRole('button',{name:'Imprimir / guardar PDF',exact:true}).count(),0);
 assert.equal(originalEditCalls.filter(([,p])=>p.includes('/assets/')).length,internalReportCalls);
 await disciplinePreview.getByRole('button',{name:'Cerrar / volver',exact:true}).click();
 await originalEditFrame.getByRole('button',{name:'ZIP privado por disciplina QA',exact:true}).click();
 const disciplineZipDialog=originalEdit.getByRole('dialog',{name:'Guardar archivo',exact:true});await disciplineZipDialog.waitFor();
 const priorRevision=originalRev;originalRev='qa-conflict-discipline';
 await disciplineZipDialog.getByRole('button',{name:'Descargar archivo',exact:true}).click();
 await disciplineZipDialog.getByRole('alert').getByText('La revisión cambió. Vuelve a abrir el proyecto antes de descargar.',{exact:true}).waitFor();
 originalRev=priorRevision;await disciplineZipDialog.getByRole('button',{name:'Cancelar',exact:true}).click();
 await originalEditFrame.waitForFunction(()=>!selectiveBusy);
 await originalEditFrame.getByRole('button',{name:'ZIP privado por disciplina QA',exact:true}).click();await disciplineZipDialog.waitFor();
 const disciplineZipDownload=originalEdit.waitForEvent('download');await disciplineZipDialog.getByRole('button',{name:'Descargar archivo',exact:true}).click();
 const disciplineZip=await disciplineZipDownload;assert.equal(disciplineZip.suggestedFilename(),'QA-PRIVADO-disciplina-inspection-p-civil.zip');
 const disciplineBytes=await readFile(await disciplineZip.path());assert.ok(disciplineBytes.includes(Buffer.from('Perfil QA')));assert.ok(!disciplineBytes.includes(Buffer.from('Panel QA')));assert.ok(!disciplineBytes.includes(Buffer.from('Mano de obra QA')));assert.ok(disciplineBytes.includes(Buffer.from(originalRev)));
 await originalEditFrame.waitForFunction(()=>!selectiveBusy);
 await originalEditFrame.getByRole('button',{name:'PDF privado por disciplina QA',exact:true}).click();
 const disciplinePdfDialog=originalEdit.getByRole('dialog',{name:'Vista previa de informe',exact:true});await disciplinePdfDialog.waitFor();
 assert.equal(await disciplinePdfDialog.getByRole('button',{name:'Descargar HTML',exact:true}).count(),0);
 await disciplinePdfDialog.getByRole('checkbox').check();const disciplinePdfDownload=originalEdit.waitForEvent('download');await disciplinePdfDialog.getByRole('button',{name:'Descargar PDF privado QA',exact:true}).click();
 assert.equal((await disciplinePdfDownload).suggestedFilename(),'QA-PRIVADO-disciplina-inspection-p-civil.pdf');await disciplinePdfDialog.getByRole('button',{name:'Cerrar / volver',exact:true}).click();
 await originalEditFrame.waitForFunction(()=>!selectiveBusy);
 assert.equal(originalEditCalls.filter(([,p])=>p.includes('/assets/')).length,internalReportCalls);

 const privatePdfButton=originalEditFrame.getByRole('button',{name:'PDF técnico privado QA',exact:true});try{await privatePdfButton.click({timeout:10000})}catch(e){console.error('SELECTIVE PDF UI DIAGNOSTIC',JSON.stringify(await originalEditFrame.evaluate(()=>({page,selectiveOutputs,selectiveBusy,dirty,pid,sid,heading:document.querySelector('#main h1')?.textContent,buttons:[...document.querySelectorAll('#main button')].map(b=>({text:b.textContent,hidden:b.getClientRects().length===0,disabled:b.disabled}))}))), 'iframe inert:',await originalEdit.locator('iframe[title="EV Pro Ingeniería original"]').getAttribute('inert'));throw e}const privatePdfDialog=originalEdit.getByRole('dialog',{name:'Vista previa de informe',exact:true});await privatePdfDialog.waitFor();assert.equal(await privatePdfDialog.getByRole('button',{name:'Descargar HTML',exact:true}).count(),0);await privatePdfDialog.getByRole('checkbox').check();const qaPdfDownload=originalEdit.waitForEvent('download');await privatePdfDialog.getByRole('button',{name:'Descargar PDF privado QA',exact:true}).click();assert.equal((await qaPdfDownload).suggestedFilename(),'QA-PRIVADO-informe-inspection-p.pdf');await privatePdfDialog.getByRole('button',{name:'Cerrar / volver',exact:true}).click();
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'projectBackup'));await originalEditFrame.getByRole('button',{name:'Copia ZIP privada QA',exact:true}).click();await originalEdit.getByRole('dialog',{name:'Guardar archivo',exact:true}).waitFor();const zipCopy=originalEdit.waitForEvent('download');await originalEdit.getByRole('button',{name:'Descargar archivo',exact:true}).click();const zipped=await zipCopy;assert.equal(zipped.suggestedFilename(),'QA-PRIVADO-proyecto-inspection-p.zip');const privateZipBytes=await readFile(await zipped.path());assert.equal(privateZipBytes.readUInt32LE(0),0x04034b50);assert.ok(privateZipBytes.includes(Buffer.from('Proyecto_privado.json')));assert.ok(privateZipBytes.includes(Buffer.from(addedRaw)));
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'versions'));await originalEditFrame.getByRole('button',{name:'Crear alternativa técnica QA',exact:true}).click();
 await originalEditFrame.locator('#modalForm input[name=name]').fill('Alternativa QA');await originalEditFrame.locator('#modalForm button[type=submit]').click();await originalEditFrame.waitForFunction(()=>!!selectiveAlternativePending&&!selectiveBusy);
 assert.equal(originalAlternativeWrites.length,1);await originalEditFrame.locator('#modalForm button[type=submit]').click();await originalEditFrame.waitForFunction(()=>!selectiveAlternativePending&&!selectiveBusy);
 assert.equal(originalAlternativeWrites.length,2);assert.deepEqual(originalAlternativeWrites[0],originalAlternativeWrites[1]);const alternativePayload=originalAlternativeWrites[1];assert.deepEqual(alternativePayload.snapshot.projects[0],originalConfirmed);assert.deepEqual(alternativePayload.snapshot.projects[1],originalSibling);assert.equal(alternativePayload.snapshot.projects[2].parentId,'inspection-p');assert.deepEqual(alternativePayload.snapshot.projects[2].sites[0].files,[]);assert.deepEqual(alternativePayload.snapshot.projects[2].sites[0].budget,[]);assert.equal(originalEditCalls.filter(([,p])=>p.endsWith('/inspection-c')).length,1);
 await originalEditFrame.getByRole('button',{name:'Consultar historial QA',exact:true}).click();await originalEditFrame.getByRole('heading',{name:'Historial de revisiones del expediente',exact:true}).waitFor();assert.equal(originalEditCalls.filter(([,p])=>p.endsWith('/history')).length,1);await originalEditFrame.locator('#modalForm button[type=submit]').click();
 await originalEditFrame.evaluate(()=>openProject(state.projects[0].id,'overview'));await originalEditFrame.getByRole('button',{name:'Contrato con el cliente',exact:true}).click();await originalEdit.getByRole('region',{name:'Contexto comercial selectivo QA'}).getByText('Presupuesto selectivo QA',{exact:false}).waitFor();await originalEdit.getByText('Estado contractual verificado',{exact:true}).waitFor();assert.equal(commercialContextReads,1);assert.equal(originalEditCalls.filter(([,p])=>p.endsWith('/inspection-c')).length,1);await originalEdit.getByLabel('Estado contractual QA').getByText('Aprobado para firma',{exact:true}).waitFor();assert.equal(await originalEdit.getByRole('button',{name:'Descargar ZIP comercial aprobado'}).count(),0);
 const qaCommercialZip=originalEdit.waitForEvent('download');await originalEdit.getByRole('button',{name:'Descargar ZIP comercial privado QA',exact:true}).click();const qaCommercialDownloaded=await qaCommercialZip;assert.equal(qaCommercialDownloaded.suggestedFilename(),'QA-PRIVADO-Bonaire-presupuesto-qa-commercial-quote-R1.zip');const qaCommercialBytes=await readFile(await qaCommercialDownloaded.path());assert.equal(qaCommercialBytes.readUInt32LE(0),0x04034b50);assert.ok(qaCommercialBytes.includes(Buffer.from('NO AUTORIZADA PARA ENTREGA')));assert.ok(!qaCommercialBytes.includes(Buffer.from('NO-EXPORTAR-QA')));assert.equal(originalEditCalls.filter(([,p])=>p.endsWith('/inspection-c')).length,1);
 const commercialRefresh=originalEdit.getByRole('button',{name:'↻ Actualizar',exact:true});scopedCommercialMode='foreign-contract';await commercialRefresh.click();await originalEdit.getByText('No se confirmó el estado contractual:',{exact:false}).waitFor();assert.equal(await originalEdit.getByText('Estado contractual verificado',{exact:true}).count(),0);
 scopedCommercialMode='foreign-link';await commercialRefresh.click();await originalEdit.getByText('Vinculación comercial ajena al proyecto.',{exact:true}).waitFor();assert.equal(await originalEdit.getByText('Presupuesto selectivo QA',{exact:false}).count(),0);assert.equal(originalEditCalls.filter(([method,p])=>method!=='GET'&&p.startsWith('/api/quotes/')).length,0);
 scopedCommercialMode='missing-disabled';await commercialRefresh.click();await originalEdit.getByText('Creación y vinculación V2 no habilitadas.',{exact:true}).waitFor();assert.equal(await originalEdit.getByRole('button',{name:'Crear vínculo comercial QA',exact:true}).count(),0);
 scopedCommercialMode='missing-enabled';await commercialRefresh.click();await originalEdit.getByLabel('Tipo de cliente',{exact:true}).selectOption('mipyme');await originalEdit.getByRole('button',{name:'Crear vínculo comercial QA',exact:true}).click();await originalEdit.getByText('Revisión desactualizada QA',{exact:false}).waitFor();assert.equal(qaDirectAttempts,1);
 assert.equal(await originalEdit.getByRole('button',{name:'Crear vínculo comercial QA',exact:true}).count(),0);await commercialRefresh.click();await originalEdit.getByLabel('Tipo de cliente',{exact:true}).selectOption('mipyme');await originalEdit.getByRole('button',{name:'Crear vínculo comercial QA',exact:true}).click();await originalEdit.getByText('Estado contractual verificado',{exact:true}).waitFor();assert.equal(qaDirectAttempts,2);assert.ok(!originalEditCalls.some(([method,p])=>method==='POST'&&p==='/api/studio/v1/projects'));assert.equal(await originalEdit.getByRole('button',{name:'Gestionar presupuesto e historial',exact:true}).count(),0);
 scopedCommercialMode='needs-registration';await commercialRefresh.click();await originalEdit.getByRole('button',{name:'Confirmar protección de vínculo',exact:true}).waitFor();assert.equal(await originalEdit.getByRole('region',{name:'Edición comercial V2 QA'}).count(),0);await originalEdit.getByRole('button',{name:'Confirmar protección de vínculo',exact:true}).click();await originalEdit.getByRole('region',{name:'Edición comercial V2 QA'}).waitFor();assert.equal(qaProtectAttempts,1);const scopedQuoteDialog=originalEdit.getByRole('dialog',{name:'Borrador interno de cotización'});await scopedQuoteDialog.waitFor();await scopedQuoteDialog.getByLabel('Asunto',{exact:true}).fill('Presupuesto interno V2 QA');await scopedQuoteDialog.getByRole('button',{name:'+ Añadir manualmente',exact:true}).click();await scopedQuoteDialog.getByLabel('Descripción',{exact:true}).fill('Panel QA V2');await scopedQuoteDialog.getByLabel('Cantidad',{exact:true}).fill('1');await scopedQuoteDialog.getByLabel('Precio unitario USD',{exact:true}).fill('100');await scopedQuoteDialog.getByRole('button',{name:'Guardar borrador del presupuesto',exact:true}).click();await scopedQuoteDialog.waitFor({state:'hidden'});assert.equal(scopedDraftWrites,1);assert.equal(await originalEdit.getByRole('button',{name:'Emitir cotización al cliente',exact:true}).count(),0);assert.equal(await originalEdit.getByRole('button',{name:'Registrar respuesta documentada',exact:true}).count(),0);scopedCommercialMode='valid';await commercialRefresh.click();await originalEdit.getByText('Estado contractual verificado',{exact:true}).waitFor();assert.equal(await originalEdit.getByRole('region',{name:'Edición comercial V2 QA'}).count(),0);
 await originalEdit.getByRole('button',{name:'Volver a ingeniería',exact:true}).click();await originalEditFrame.evaluate(()=>{site().name='Cambio estructural no autorizado';touch()});await originalEditFrame.evaluate(()=>manualSaveNow());assert.equal(originalEditWrites.length,4);assert.equal(await originalEditFrame.evaluate(()=>dirty),true);
 await originalEdit.getByRole('button',{name:'Salir de inspección',exact:true}).click();
 await originalEdit.getByRole('button',{name:'Consultar proyectos: Inspección QA',exact:true}).waitFor();
 assert.equal(await originalEdit.locator('iframe[title="EV Pro Ingeniería original"]').count(),0);
 assert.ok(!originalEditCalls.some(([,p])=>p.includes('/manifest')||p.includes('/unrelated-c')||p.endsWith('/qa-sibling')));
 assert.equal(originalEditCalls.filter(([,p])=>p==='/api/studio/v2/engineering/dossiers').length,2);
 await originalEdit.close();console.log('PASS integrated V2 directory to original selective QA edits, exact retry, preview, confirmed private copy and return to directory');
 // B2.3c.3 original material form: only the catalogue endpoint may write.
 const originalCatalogPage=await context.newPage(),originalCatalogCalls=[],originalCatalogWrites=[];
 originalCatalogPage.on('dialog',d=>d.accept());
 await originalCatalogPage.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;originalCatalogCalls.push([req.method(),p]);
  if(p==='/api/studio/v2/engineering/globals/catalog'){
   if(req.method()==='GET')return route.fulfill({json:{generation:'g1',kind:'catalog',revision:'catalog-r0',value:{library:[{id:'material-qa',name:'Panel original QA',family:'Solar',unit:'ud',privateExtra:123}],templates:[]}}});
   const op=req.postDataJSON();originalCatalogWrites.push(op);
   if(originalCatalogWrites.length===1)return route.fulfill({status:503,json:{error:'Confirmación original perdida QA'}});
   return route.fulfill({json:{ok:true,revision:op.revision,currentRevision:op.revision,replayed:true}});
  }
  if(req.method()==='GET'&&p==='/api/studio/v2/engineering/globals/preferences')return route.fulfill({json:{generation:'g1',kind:'preferences',revision:'prefs-r1',value:{__evStudioPrefs:{autoSaveEnabled:false}}}});
  if(req.method()==='GET'&&p==='/api/studio/v2/engineering/dossiers/inspection-c')return route.fulfill({json:{generation:'g1',revision:'inspection-r1',snapshot:inspectionSnapshot}});
  return route.fulfill({status:403,json:{error:'Escritura ajena al catálogo'}});
 });
 await originalCatalogPage.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?inspect=inspection-c&globals=1&catalogwrite=1');
 const originalCatalogFrame=await (await originalCatalogPage.waitForSelector('iframe[title="EV Pro Ingeniería original"]')).contentFrame();
 await originalCatalogFrame.waitForFunction(()=>typeof offlineReady!=='undefined'&&offlineReady&&!!centralAccount,{},{timeout:30000});
 await originalCatalogFrame.evaluate(()=>{nav('library');libDialog('material-qa')});
 await originalCatalogFrame.locator('#modalForm input[name="name"]').fill('Panel original actualizado QA');
 await originalCatalogFrame.locator('#modalForm button[type="submit"]').click();
 assert.equal(await originalCatalogFrame.evaluate(()=>scopedCatalogDirty&&!dirty),true);
 await originalCatalogFrame.evaluate(()=>manualSaveNow());assert.equal(await originalCatalogFrame.evaluate(()=>!!scopedCatalogPending),true);
 await originalCatalogFrame.evaluate(()=>manualSaveNow());assert.equal(await originalCatalogFrame.evaluate(()=>pendingSave()),false);
 assert.deepEqual(originalCatalogWrites[0],originalCatalogWrites[1]);assert.equal(originalCatalogWrites[0].value.library[0].privateExtra,123);
 assert.equal(originalCatalogWrites[0].value.library[0].name,'Panel original actualizado QA');
 await originalCatalogFrame.evaluate(async()=>{state.projects[0].sites[0].work=70;touch();await manualSaveNow()});
 assert.equal(await originalCatalogFrame.evaluate(()=>pendingSave()),true);
 assert.ok(originalCatalogCalls.filter(([method])=>method==='PUT').every(([,p])=>p==='/api/studio/v2/engineering/globals/catalog'));
 assert.equal(originalCatalogWrites.length,2);
 await originalCatalogPage.getByRole('button',{name:'Salir de inspección',exact:true}).click();await originalCatalogPage.getByText('exit',{exact:true}).waitFor();await originalCatalogPage.close();
 console.log('PASS B2.3c original catalog forms: exact retry, private fields retained, no dossier write');
 // Full business operation views, with isolated read fixtures and no production writes.
 const modules=await context.newPage();let moreState='error',proposalState='success',tariffState='success';const modulePosts=[];
 await modules.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;
  const reply=(json,status=200)=>route.fulfill({status,json});
  if(req.method()==='POST'){modulePosts.push({path,body:req.postDataJSON()});if(path==='/api/studio/v1/publication-proposals'){if(proposalState==='denied')return reply({error:'Permiso de publicación retirado QA'},403);proposalState='error';return reply({ok:true})}return reply({error:'Escritura no autorizada en QA'},405);}
  if(path==='/api/warehouse/items'){
   if(u.searchParams.has('after'))return moreState==='error'?reply({error:'Paginación temporal QA'},503):moreState==='denied'?reply({error:'Permiso retirado QA'},403):reply({items:[{id:'item2',name:'Batería QA',unit:'unit',on_hand_milli:1000}],next:'tail'});
   return reply({items:[{id:'item1',name:'Panel inventariado QA',unit:'unit',on_hand_milli:2000}],next:'page2'});
  }
  if(path==='/api/warehouse/procurement/suppliers')return reply({suppliers:[{id:'supplier1',name:'Proveedor completo QA',country:'China',active:1}],next:null});
  if(path==='/api/warehouse/procurement/orders')return reply({orders:[{id:'order1',reference:'Pedido completo QA',supplier_name:'Proveedor QA',status:'ordered',incoterm:'FOB',total_minor:15000,currency:'USD'}],next:null});
  if(path==='/api/warehouse/catalog')return reply({products:[],next:null});
  if(path==='/api/warehouse/procurement/shortages/p1')return reply({requirements:[],next:null});
  if(path==='/api/business-finance/projects/p1')return reply({receivable:null,obligations:[],uninvoicedCommitments:[]});
  if(path==='/api/quotes/tariffs/manage')return tariffState==='error'?reply({error:'Tarifario no disponible QA'},503):reply({tariffs:tariffState==='empty'?[]:[{code:'qa_tariff',revision:1,name:'Tarifa completa QA',unit:'unit',sale_cents:500,cost_cents:300,active:1}],next:null});
  if(path==='/api/quotes/tariffs/manage/services')return reply({services:[],next:null});
  if(path==='/api/studio/v1/publication-proposals')return proposalState==='error'?reply({error:'Listado no disponible QA'},503):reply({proposals:[],next:null});
  return reply({error:'Ruta no simulada QA'},404);
 });
 await modules.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?commercial=operations');
 const tab=name=>modules.getByRole('button',{name,exact:true}).click();
 await modules.getByText('Panel inventariado QA',{exact:true}).waitFor();await captureCommercial(modules,'full-inventory');
 await tab('Cargar más');await modules.getByText('Paginación temporal QA',{exact:false}).waitFor();assert.ok(await modules.getByRole('button',{name:'Cargar más',exact:true}).isEnabled());await captureCommercial(modules,'inventory-page-error');
 moreState='success';await tab('Cargar más');await modules.getByText('Batería QA',{exact:true}).waitFor();assert.equal(await modules.getByText('Panel inventariado QA',{exact:true}).count(),1);
 moreState='denied';await tab('Cargar más');await modules.getByText('Permiso retirado QA',{exact:true}).waitFor();assert.equal(await modules.getByText('Panel inventariado QA',{exact:true}).count(),0);assert.equal(await modules.getByText('Batería QA',{exact:true}).count(),0);await captureCommercial(modules,'inventory-revoked');
 await tab('Proveedores');await modules.getByText('Proveedor completo QA',{exact:true}).waitFor();await captureCommercial(modules,'full-suppliers');await tab('Registrar proveedor');await modules.getByRole('textbox',{name:'País',exact:true}).waitFor();await captureCommercial(modules,'supplier-form');
 await tab('Compras');await modules.getByText('Pedido completo QA · Proveedor QA',{exact:true}).waitFor();await captureCommercial(modules,'full-orders');
 await tab('Catálogo Bonaire');await modules.getByText('No hay registros disponibles.',{exact:true}).waitFor();await captureCommercial(modules,'warehouse-catalog-empty');
 await tab('Faltantes');await modules.getByLabel('Proyecto',{exact:true}).selectOption('p1');await modules.getByText('No hay registros disponibles.',{exact:true}).waitFor();await captureCommercial(modules,'shortages-empty');
 await tab('Economía');await modules.getByLabel('Proyecto',{exact:true}).selectOption('p1');await modules.getByText('No consta contrato aceptado.',{exact:true}).waitFor();await captureCommercial(modules,'full-finance');
 await tab('Tarifas y precios');await modules.getByText('Tarifa completa QA · unit',{exact:true}).waitFor();await captureCommercial(modules,'full-tariffs');await tab('Nueva tarifa');await modules.getByLabel('Código único',{exact:true}).waitFor();await captureCommercial(modules,'tariff-form');await tab('Cancelar');
 tariffState='error';await tab('Actualizar');await modules.getByText('Tarifario no disponible QA',{exact:true}).waitFor();assert.equal(await modules.getByText('Tarifa completa QA · unit',{exact:true}).count(),0);await captureCommercial(modules,'tariff-error');
 tariffState='empty';await tab('Actualizar');await modules.getByText('No hay tarifas definidas.',{exact:false}).waitFor();await captureCommercial(modules,'tariff-empty');
 await tab('Publicaciones');await modules.getByText('No hay sugerencias registradas.',{exact:true}).waitFor();await captureCommercial(modules,'publication-empty');
 await modules.getByLabel('Proyecto',{exact:true}).selectOption('p1');await modules.getByLabel('Tipo',{exact:true}).selectOption('gallery');await modules.getByLabel('Título',{exact:true}).fill('Galería ficticia QA');await modules.getByLabel('Referencia del consentimiento documentado',{exact:true}).fill('Consentimiento ficticio QA');await captureCommercial(modules,'publication-form');
 await tab('Guardar sugerencia interna');await modules.getByText('Sugerencia guardada para revisión interna. No se ha publicado nada.',{exact:true}).waitFor();await modules.getByText('Registro confirmado; no se pudo actualizar el listado.',{exact:false}).waitFor();assert.equal(modulePosts.length,1);await captureCommercial(modules,'publication-confirmed-refresh-error');
 proposalState='denied';await tab('Actualizar sugerencias');await modules.getByText('No hay sugerencias registradas.',{exact:true}).waitFor();await modules.getByLabel('Título',{exact:true}).fill('Propuesta revocada QA');await modules.getByLabel('Referencia del consentimiento documentado',{exact:true}).fill('Autorización de prueba QA');await tab('Guardar sugerencia interna');await modules.getByText('Permiso de publicación retirado QA',{exact:true}).waitFor();assert.equal(await modules.getByLabel('Título',{exact:true}).count(),0);assert.equal(await modules.getByLabel('Proyecto',{exact:true}).isEnabled(),false);await captureCommercial(modules,'publication-write-revoked');
 await modules.close();if(process.env.EV_VISUAL_EVIDENCE)await writeFile(process.env.EV_VISUAL_EVIDENCE+'/commercial-visual-coverage.json',JSON.stringify(commercialVisual,null,2));
 console.log('PASS full commercial modules: stock pagination retry and denied, suppliers, orders, catalogue, shortages, finance, tariffs, publication confirmation separated from refresh');

 // Administration: assignment controls fail closed when the list is unavailable.
 const management=await context.newPage();let assignmentStatus=503,assigned=false;const managementWrites=[];
 await management.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,reply=(json,status=200)=>route.fulfill({status,json});
  if(path==='/api/admin/users')return reply({users:[{id:'staff1',email:'staff-qa@example.invalid',role:'operator',is_active:1}]});
  if(path==='/api/studio/v1/admin/members')return reply({members:[{user_id:'staff1',role:'worker',active:1}],next:null});
  if(path==='/api/studio/v1/projects/p1/assignments')return assignmentStatus===200?reply({assignments:assigned?[{user_id:'staff1'}]:[],next:null}):reply({error:'Asignaciones no disponibles QA'},assignmentStatus);
  if(path==='/api/studio/v1/projects/p1/assignments/staff1'&&['PUT','DELETE'].includes(req.method())){managementWrites.push(req.method());assigned=req.method()==='PUT';return reply({changed:true});}
  return reply({error:'Ruta no simulada QA'},404);
 });
 await management.goto('http://127.0.0.1:5173/tests/fixtures/studio-parity.html?commercial=management');
 await management.getByLabel('Cuenta central',{exact:true}).selectOption('staff1');
 await management.getByLabel('Proyecto',{exact:true}).selectOption('p1');
 await management.getByText('Asignaciones sin verificar.',{exact:false}).waitFor();assert.ok(await management.getByRole('button',{name:'Asignar al proyecto',exact:true}).isDisabled());assert.equal(managementWrites.length,0);await captureCommercial(management,'management-unverified');
 assignmentStatus=200;await management.getByRole('button',{name:'Consultar personal y asignaciones',exact:true}).click();await management.getByText('Asignaciones consultadas: 0',{exact:true}).waitFor();await captureCommercial(management,'management-ready');
 await management.getByRole('button',{name:'Asignar al proyecto',exact:true}).click();await management.getByText('Asignación confirmada.',{exact:true}).waitFor();await management.getByText('Asignaciones consultadas: 1',{exact:true}).waitFor();await captureCommercial(management,'management-assigned');
 await management.getByRole('button',{name:'Retirar asignación',exact:true}).click();await management.getByText('Asignación retirada.',{exact:true}).waitFor();assert.deepEqual(managementWrites,['PUT','DELETE']);
 await management.close();if(process.env.EV_VISUAL_EVIDENCE)await writeFile(process.env.EV_VISUAL_EVIDENCE+'/commercial-visual-coverage.json',JSON.stringify(commercialVisual,null,2));
 console.log('PASS management: unverified assignments block writes, verified assignment and removal');


}finally{await browser.close()}

