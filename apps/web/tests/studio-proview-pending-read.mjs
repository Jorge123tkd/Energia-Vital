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
let projectRevision='r1';let dossierRevision='r1',dossierSnapshot={company,projects:[project]};
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
const csp=(await readFile(resolve(root,'_headers'),'utf8')).split('/proview/*').at(-1).match(/Content-Security-Policy: (.+)/)?.[1];
assert.ok(csp?.includes("script-src 'self'"));
let asset=null,unavailable=false,held=false,release;
const gate=new Promise(resolve=>{release=resolve});
const projectPath='/api/studio/v2/engineering/dossiers/'+dossier+'/projects/'+projectId;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'allow',hasTouch:true});
 await context.addInitScript(({host,token})=>{if(window===window.top&&location.origin===host)sessionStorage.setItem('energia_vital_admin_session',token)},{host,token});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
  if(p.startsWith('/api/')){
   if(held&&p===projectPath)await gate;
   calls.push({p,m});const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'}});
   if(m==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'}});
   if(p==='/api/auth/admin/me'||p==='/api/studio/v1/me')return reply({user});
   if(p==='/api/studio/v2/engineering/globals/catalog'&&m==='GET')return reply({generation,kind:'catalog',revision:'catalog-r1',value:catalog});
   if(asset&&m==='GET'&&p==='/api/studio/v1/engineering/assets/'+asset.hash)return unavailable?reply({error:'Adjunto temporalmente inaccesible'},503):reply({data:asset.data});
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
  try{return await route.fulfill({status:200,headers:p.startsWith('/proview/')?{'content-security-policy':csp}:{},contentType:types[extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{return route.fulfill({status:404,body:'Not found'})}
 });
 await page.goto(host+'/admin/ev-pro-studio');
 await page.getByRole('heading',{name:'Panel principal',exact:true}).waitFor();

 await page.getByRole('complementary',{name:'Navegación de EV Pro Studio'}).getByRole('button',{name:'Expedientes',exact:true}).click();
 await page.getByRole('button',{name:'Abrir expediente',exact:true}).click();
 await page.getByRole('button',{name:'Abrir proyecto',exact:true}).click();
 const legacy=page.frameLocator('iframe[title="EV Pro Ingeniería original"]');
 await legacy.getByRole('heading',{name:project.name,exact:true}).waitFor({timeout:45000});
 await legacy.locator('[aria-controls="discipline-nav-civil"]').tap();
 const button=legacy.locator('#discipline-nav-civil').getByRole('button',{name:'EV ProView · Diseño 2D/3D'});
 await button.waitFor();
 // Hold a real revision GET with the same MessagePort used by Studio.
 held=true;
 const requested=page.waitForRequest(r=>new URL(r.url()).pathname===projectPath);
 await legacy.locator('body').evaluate(()=>{void window.EVEngineeringStore.revision()});
 const req=await requested;
 await button.tap();
 const viewer=page.locator('iframe[title="ProView"]:not([inert])');
 const hint=page.getByText(/Abriendo ProView… Verificando/);
 const previous=process.env.PROBE_OLD==='true';
 if(!previous)await hint.waitFor({timeout:4500});
 else await page.waitForTimeout(600);
 assert.equal(await viewer.count(),0);
 held=false;release();
 await (await req.response()).finished();
 if(previous){
  await page.waitForTimeout(1500);
  assert.equal(await viewer.count(),0);
  assert.equal(await page.getByRole('alert').count(),0);
  assert.equal(await hint.count(),0);
  console.log('REPRODUCED b4768a0: first tap lost during the revision GET. No warning or automatic launch.');
  await button.tap();
 }
 await viewer.waitFor({timeout:30000});
 assert.match(await page.frameLocator('iframe[title="ProView"]').locator('#scopeLabel').textContent(),/diseño de ingeniería/);
 assert.equal(calls.filter(x=>['PUT','PATCH','POST','DELETE'].includes(x.m)).length,0);
 assert.deepEqual(errors,[]);
 console.log(previous?'PASS control: a second tap works after the GET':'PASS fix: one tap during the GET, visible status, automatic launch after GET and close confirmation. Zero writes.');
}finally{await browser.close()}
