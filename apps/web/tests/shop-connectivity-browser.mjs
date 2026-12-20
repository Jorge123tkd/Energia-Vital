import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const root=fileURLToPath(new URL('../dist/',import.meta.url)),host='https://bnergiv.com',oldHost='https://energia-vital-api.astrustrus.workers.dev';
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage(),external=[],errors=[];
 let pendingRefresh=false;
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 let releaseSession,holdSession=true;const pending=new Promise(r=>releaseSession=r);
 let identityMode='bad';
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.origin===oldHost){external.push(p);return route.abort();}
  if(url.origin!==host)return route.abort();
  if(p.startsWith('/api/')){
   const reply=(json,status=200)=>route.fulfill({status,json});
   if(p==='/api/admin-session/refresh'){
    if(holdSession){pendingRefresh=true;await pending;pendingRefresh=false}
    return reply({error:holdSession?'Servicio no disponible':'No hay sesión'},holdSession?503:401);
   }
   if(p==='/api/auth/admin/me'){
    if(identityMode==='bad')return route.fulfill({status:403,body:'<html>Edge response not authorized</html>',contentType:'text/html'});
    return reply({user:{id:'fixture',email:'fixture@example.invalid',role:'admin'}});
   }
   if(p==='/api/conexion')return reply({pages:true,api:true,code:'ok'});
   if(p==='/api/public/settings')return reply({settings:{}});
   if(p==='/api/public/products')return reply({products:[{id:'p',name:'Panel de prueba',price:125,currency:'USD',primary_image_url:oldHost+'/api/public/products/image/a',stock_status:'in_stock',stock_quantity:3}],has_more:false});
   if(p==='/api/public/products/image/a')return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
   return reply({items:[],products:[],services:[],gallery:[],categories:[],appointments:[],requests:[],notifications:[],settings:{},total:0});
  }
  const file=resolve(root,['/','/perfil','/admin','/admin/solicitudes','/catalogo'].includes(p)?'index.html':'.'+decodeURIComponent(p));
  if(!file.startsWith(resolve(root)+sep))return route.abort();
  try{await route.fulfill({body:await readFile(file),contentType:types[extname(file)]||'application/octet-stream'})}catch{await route.fulfill({status:404,body:''})}
 });
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 // Cookie refresh remains pending: the public UI must render BEFORE that request resolves.
 await page.getByLabel('Presentación de Bonaire').waitFor({timeout:7000});
 assert.equal(await page.getByText('Verificando tu sesión…',{exact:true}).count(),0);
 // The share dialog also includes the name in a hidden paragraph.
 const featured=page.getByRole('region',{name:'Productos destacados',exact:true});
 await featured.getByRole('heading',{name:'Panel de prueba',exact:true}).waitFor();
 const image=featured.getByRole('img',{name:'Panel de prueba',exact:true});
 await image.scrollIntoViewIfNeeded();
 await image.evaluate(img=>img.decode());
 assert.equal(await image.evaluate(img=>img.currentSrc),host+'/api/public/products/image/a');
 assert.ok(pendingRefresh,'The cookie check must still be in flight when the public card is usable');
 assert.equal(external.length,0,'Production did not reach workers.dev even for legacy image');
 releaseSession();
 await page.getByText('No se pudo comprobar tu sesión. Puedes seguir navegando y reintentar.').waitFor();
 holdSession=false;
 await page.getByRole('button',{name:'Reintentar acceso'}).click();
 await page.getByText('No se pudo comprobar tu sesión. Puedes seguir navegando y reintentar.').waitFor({state:'hidden'});
 await page.evaluate(()=>sessionStorage.setItem('energia_vital_admin_session','synthetic.saved.session'));
 await page.goto(host+'/admin');
 await page.getByRole('button',{name:'Reintentar conexión'}).waitFor();
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('energia_vital_admin_session')),'synthetic.saved.session','Edge HTML did not erase an existing session');
 assert.equal(external.length,0);
 await page.goto(host+'/conectividad.html');
 await page.getByRole('button',{name:'Comprobar ahora'}).click();
 await page.getByRole('button',{name:'Copiar resultado'}).waitFor();
 await page.getByText('Servicio en el dominio web: Responde correctamente',{exact:false}).waitFor();
 assert.deepEqual(external,['/health'],'Only deliberate diagnostic contacted old address');
 assert.deepEqual(errors,[]);
 console.log('PASS public page before refresh, same-origin images and APIs, retry, protected session preservation, connectivity diagnostic on mobile');
}finally{await browser.close()}
