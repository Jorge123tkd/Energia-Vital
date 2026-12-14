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
const company={id:dossier,name:'Expediente sintético',type:'Empresa privada',archived:false};
const project={id:projectId,companyId:dossier,name:'Proyecto sintético',type:'Personalizado',status:'Borrador',version:'Revisión 1',sites:[{id:site,name:'Instalación principal',modules:['Fotovoltaica'],materials:[],images:[],files:[],disciplineScope:{electrical:true,civil:true,development:true}}]};
const index={generation,indexRevision:0,items:[{id:dossier,name:company.name,type:company.type,archived:0,projectCount:1}],next:null};
const calls=[],errors=[],unexpected=[];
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
   if(p==='/api/studio/v2/engineering/dossiers')return reply(index);
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects')return reply({...index,items:[{id:projectId,name:project.name,status:project.status}]});
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier+'/projects/'+projectId)return reply({generation,dossier,revision:'r1',project});
   if(p==='/api/studio/v2/engineering/dossiers/'+dossier)return reply({generation,revision:'r1',snapshot:{company,projects:[project]}});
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
 const nav=page.getByRole('complementary',{name:'Navegación de EV Pro Studio'});
 await nav.getByRole('button',{name:'Expedientes',exact:true}).click();
 await page.getByRole('button',{name:'Abrir expediente',exact:true}).click();
 await page.getByRole('button',{name:'Abrir EV Pro Studio',exact:true}).click();
 const legacy=page.frameLocator('iframe[title="EV Pro Ingeniería original"]');
 await legacy.getByRole('heading',{name:project.name,exact:true}).waitFor({timeout:45000});
 assert.ok(await legacy.getByText('Ingeniería eléctrica',{exact:true}).first().isVisible());
 if(process.env.EV_VISUAL_EVIDENCE){await mkdir(process.env.EV_VISUAL_EVIDENCE,{recursive:true});await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-original-project.png'});}
 await page.getByRole('button',{name:'Volver a expedientes',exact:true}).click();
 await page.getByRole('heading',{name:'Panel principal',exact:true}).waitFor();
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-dashboard.png'});
 await page.getByRole('button',{name:'Volver a Bonaire',exact:true}).click();
 await page.getByRole('button',{name:/^EV ProView/}).filter({visible:true}).first().click();
 await page.getByRole('heading',{name:'EV ProView · Seleccionar proyecto',exact:true}).waitFor();
 await page.getByRole('button',{name:'Consultar proyectos: '+company.name}).click();
 await page.getByRole('button',{name:'Abrir proyecto: '+project.name}).click();
 const designer=page.frameLocator('iframe[title="ProView"]');
 await designer.locator('#drawing').waitFor({timeout:45000});
 assert.equal(await page.locator('iframe[title="EV Pro Ingeniería original"]').count(),0);
 if(process.env.EV_VISUAL_EVIDENCE)await page.screenshot({path:process.env.EV_VISUAL_EVIDENCE+'/studio-direct-proview.png'});
 assert.equal(calls.filter(x=>x.p.includes('/engineering/manifest')).length,0,'Must never load V1 global manifest');
 assert.equal(calls.filter(x=>['PUT','POST','PATCH','DELETE'].includes(x.m)).length,0,'Navigation must not write');
 assert.equal(context.serviceWorkers().length,0,'Synthetic navigation must not register service workers');
 assert.deepEqual(errors,[]);
 console.log('PASS real production AdminPage: dashboard, dossier, original scoped editor, separate ProView entry, zero V1 reads and zero writes; synthetic API.');
}finally{await browser.close()}
