// Real production bundle, real AdminPage + renderer + ProView, synthetic API.
// All requests are intercepted; no client records, credentials or production writes.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const host='https://bnergiv.com',token='synthetic.navigation.only';
const generation='synthetic-generation',dossier='synthetic-dossier',projectId='synthetic-project',site='synthetic-site';
const user={id:'synthetic-admin',email:'synthetic@example.invalid',role:'admin'};
const company={phone:'5550100',contact:'Contacto inicial',contacts:[],id:dossier,name:'Expediente sintético',type:'Empresa privada',archived:false};
const project={id:projectId,companyId:dossier,name:'Proyecto sintético',type:'Personalizado',status:'Borrador',version:'Revisión 1',sites:[{id:site,name:'Instalación principal',modules:['Fotovoltaica'],materials:[{id:'rfq-material',name:'Perfil QA',unit:'ud',qty:3,brand:'Marca QA',model:'M1',cost:999,note:'PRIVATE_RFQ_TEST'}],images:[],files:[],disciplineScope:{electrical:true,civil:true,development:true}}]};
const index={generation,indexRevision:0,items:[{id:dossier,name:company.name,type:company.type,archived:0,projectCount:1}],next:null};
const calls=[],errors=[],unexpected=[],mutations=[];
 const catalog={library:[{id:'material-demo',name:'Inversor de prueba',family:'Inversores',brand:'Marca demo',model:'INV-5',unit:'ud',verified:true},{id:'material-demo-2',name:'Perfil de prueba',family:'Estructuras',brand:'Marca civil',model:'PF-3',unit:'m',verified:false},{id:'shared-protected',name:'ProView privado de prueba',proviewFormat:'ev-proview-shared-v1'}],templates:[{id:'template-demo',name:'Solar híbrido de prueba',type:'Solar híbrido',modules:['Fotovoltaica','Baterías']}]};
let projectRevision='r1';let dossierRevision='r1',dossierSnapshot={company,projects:[project]};
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'allow'});
 await context.addInitScript(({host,token})=>{if(window===window.top&&location.origin===host)sessionStorage.setItem('energia_vital_admin_session',token)},{host,token});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
  if(p.startsWith('/api/')){
   calls.push({p,m});const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'}});
   if(m==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'}});
   if(p==='/api/auth/admin/me'||p==='/api/studio/v1/me')return reply({user});
   if(p==='/api/studio/v2/engineering/globals/catalog'&&m==='GET')return reply({generation,kind:'catalog',revision:'catalog-r1',value:catalog});
   if(p==='/api/studio/v2/engineering/dossiers')return reply(index);
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects')return reply({...index,items:[{id:projectId,name:project.name,status:project.status}]});
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects/'+projectId)return reply({generation,dossier,revision:projectRevision,project});
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/mutations'&&m==='POST'){const op=req.postDataJSON();assert.equal(op.expected,dossierRevision);assert.equal(op.action,'update');assert.equal(op.snapshot.company.id,dossier);mutations.push(op);dossierRevision=op.revision;dossierSnapshot=op.snapshot;return reply({ok:true,revision:op.revision,currentRevision:op.revision,deleted:false})}
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier)return reply({generation,revision:dossierRevision,snapshot:dossierSnapshot});
   if(p.startsWith('/api/admin/requests'))return reply({requests:[],total:0,pending_count:0});
   unexpected.push(p);return reply({error:'Synthetic route unavailable'},404);
  }
  if(url.origin!==host)return route.abort('blockedbyclient');
  let file=p==='/'||p==='/admin'||p.startsWith('/admin/')?resolve(root,'index.html'):resolve(root,'.'+decodeURIComponent(p));
  assert.ok(file.startsWith(resolve(root)+sep),'Static path outside dist');
  try{return await route.fulfill({status:200,contentType:types[extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{return route.fulfill({status:404,body:'Not found'})}
 });
 await page.goto(host+'/admin/ev-pro-studio');
 await page.getByRole('heading',{name:'Panel principal',exact:true}).waitFor();
 await page.getByRole('button',{name:'Crear expediente',exact:true}).click();
 const createForm=page.locator('dialog[open]'),province=createForm.getByLabel('Provincia',{exact:true}),town=createForm.getByLabel('Municipio',{exact:true});
 assert.equal(await town.isDisabled(),true);
 assert.equal(await createForm.getByLabel('Representante').count(),0);
 const legacyJS=await readFile(resolve(root,'studio-engineering/app.js'),'utf8');
 const territories=JSON.parse(legacyJS.match(/const CUBA_TERRITORIES=(.+);/)[1]);
 assert.equal(await province.locator('option').count(),17);
 let total=0;
 for(const [name,towns] of Object.entries(territories)){
  await province.selectOption(name);
  assert.deepEqual((await town.locator('option').allTextContents()).slice(1),towns);
  total+=towns.length;
 }
 assert.equal(total,168);assert.equal(await town.inputValue(),'Isla de la Juventud');
 await province.selectOption('La Habana');assert.equal(await town.inputValue(),'');
 await town.selectOption('Playa');await province.selectOption('Artemisa');assert.equal(await town.inputValue(),'');
 await createForm.getByLabel('Tipo de expediente',{exact:true}).selectOption('Empresa estatal');
 await createForm.getByLabel('Categoría empresarial',{exact:true}).selectOption('Transporte');
 await createForm.getByLabel('Usar el nombre del expediente',{exact:false}).check();
 assert.equal(await createForm.getByLabel('Nombre comercial',{exact:true}).count(),0);
 await town.selectOption('Mariel');
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-territories.png'})}
 await createForm.getByRole('button',{name:'Cancelar'}).click();
 assert.equal(mutations.length,0);
 console.log('PASS dossier fields, 168 municipalities and cancellation without mutation');
 const nav=page.getByRole('complementary',{name:'Navegación de EV Pro Studio'});
 await nav.getByRole('button',{name:'Expedientes',exact:true}).click();
 await page.getByRole('button',{name:'Opciones del expediente Expediente sintético'}).click();
 await page.locator('.ev-action-sheet[open]').getByText('Ver proyectos del expediente').click();
 const detail=page.locator('.ev-v2-detail-hero');
 await detail.waitFor();
 assert.match(await detail.innerText(),/Expediente sintético/);
 assert.equal(await nav.getByRole('button',{name:'Expedientes',exact:true}).getAttribute('aria-current'),'page');
 const contacts=page.getByRole('region',{name:'Información de contacto'});
 await contacts.getByText('5550100',{exact:true}).waitFor();
 assert.ok(await contacts.locator('.ev-v2-contact-grid').evaluate(el=>getComputedStyle(el).display==='grid'));
 const cards=page.locator('.ev-v2-project-card');
 assert.equal(await cards.count(),1);
 assert.ok(await cards.first().locator('.ev-v2-project-actions').evaluate(el=>getComputedStyle(el).display==='grid'));
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-dossier-detail.png',fullPage:true});}
 await page.locator('.ev-v2-project-card .ev-more').click();
 await page.locator('.ev-action-sheet[open]').getByText('Enviar resumen del proyecto').click();
 const share=page.locator('.ev-action-sheet[open]');
 const summary=await share.locator('textarea').inputValue();
 assert.ok(summary.includes(project.name)&&!summary.includes('5550100')&&!summary.includes('Contacto inicial'));
 await share.getByLabel('Cerrar opciones').click();
 await page.getByRole('button',{name:'Abrir proyecto',exact:true}).click();
 const legacy=page.frameLocator('iframe[title="EV Pro Ingeniería original"]');
 await legacy.getByRole('heading',{name:project.name,exact:true}).waitFor({timeout:45000});
 assert.ok(await legacy.getByText('Ingeniería eléctrica',{exact:true}).first().isVisible());
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-original-project.png'});}
 await legacy.locator('[aria-controls="discipline-nav-commercial"]').click();
 await legacy.locator('#discipline-nav-commercial').getByRole('button',{name:'Presentación y ZIP',exact:false}).click();
 await legacy.getByLabel('Tipo de informe privado',{exact:true}).selectOption('technical');
 await legacy.getByRole('button',{name:'Solicitud a proveedor (RFQ)',exact:true}).click();
 await legacy.getByRole('button',{name:'Preparar vista previa',exact:true}).click();
 const output=page.getByRole('dialog',{name:'Vista previa de informe'});
 await output.waitFor();
 const doc=page.frameLocator('iframe[title="Documento de informe sin scripts"]');
 await doc.getByRole('heading',{name:'Energía Vital · Solicitud preliminar de cotización EXW'}).waitFor();
 assert.match(await doc.locator('body').innerText(),/Perfil QA/);
 assert.doesNotMatch(await doc.locator('body').innerText(),/PRIVATE_RFQ_TEST|999/);
 assert.equal(await output.getByRole('button',{name:'Descargar HTML'}).isDisabled(),true);
 assert.equal(await output.getByRole('button',{name:'Descargar Excel RFQ',exact:true}).isDisabled(),true);
 assert.equal(await output.getByRole('button',{name:'Descargar ZIP RFQ',exact:true}).isDisabled(),true);
 await output.getByRole('checkbox').check();
 // Stale revision cannot be downloaded, even after the explicit review.
 projectRevision='r2';
 await output.getByRole('button',{name:'Descargar HTML'}).click();
 await output.getByRole('alert').filter({hasText:'La revisión cambió'}).waitFor();
 projectRevision='r1';
 for(const [label,extension] of [['Descargar Excel RFQ','.xlsx'],['Descargar ZIP RFQ','.zip']]){
  const pending=page.waitForEvent('download');await output.getByRole('button',{name:label,exact:true}).click();const file=await pending;assert.ok(file.suggestedFilename().endsWith(extension));const bytes=await readFile(await file.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(!bytes.includes(Buffer.from('PRIVATE_RFQ_TEST')));
 }
 projectRevision='r2';await output.getByRole('button',{name:'Descargar ZIP RFQ',exact:true}).click();await output.getByRole('alert').filter({hasText:'La revisión cambió'}).waitFor();projectRevision='r1';
 await output.getByRole('button',{name:'Cerrar / volver',exact:true}).click();
 await legacy.locator('[aria-controls="discipline-nav-civil"]').click();
 await legacy.locator('#discipline-nav-civil').getByRole('button',{name:'EV ProView · Diseño 2D/3D'}).click();
 const designer=page.frameLocator('iframe[title="ProView"]');
 await designer.locator('#drawing').waitFor({timeout:45000});
 assert.equal(await page.locator('iframe[title="EV Pro Ingeniería original"]').count(),0);
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-integrated-proview.png'});
 assert.equal(calls.filter(x=>x.p.includes('/engineering/manifest')).length,0,'Must never load V1 global manifest');
 assert.equal(calls.filter(x=>['PUT','POST','PATCH','DELETE'].includes(x.m)).length,0,'Navigation must not write');
 assert.equal(context.serviceWorkers().length,0,'Synthetic navigation must not register service workers');
 assert.deepEqual(errors,[]);
 console.log('PASS real production AdminPage: dashboard, dossier, original scoped editor, integrated civil ProView entry, zero V1 reads and zero writes; synthetic API.');
 // Confirm returning to the original dossier obtains its current revision, then edit
 // only synthetic contact and project records through the actual production UI.
 await page.getByRole('button',{name:'Cerrar editor',exact:true}).click();
 await legacy.getByRole('heading',{name:project.name,exact:true}).waitFor({timeout:45000});
 await page.getByRole('button',{name:'Volver a expedientes',exact:true}).click();
 await page.getByRole('button',{name:'Editar expediente',exact:true}).waitFor({timeout:45000});
 assert.ok(calls.filter(x=>x.p==='/api/studio/v2/engineering/dossiers/'+dossier&&x.m==='GET').length>=2);
 await page.getByRole('button',{name:'Editar expediente',exact:true}).click();
 const modal=page.locator('dialog[open]');
 await modal.getByLabel('Provincia',{exact:true}).selectOption('La Habana');
 await modal.getByLabel('Municipio',{exact:true}).selectOption('Playa');
 await modal.getByLabel('Teléfono / WhatsApp',{exact:true}).fill('5550123');
 await modal.getByRole('button',{name:'+ Contacto',exact:true}).click();
 await modal.getByLabel('Nombre',{exact:true}).last().fill('Contacto QA');
 await modal.getByLabel('Cargo',{exact:true}).last().fill('Técnico QA');
 await modal.getByLabel('Teléfono / correo',{exact:true}).fill('test@example.invalid');
 await modal.getByRole('button',{name:'Confirmar',exact:true}).click();
 await modal.waitFor({state:'hidden'});
 assert.equal(mutations.length,1);assert.equal(dossierSnapshot.company.phone,'5550123');assert.equal(dossierSnapshot.company.province,'La Habana');assert.equal(dossierSnapshot.company.municipality,'Playa');assert.equal(dossierSnapshot.company.contacts[0].name,'Contacto QA');
 await page.getByRole('button',{name:'Nuevo proyecto',exact:true}).click();
 await modal.getByLabel('Nombre del registro',{exact:true}).fill('Proyecto multiinstalación QA');
 await modal.getByLabel('Tipo de proyecto',{exact:true}).selectOption('Aislado');
 await modal.getByLabel('Objetivo',{exact:true}).fill('Suministro independiente');
 await modal.getByLabel('Instalación principal',{exact:true}).fill('Sede principal');
 await modal.getByRole('button',{name:'+ Agregar instalación',exact:true}).click();
 await modal.getByLabel('Instalación adicional 1',{exact:true}).fill('Sucursal');
 await modal.getByLabel('Obra civil',{exact:true}).check();
 await modal.getByRole('button',{name:'Confirmar',exact:true}).click();await modal.waitFor({state:'hidden'});
 assert.equal(mutations.length,2);const added=dossierSnapshot.projects.find(p=>p.name==='Proyecto multiinstalación QA');
 assert.equal(added.type,'Aislado');assert.equal(added.objective,'Suministro independiente');assert.deepEqual(added.sites.map(s=>s.name),['Sede principal','Sucursal']);assert.notEqual(added.sites[0].id,added.sites[1].id);assert.ok(added.sites.every(s=>s.modules.includes('Obra civil')));assert.deepEqual(mutations[1].added,[added.id]);
 for(const s of added.sites){assert.deepEqual(s.materials,[]);assert.equal(s.autoMaterials,false);assert.deepEqual(s.budget,[])}
 assert.deepEqual(errors,[]);console.log('PASS restored dossier contact management and multi-installation project creation with synthetic revision receipts.');
 await page.getByRole('button',{name:'Volver al directorio',exact:true}).click();
 await nav.getByRole('button',{name:'Biblioteca técnica',exact:true}).click();
 const library=page.locator('.ev-v2-catalog');
 await library.getByText('Inversor de prueba',{exact:true}).waitFor();
 assert.equal(await library.locator('.ev-v2-catalog-grid .ev-original-record').count(),2);
 assert.match(await library.innerText(),/Marca demo.*INV-5/);
 assert.match(await library.innerText(),/Verificada/);
 assert.doesNotMatch(await library.innerText(),/ProView privado de prueba/);
 const search=library.getByRole('textbox',{name:'Buscar referencia del catálogo'});
 await search.fill('marca civil');
 assert.equal(await library.locator('.ev-v2-catalog-grid .ev-original-record').count(),1);
 await search.fill('');
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-library.png',fullPage:true});
 await library.getByRole('button',{name:'Plantillas',exact:true}).click();
 await library.getByText('Solar híbrido de prueba',{exact:true}).waitFor();
 assert.match(await library.innerText(),/Fotovoltaica · Baterías/);
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-templates.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 assert.equal(await library.locator('.ev-v2-catalog-grid').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-templates-mobile.png',fullPage:true});
 assert.equal(mutations.length,2,'Catalog navigation must not mutate dossiers');
 assert.equal(calls.filter(x=>x.p.includes('/globals/catalog')&&x.m!=='GET').length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS styled dossier, catalog cards, search, templates and mobile layout without catalog writes');
}finally{await browser.close()}
