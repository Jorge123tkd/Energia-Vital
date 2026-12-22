// Real production bundle, real AdminPage + renderer + ProView, synthetic API.
// All requests are intercepted; no client records, credentials or production writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createScene,objectFromMaterial} from '../src/lib/proview/geometry.js';
import {createMaterialLibrary} from '../src/lib/proview/material-library.js';
import {encodeProject} from '../src/lib/proview/project-package.js';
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
let engineeringEdit=false,saveCount=0,contractPreviewCase=false;let projectRevision='r1';let dossierRevision='r1',dossierSnapshot={company,projects:[project]};
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
const csp=(await readFile(resolve(root,'_headers'),'utf8')).split('/proview/*').at(-1).match(/Content-Security-Policy: (.+)/)?.[1];
assert.ok(csp?.includes("script-src 'self'"));
let asset=null,unavailable=false;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'allow',hasTouch:true});
 await context.addInitScript(({host,token})=>{if(window===window.top&&location.origin===host)sessionStorage.setItem('energia_vital_admin_session',token)},{host,token});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
  if(p.startsWith('/api/')){
   calls.push({p,m});const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'}});
   if(m==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'}});
   if(m==='GET'&&p==='/api/admin-customers/requests')return reply({requests:['simple','protegida'].map(id=>({id,title:'Solicitud '+id,description:'Evaluación sintética',type:'installation',created_at:'2026-01-01T10:00:00Z',status:'pending',name:'Prueba'})),total:2,pending_count:2});
   if(m==='GET'&&p.endsWith('/removal'))return reply({title:'Revisión',version:'revision',hidden:false,related:[{label:'Citas',n:1}],locked:p.includes('protegida')?[{label:'Presupuestos',n:1}]:[]});
   if(m==='GET'&&p==='/api/quotes/contracts/quoteQA'){
    if(!contractPreviewCase)return reply({quote:{id:'quoteQA',request_id:'qa',status:'approved_internal'},draft:{},issued:null,signed:null,approved:null});
    const terms={subject:'Instalación sintética',document_date:'2026-01-02',supplier:'Prestador sintético',customer:'Cliente sintético',site:'Sitio sin datos reales',scope:'Montaje de prueba',schedule:'Acuerdo de prueba',obligations:'Obligaciones de prueba',changes:'Cambios de prueba',delivery:'Entrega de prueba',warranty:'Garantía de prueba',payment:'Pago de prueba'};
    return reply({quote:{id:'quoteQA',request_id:'qa',status:'approved_internal',customer_type:'empresa_privada',customer_name:'Cliente sintético',title:'Presupuesto de prueba',version_no:1,currency:'USD',subtotal_cents:150000,taxes_cents:0,freight_cents:0,discount_cents:0,total_cents:150000,items:[{description:'Montaje',quantity:1,unit_price_usd_cents:150000,line_total_usd_cents:150000}]},draft:{reference:'CTR-PRUEBA',revision:1,edit_token:'token-demo',created_at:'2026-01-02T00:00:00Z',terms},issued:null,signed:null,approved:null})
   }
   if(m==='GET'&&['/api/admin/extras/request-categories','/api/admin/categories'].includes(p))return reply({categories:[{id:'sx',name:'Solar demo',legacy_type:'installation',is_active:1,sort_order:1},{id:'sy',name:'Eólica demo',legacy_type:'repair',is_active:0,sort_order:2}]});
   if(m==='GET'&&p==='/api/admin/gallery')return reply({gallery:[]});
   if(m==='GET'&&p==='/api/admin/settings')return reply({settings:[]});
   if(m==='GET'&&p==='/api/admin/extras/gallery/categories')return reply({categories:[]});
   if(m==='GET'&&p==='/api/admin/products')return reply({products:page.url().includes('ev-pro-studio')?[{id:'web-demo',name:'Panel comercial QA',brand:'Solar',model:'QA-600',price:150,currency:'USD',category_id:'sx',is_active:1}]:[]});
   if(m==='GET'&&p==='/api/admin/services')return reply({services:[]});
   if(m==='GET'&&p==='/api/admin/checkout')return reply({version:1,currency:'USD',online:false,manual:false,connected:false});
   if(m==='GET'&&p==='/api/admin/orders')return reply({orders:[],more:false});
   if(m==='GET'&&p==='/api/admin/checkout/connections')return reply({enabled:true,providers:[{provider:'paypal',configured:true,revision:1,connected:true}]});
   if(p==='/api/warehouse/procurement/suppliers'&&m==='GET')return reply({suppliers:[],next:null});
   if(p.startsWith('/api/admin/economy/')&&m==='GET')return reply({items:[],next:null});
   if(p==='/api/quotes/tariffs/manage'&&m==='GET')return reply({tariffs:[{code:'labor',category:'labor',revision:1,name:'Montaje',unit:'hour',sale_cents:2000,cost_cents:700,active:1}],next:null});
   if(p==='/api/quotes/tariffs/manage/services')return reply({services:[],next:null});
   if(p==='/api/quotes/contracts/project/'+projectId)return reply({project_id:projectId,request_id:'qa'});
   if(p==='/api/finance/requests/qa')return reply({request_id:'qa',summary:{report_count:1},truncated:{reports:false},reports:[{id:'a',request_id:'qa',amount_usd_cents:90000,reported_on:'2026-01-07',verification_status:'verified_manual'}]});
   if(p==='/api/quotes/requests/qa')return reply({request_id:'qa',truncated:false,versions:[{request_id:'qa',currency:'USD',total_cents:150000,items:[{description:'Montaje (hour)',quantity:25,unit_price_usd_cents:2000,line_total_usd_cents:50000},{description:'Panel',line_total_usd_cents:100000}],id:'quoteQA',title:'Presupuesto de prueba',version_no:1,status:'approved_internal',created_at:'2026-01-02T00:00:00Z',reviewed_at:'2026-01-03T00:00:00Z'}]});
   if(p==='/api/studio/v1/catalog')return reply({products:[{id:'web-demo',name:'Panel comercial QA',brand:'Solar',model:'QA-600'}],hasMore:false});
   if(p==='/api/quotes/contracts/project/'+projectId+'/capabilities')return reply({project_id:projectId,mode:'v2',request_id:'qa',can_edit_drafts:contractPreviewCase,can_deliver:false});
   if(p==='/api/studio/v1/admin/members')return reply({members:[],next:null});
   if(p==='/api/admin/users')return reply({users:[]});
   if(p==='/api/auth/admin/me'||p==='/api/studio/v1/me')return reply({user});
   if(p==='/api/studio/v2/engineering/globals/catalog'&&m==='GET')return reply({generation,kind:'catalog',revision:'catalog-r1',value:catalog});
   if(asset&&m==='GET'&&p==='/api/studio/v1/engineering/assets/'+asset.hash)return unavailable?reply({error:'Adjunto temporalmente inaccesible'},503):reply({data:asset.data});
   if(p==='/api/studio/v2/engineering/dossiers')return reply(index);
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects')return reply({...index,items:[{id:projectId,name:project.name,status:project.status}]});
   if(m==='PUT'&&engineeringEdit&&p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects/'+projectId){
    const change=req.postDataJSON();
    assert.equal(change.expected,projectRevision);assert.equal(change.project.id,projectId);
    assert.equal(change.project.companyId,dossier);
    assert.deepEqual(change.project.sites[0].proview,project.sites[0].proview);
    projectRevision=change.revision;Object.assign(project,change.project);saveCount++;
    return reply({ok:true,revision:projectRevision,currentRevision:projectRevision})
   }
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects/'+projectId)return reply({generation,dossier,revision:projectRevision,project,...(url.searchParams.get('view')==='commercial'?{company}:{})});
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/mutations'&&m==='POST'){const op=req.postDataJSON();assert.equal(op.expected,dossierRevision);assert.equal(op.action,'update');assert.equal(op.snapshot.company.id,dossier);mutations.push(op);dossierRevision=op.revision;dossierSnapshot=op.snapshot;return reply({ok:true,revision:op.revision,currentRevision:op.revision,deleted:false})}
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier)return reply({generation,revision:dossierRevision,snapshot:dossierSnapshot});
   if(p.startsWith('/api/admin/requests'))return reply({requests:[],total:0,pending_count:0});
   unexpected.push(p);return reply({error:'Synthetic route unavailable'},404);
  }
  if(url.origin!==host)return route.abort('blockedbyclient');
  let file=p==='/evpro/vidcut/'?resolve(root,'evpro/vidcut/index.html'):p==='/'||p==='/admin'||p.startsWith('/admin/')?resolve(root,'index.html'):resolve(root,'.'+decodeURIComponent(p));
  assert.ok(file.startsWith(resolve(root)+sep),'Static path outside dist');
  try{return await route.fulfill({status:200,headers:p.startsWith('/proview/')?{'content-security-policy':csp}:{},contentType:types[extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{return route.fulfill({status:404,body:'Not found'})}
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
 assert.equal(await page.getByRole('button',{name:/ProView/i}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Expedientes retirados'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Abrir expediente',exact:true}).count(),0);
 assert.equal(await nav.getByRole('button',{name:'Tarifas y precios'}).count(),0);
 await nav.getByRole('button',{name:'Gestión económica'}).click();
 assert.equal(await nav.getByRole('button',{name:'Expedientes',exact:true}).count(),0);
 await nav.getByRole('button',{name:'Contratos',exact:true}).click();
 await page.getByRole('region',{name:'Contratos por expediente'}).getByRole('button',{name:/Expediente sintético/}).click();
 await page.getByRole('button',{name:/Abrir contrato →/}).waitFor();
 await nav.getByRole('button',{name:'Resultados anuales',exact:true}).click();
 const annual=page.getByRole('region',{name:'Resultados anuales en USD'});
 await annual.locator('select').first().selectOption('2026');
 await annual.getByRole('button',{name:'Consultar año'}).click();
 await annual.getByRole('button',{name:'Anotar costos'}).click();
 await annual.locator('.breakdown').first().getByText(/175[.,]00/).waitFor();
 const financial=page.getByRole('dialog',{name:'Costos reales en USD'});
 for(const [i,v] of ['400','100','50','10','20'].entries())await financial.locator('input').nth(i).fill(v);
 await financial.getByRole('button',{name:'Aplicar al cierre'}).click();
 await annual.locator('.result b').filter({hasText:/320[.,]00/}).waitFor();
 const excel=page.waitForEvent('download');await annual.getByRole('button',{name:'Exportar Excel'}).click();assert.ok((await readFile(await (await excel).path())).includes('<v>320</v>'));
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-annual.png'});}
 const savedCosts=page.waitForEvent('download');await annual.getByRole('button',{name:'Guardar costos en archivo'}).click();assert.equal(JSON.parse(await readFile(await (await savedCosts).path(),'utf8')).entries.length,1);
 console.log('PASS annual USD, 900 verified less 580 outflows, local export');
 await nav.getByRole('button',{name:'Catálogo comercial',exact:true}).click();
 await page.getByRole('heading',{name:'Panel comercial QA',exact:true}).waitFor();
 await page.getByRole('button',{name:'Ficha de costo',exact:true}).click();
 const card=page.getByRole('dialog',{name:'Ficha de costo'});
 await card.getByLabel('Costo por unidad en USD').fill('90.50');
 await card.getByText(/59[.,]50/).waitFor();await card.getByRole('button',{name:'Cancelar'}).click();
 await page.getByRole('button',{name:/Nuevo equipo/}).click();
 const intake=page.getByRole('dialog',{name:'Datos del equipo'});
 await intake.getByLabel('Compra por unidad en USD').fill('90');
 await intake.getByLabel('Gastos por unidad en USD').fill('5');
 await intake.getByText(/Costo unitario · 95[.,]00/).waitFor();
 await intake.getByRole('button',{name:'Cerrar formulario'}).click();
 await nav.getByRole('button',{name:'Descargas',exact:true}).click();
 await page.getByRole('heading',{name:'Inventario y fichas de costo'}).waitFor();
 for(const [label,extension,signature] of [['Descargar PDF','pdf','%PDF'],['Descargar Excel','xlsx','PK'],['PDF y Excel en ZIP','zip','PK']]){
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:label,exact:true}).first().click();
  const download=await pending,body=await readFile(await download.path());
  assert.equal(download.suggestedFilename(),'Bonaire-Inventario.'+extension);
  assert.ok(body.subarray(0,signature.length).equals(Buffer.from(signature))&&body.includes('Panel comercial QA'));
  if(extension==='zip')assert.ok(body.includes('.pdf')&&body.includes('.xlsx'));
 }
 console.log('PASS combined product intake and filtered inventory PDF, Excel, ZIP');
 await nav.getByRole('button',{name:'Configuración',exact:true}).click();
 await page.getByRole('region',{name:'Valores predeterminados'}).getByLabel('Plazo habitual').waitFor();
 const reads=()=>calls.filter(c=>c.p==='/api/finance/requests/qa').length;
 const n=reads();
 await nav.getByRole('button',{name:'Resultados anuales',exact:true}).click();
 await annual.locator('.result b').filter({hasText:/320[.,]00/}).waitFor();
 assert.equal(reads(),n);
 await annual.locator('details.labor summary').filter({hasText:/500[.,]00/}).click();
 assert.equal(await annual.getByRole('checkbox',{name:/Panel/}).isChecked(),false);
 await annual.getByRole('button',{name:'Volver a consultar'}).click();
 await annual.getByRole('button',{name:'Volver a consultar'}).waitFor();
 await page.waitForFunction(()=>!document.querySelector('.annual button.primary')?.disabled);
 assert.ok(reads()>n);
 await annual.locator('.result b').filter({hasText:/320[.,]00/}).waitFor();
 await nav.getByRole('button',{name:'Tarifas y precios',exact:true}).click();
 await page.getByText(/Montaje · hour/).waitFor();
 await page.getByRole('button',{name:'Nueva tarifa'}).click();
 await page.getByLabel('Costo interno USD').fill('4.50');
 await page.getByRole('button',{name:'Cancelar'}).click();
 await nav.getByRole('button',{name:'Volver a Studio'}).click();
 await nav.getByRole('button',{name:'Expedientes',exact:true}).click();
 await page.getByRole('button',{name:'Opciones del expediente Expediente sintético'}).click();
 await page.locator('.ev-action-sheet[open]').getByText('Ver proyectos del expediente').click();
 const detail=page.locator('.ev-v2-detail-hero');
 await detail.waitFor();
 await page.waitForFunction(id=>new URLSearchParams(location.hash.slice(1)).get('expediente')===id,dossier);
 await page.reload();
 await detail.waitFor();
 assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('proyecto'),null);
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
 await legacy.locator('#ev-business-nav').waitFor();
 await page.waitForFunction(id=>new URLSearchParams(location.hash.slice(1)).get('proyecto')===id,projectId);
 await page.reload();
 await legacy.getByRole('heading',{name:project.name,exact:true}).waitFor({timeout:45000});
 await legacy.locator('#ev-business-nav').waitFor();
 const deepProject=page.url();
 console.log('PASS reload dossier and project with validated scoped reference');
 assert.deepEqual(await legacy.locator('[data-studio-section]').evaluateAll(els=>els.map(el=>el.dataset.studioSection)),['team','inventory','finance','publication']);
 assert.equal(await legacy.getByRole('button',{name:'Todos los proyectos'}).count(),0);
 assert.equal(await legacy.locator('.ev-discipline-children button[onclick="openIntegratedProview()"]').count(),process.env.PACKAGE_VARIANT==='contingencia'?0:2);
 assert.ok(await legacy.getByText('Ingeniería eléctrica',{exact:true}).first().isVisible());
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-original-project.png'});}
 for(const [section,name] of [['team','Colaboración y permisos'],['inventory','Almacén y compras'],['finance','Finanzas y compromisos'],['publication','Publicaciones comerciales']]){
  await legacy.locator('[data-studio-section="'+section+'"]').click();
  const business=page.locator('.ev-business');
  await business.getByRole('heading',{name,exact:true}).waitFor();
  await business.getByRole('heading',{name:/Proyecto sintético/}).waitFor();
  assert.equal(await business.getByRole('navigation',{name:'Flujo comercial'}).count(),0);
  await business.getByRole('button',{name:'Volver a ingeniería'}).click();
  await business.waitFor({state:'hidden'});
 }
 console.log('PASS project tools and return route in a read-only session');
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
 await page.locator('iframe[title="ProView"]:not([inert])').waitFor({timeout:35000});
 assert.match(await designer.locator('#scopeLabel').textContent(),/diseño de ingeniería/i);
 assert.equal(await page.locator('iframe[title="EV Pro Ingeniería original"]').count(),0);
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-integrated-proview.png'});
 assert.equal(calls.filter(x=>x.p.includes('/engineering/manifest')).length,0,'Must never load V1 global manifest');
 assert.equal(calls.filter(x=>['PUT','POST','PATCH','DELETE'].includes(x.m)).length,0,'Navigation must not write');
 assert.equal(context.serviceWorkers().length,0,'Synthetic navigation must not register service workers');
 assert.deepEqual(errors,[]);
 console.log('PASS real production AdminPage: dashboard, dossier, original scoped editor, integrated civil ProView entry, zero V1 reads and zero writes; synthetic API.');
 // Confirm returning to the original dossier obtains its current revision, then edit
 // only synthetic contact and project records through the actual production UI.
 await designer.getByRole('button',{name:'Cerrar editor',exact:true}).click();
 await page.locator('dialog[data-proview-decision] [type=submit]').click();
 await legacy.getByRole('heading',{name:project.name,exact:true}).waitFor({timeout:45000});
 // A previous design must reopen from the real directory. Retry a failed asset GET without losing its reference.
 const schema=JSON.parse(await readFile(new URL('../../../docs/proview/material-package.schema.json',import.meta.url),'utf8'));
 const starter=JSON.parse(await readFile(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
 const materialLibrary=createMaterialLibrary(schema);materialLibrary.import(JSON.stringify(starter));
 const saved=encodeProject({...createScene('old-layout',40,40),objects:[objectFromMaterial(starter.materials[0],'saved-object',{x:2,y:2,z:1})]},materialLibrary);
 const data='data:application/json;base64,'+Buffer.from(saved).toString('base64');
 asset={hash:createHash('sha256').update(data).digest('hex'),data};
 project.sites[0].proview={__evAsset:asset.hash};unavailable=true;
 const tablet=await context.newPage();tablet.on('pageerror',e=>errors.push(e.message));

 await tablet.goto(host+'/admin/ev-pro-studio?modo=proview');
 await tablet.getByRole('heading',{name:'Panel principal',exact:true}).waitFor();
 assert.equal(await tablet.getByRole('button',{name:/ProView/i}).count(),0);
 await tablet.getByRole('button',{name:'Expedientes',exact:true}).tap();
 await tablet.getByRole('button',{name:'Abrir expediente',exact:true}).tap();
 await tablet.getByRole('button',{name:'Abrir proyecto',exact:true}).tap();
 const touchProject=tablet.frameLocator('iframe[title="EV Pro Ingeniería original"]');
 await touchProject.getByRole('heading',{name:project.name,exact:true}).waitFor();
 assert.equal(await tablet.locator('.ev-production-bar,.ev-inspection').count(),0);
 await touchProject.locator('[aria-controls="discipline-nav-civil"]').tap();
 await touchProject.locator('#discipline-nav-civil').getByRole('button',{name:'EV ProView · Diseño 2D/3D'}).tap();
 await tablet.setViewportSize({width:1024,height:768});
 await tablet.getByRole('alert').filter({hasText:'No se pudo abrir ProView'}).waitFor();
 assert.equal(await tablet.locator('iframe[title="ProView"]').count(),0);
 unavailable=false;
 await tablet.getByRole('button',{name:'Reintentar ProView'}).tap();
 await tablet.locator('iframe[title="ProView"]:not([inert])').waitFor();
 const recovered=tablet.frameLocator('iframe[title="ProView"]');
 assert.match(await recovered.locator('#scopeLabel').textContent(),/diseño de ingeniería/i);
 const exported=tablet.waitForEvent('download');
 await recovered.locator('#saveProject').evaluate(b=>b.click());
 const copy=JSON.parse(await readFile(await (await exported).path(),'utf8'));
 assert.equal(JSON.parse(copy.design).scene.objects[0].id,'saved-object');
 assert.equal(calls.filter(x=>['POST','PUT','PATCH','DELETE'].includes(x.m)).length,0);
 if(process.env.EV_VISUAL_EVIDENCE)await tablet.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-proview-touch-recovery.png'});
 await tablet.close();delete project.sites[0].proview;asset=null;
 console.log('PASS production touch entry, unavailable attachment, safe retry, saved object recovered and export verified, zero writes');
 // Dossier return
 await legacy.getByRole('button',{name:/Volver al expediente/}).first().click();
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
 await page.getByRole('button',{name:/Cotizar con proveedor · 2/}).click();
 const packet=page.getByRole('dialog',{name:'Solicitud conjunta a proveedor'});
 await packet.getByText(/2 de 2 proyectos · 3 instalaciones/).waitFor();
 await packet.getByRole('button',{name:'Desmarcar todos'}).click();
 await packet.getByText(/0 de 2 proyectos/).waitFor();
 await packet.getByRole('button',{name:'Marcar todos',exact:true}).click();
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-supplier.png'});
 await packet.getByRole('button',{name:'Revisar entrega'}).click();
 await packet.getByLabel(/Revisé los proyectos/).check();
 for(const key of ['Excel','ZIP']){
  const down=page.waitForEvent('download');await packet.getByRole('button',{name:'Descargar '+key}).click();
  const file=await down,bytes=await readFile(await file.path());assert.equal(bytes.toString('ascii',0,2),'PK');
  assert.ok(bytes.includes('Perfil QA'));assert.doesNotMatch(bytes.toString(),/PRIVATE_RFQ_TEST|5550100|Expediente sintético/);
 }
 await packet.getByRole('button',{name:'Cerrar'}).click();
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
 const firstCount=calls.length;
 for(const screen of ['solicitudes','productos']){
  await page.goto(host+'/admin/'+screen);
  const options=page.getByRole('button',{name:'Opciones de Solar demo'});
  await options.click();
  const menu=page.getByRole('group',{name:'Acciones de Solar demo'});
  await menu.getByRole('button',{name:'Eliminar',exact:true}).waitFor();
  if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/menu-'+screen+'.png'});
  await page.keyboard.press('Escape');
  await menu.waitFor({state:'hidden'});
  await options.click();
  await page.getByRole('button',{name:'Opciones de Eólica demo'}).click();
  await menu.waitFor({state:'hidden'});
  await page.locator('article').getByText('Solar demo',{exact:true}).first().click();
  assert.equal(await page.getByRole('group',{name:'Acciones de Eólica demo'}).count(),0);
  if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/bonaire-'+screen+'.png'});
  if(screen==='productos'){
   assert.equal(await page.locator('button').filter({hasText:/Nueva categoría|Crear categoría/}).count(),1);
   assert.equal(calls.slice(firstCount).filter(c=>c.p==='/api/admin/gallery'||c.p==='/api/admin/settings').length,0);
  }
  if(screen==='solicitudes'){
   for(const id of ['simple','protegida']){
    await page.locator('article').filter({has:page.getByRole('heading',{name:'Solicitud '+id,exact:true})}).getByRole('button',{name:'Eliminar',exact:true}).click();
    const review=page.getByRole('dialog',{name:'Revisar solicitud'});
    await review.getByText('Retirar y conservar datos').waitFor();
    const permanent=review.getByRole('button',{name:/Eliminar solicitud/});
    if(id==='simple'){
     assert.ok(await permanent.isDisabled());await review.getByLabel(/Escribe ELIMINAR/).fill('ELIMINAR');assert.ok(await permanent.isEnabled());
    }else{
     await review.getByText('Historial protegido').waitFor();assert.equal(await permanent.count(),0);
    }
    if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/revisar-'+id+'.png'});
    await review.getByRole('button',{name:'Cancelar'}).click()
   }
  }
 }
 await page.setViewportSize({width:1380,height:900});
 await page.getByRole('button',{name:'Abrir menú de mi cuenta',exact:true}).click();
 assert.equal(await page.getByRole('link',{name:'EV Pro VidCut'}).getAttribute('href'),'/evpro/vidcut/');
 await page.getByRole('link',{name:'EV Pro VidCut'}).click();
 await page.locator('#vidcut').waitFor();
 await page.goto(host+'/admin/pedidos-y-pagos');
 await page.getByRole('heading',{name:'Pedidos y pagos',exact:true}).last().waitFor();
 await page.getByRole('button',{name:'Configuración y API'}).click();
 await page.getByText('Apple Pay',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Cambiar credenciales'}).click();
 const connection=page.getByRole('dialog',{name:'Configurar API'});
 assert.equal(await connection.getByLabel('Clave secreta nueva').inputValue(),'');
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/pagos.png'});
 await connection.getByRole('button',{name:'Cancelar'}).click();
 await page.locator('article').filter({hasText:'Apple Pay'}).getByRole('button',{name:'Configurar API'}).click();
 await connection.getByText(/BONAIRE_APPLEPAY/).waitFor();
 assert.equal(await connection.locator('input').count(),0);
 await connection.getByRole('button',{name:'Cerrar'}).click();
 assert.equal(await page.getByText('Transferencia bancaria',{exact:true}).count(),0);
 assert.equal(calls.slice(firstCount).filter(x=>!['OPTIONS','GET'].includes(x.m)).length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS compact admin categories, outside tap, Escape, VidCut and payment form, zero changes');
 // Start from the confirmed project URL. Only this local fixture accepts a project PUT.
 engineeringEdit=true;project.sites[0].autoMaterials=true;project.sites[0].panels=5;
 await page.goto(deepProject);await legacy.locator('#ev-business-nav').waitFor();
 const focusPage=async(group,name)=>{
  const toggle=legacy.locator('[aria-controls="discipline-nav-'+group+'"]');
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  await legacy.locator('#discipline-nav-'+group).getByRole('button',{name,exact:false}).click();
 };
 const snapshot=async name=>{if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-'+name+'.png'})};
 await focusPage('civil','Levantamiento y diseño civil');
 await legacy.getByLabel('Largo útil (m)',{exact:true}).fill('8.25');
 assert.equal(await legacy.getByLabel('Número de fases').count(),0);
 await focusPage('electrical','Levantamiento eléctrico');
 await legacy.getByLabel('Número de fases').selectOption('2');
 await legacy.getByText('Mediciones guiadas de red',{exact:true}).click();
 await legacy.locator('input[oninput*="vLN1"]').fill('111');
 await snapshot('levantamiento');
 await focusPage('electrical','Diseño eléctrico');
 await legacy.locator('input[oninput*="dcPerInverter"]').first().fill('40');
 await focusPage('electrical','Estudio de cargas');
 assert.equal(await legacy.getByRole('button',{name:/Agregar equipo/}).count(),1);
 await focusPage('electrical','Inventario eléctrico');
 const auto=legacy.getByRole('checkbox',{name:/Incluir TODAS/});
 assert.equal(await auto.isChecked(),true);await auto.uncheck();
 await legacy.getByText(/0 automáticas/).waitFor();
 assert.equal(await legacy.getByRole('button',{name:/Añadir material manual/}).count(),1);
 assert.equal(await legacy.getByRole('button',{name:/Traer del catálogo/}).count(),1);
 await focusPage('development','Coordinación y cronograma');
 await legacy.getByLabel('Día de trabajo').fill('2026-12-31');
 await legacy.getByRole('button',{name:'Día siguiente'}).click();
 assert.equal(await legacy.getByLabel('Día de trabajo').inputValue(),'2027-01-01');
 await legacy.getByRole('button',{name:/Actividad del día/}).click();
 await legacy.getByLabel('Actividad',{exact:true}).fill('Montar paneles');
 await legacy.locator('#agendaList').getByText('Montar paneles').waitFor();await snapshot('agenda');
 await focusPage('commercial','Presentación y ZIP');
 await legacy.getByRole('button',{name:'Vista previa técnica',exact:true}).last().click();
 await legacy.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
 assert.equal(saveCount,0);
 await focusPage('commercial','Presupuesto privado');
 await legacy.getByRole('button',{name:'Ver presupuesto del cliente'}).click();
 await legacy.getByRole('button',{name:'Guardar y continuar',exact:true}).click();
 await page.waitForTimeout(900);
 console.log('Saving changes',saveCount,await legacy.locator('#saveStatus').textContent({timeout:2000}).catch(()=>'-'),errors);
 await page.getByText('Estado contractual verificado',{exact:true}).waitFor({timeout:8000});
 assert.equal(saveCount,1);const confirmedSite=project.sites[0];
 assert.equal(confirmedSite.civilEngineering.length,8.25);assert.equal(confirmedSite.phases,2);assert.equal(confirmedSite.vLN1,111);assert.equal(confirmedSite.dcPerInverter,40);
 assert.equal(confirmedSite.tasks[0].start,'2027-01-01');assert.equal(confirmedSite.tasks[0].end,'2027-01-01');
 assert.equal(confirmedSite.autoMaterials,false);assert.equal(confirmedSite.materials.length,1);assert.equal(confirmedSite.materials[0].id,'rfq-material');
 const proposal=page.locator('.ev-quote-lines');await proposal.locator('summary').click();
 assert.match(await proposal.innerText(),/Montaje/);assert.doesNotMatch(await proposal.innerText(),/NaN|undefined/);
 await snapshot('contrato');await page.goto(deepProject);await legacy.locator('#ev-business-nav').waitFor();
 await focusPage('electrical','Levantamiento eléctrico');assert.equal(await legacy.getByLabel('Número de fases').inputValue(),'2');
 assert.equal(await legacy.locator('input[oninput*="vLN1"]').inputValue(),'111');
 await focusPage('development','Coordinación y cronograma');
 assert.equal(await legacy.getByLabel('Actividad',{exact:true}).inputValue(),'Montar paneles');
 assert.equal(saveCount,1);assert.deepEqual(errors,[]);
 console.log('PASS one scoped save from civil, electrical, design, inventory and agenda, linked quote and contract and reload');
 // The same saved contract renderer is shown in-app without auto-print, signing or network mutation.
 contractPreviewCase=true;
 await focusPage('commercial','Presupuesto privado');
 await legacy.getByRole('button',{name:'Ver presupuesto del cliente'}).click();
 const viewerButton=page.getByRole('button',{name:'Ver contrato',exact:true});
 await viewerButton.waitFor({timeout:12000});assert.equal(await viewerButton.count(),1);
 const beforePreview=mutations.length;
 await viewerButton.click();
 const viewer=page.getByRole('dialog',{name:'Vista previa del contrato'});
 await viewer.waitFor();
 const printable=viewer.frameLocator('iframe[title="Contrato imprimible"]');
 await printable.getByText('COPIA DE REVISIÓN INTERNA · NO AUTORIZADA PARA ENTREGA NI FIRMA',{exact:true}).waitFor();
 const contractText=await printable.locator('body').innerText();assert.match(contractText,/CTR-PRUEBA/);assert.match(contractText,/1500.00 USD/);assert.match(contractText,/Firma del cliente/);assert.doesNotMatch(contractText,/PRIVATE_RFQ_TEST/);
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-contract-viewer.png'});
 await viewer.getByRole('button',{name:'Cerrar',exact:true}).click();
 await viewer.waitFor({state:'hidden'});assert.equal(mutations.length,beforePreview);assert.deepEqual(errors,[]);
 console.log('PASS contract preview, saved document content, internal watermark, close and no writes');
}finally{await browser.close()}
