import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const root=fileURLToPath(new URL('../dist/',import.meta.url)),host='https://bnergiv.com';
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 const user={id:'sample',email:'marketing@example.invalid',display_name:'Marketing QA',role:'marketing'};
 const token='evstaff_'+'a'.repeat(64);
 const work={id:'task',title:'Revisar productos',brief:'Preparar descripción',due_date:'2026-12-21',status:'pending',result:'',updated_at:'v1'};
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
  if(p.startsWith('/api/')){
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS,POST,PATCH'}});
   if(m==='OPTIONS')return reply({});
   if(!p.startsWith('/api/specialists/'))return reply({error:'No session'},401);
   if(p==='/api/specialists/login')return reply({user,token});
   assert.equal(req.headers().authorization,'Bearer '+token);
   if(p.endsWith('/me'))return reply({user});
   if(p.endsWith('/work'))return reply({items:[work]});
   if(p.endsWith('/work/task')){const b=req.postDataJSON();writes.push(b);Object.assign(work,{status:b.status,result:b.result,updated_at:'v2'});return reply({ok:true})}
   if(p.endsWith('/calendar'))return reply({appointments:[{starts_at:'2026-12-20T14:00:00Z',status:'confirmed'}],requests:[],tasks:[],truncated:false});
   if(p.endsWith('/categories'))return reply({categories:[{id:'solar',name:'Solar'}]});
   if(p.endsWith('/drafts')){writes.push(req.postDataJSON());return reply({id:'draft',published:false},201)}
   if(p.endsWith('/logout'))return reply({ok:true});
   return reply({error:'unexpected'},404);
  }
  if(url.origin!==host)return route.abort();
  const file=resolve(root,p.startsWith('/admin')?'index.html':'.'+decodeURIComponent(p));
  if(!file.startsWith(resolve(root)+sep))return route.abort();
  try{await route.fulfill({body:await readFile(file),contentType:types[extname(file)]||'application/octet-stream'})}catch{await route.fulfill({status:404,body:''})}
 });
 await page.goto(host+'/admin/equipo');
 await page.getByLabel('Correo de trabajo').fill(user.email);await page.getByLabel('Contraseña',{exact:true}).fill('synthetic-password');
 await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
 await page.getByRole('heading',{name:'Marketing QA'}).waitFor();
 await page.getByRole('button',{name:'Trabajar en tarea'}).click();
 await page.getByLabel('Avance o entregable').fill('Descripción revisada');
 await page.getByRole('button',{name:'Guardar avance'}).click();
 await page.getByText('En curso',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Calendario',exact:true}).click();
 await page.getByRole('heading',{name:'Citas (1)'}).waitFor();
 await page.getByRole('button',{name:'Productos',exact:true}).click();
 await page.getByLabel('Nombre',{exact:true}).fill('Panel de prueba');await page.getByLabel('Categoría',{exact:true}).selectOption('solar');
 await page.getByLabel('Descripción',{exact:true}).fill('Descripción de prueba');
 await page.getByRole('button',{name:'Guardar borrador de producto'}).click();
 await page.getByText('Producto guardado sin publicar. El administrador debe revisarlo.').waitFor();
 assert.equal(writes.length,2);assert.equal(writes[0].version,'v1');assert.equal(writes[1].name,'Panel de prueba');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.reload();await page.getByRole('heading',{name:'Marketing QA'}).waitFor();
 await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByRole('heading',{name:'Acceso profesional'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS specialist mobile workspace, assignment, calendar, marketing draft, reload and logout; simulated endpoints.');
}finally{await browser.close()}
