import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.EV_PLAYWRIGHT_MODULE).href);
const root=fileURLToPath(new URL('../dist/',import.meta.url)),host='https://bnergiv.com';
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(14000);
 const order={id:'synthetic',status:'pending',method:'transfer',currency:'USD',amount:25000,instructions:'Simulación de transferencia bancaria',lines:[{id:'p',qty:2,name:'Panel 600 W'}]};
 let active=false;
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
  if(p.startsWith('/api/')){
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':host,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS,POST,PUT'}});
   if(m==='OPTIONS')return reply({});
   if(p==='/api/public/products')return reply({products:[{id:'p',price:125,currency:'USD',stock_status:'in_stock',stock_quantity:3,name:'Panel 600 W'}],has_more:false});
   if(p==='/api/public/checkout')return active?reply({version:1,simulated:true,manual:true,online:false,currency:'USD'}):reply({error:'No disponible'},404);
   if(p==='/api/auth/me')return reply({user:{id:'buyer',name:'Prueba',role:'customer',account_type:'customer'}});
   if(p==='/api/private/orders'&&m==='GET')return reply({orders:[]});
   if(p.startsWith('/api/private/orders')&&m==='POST'){
    writes.push(req.postDataJSON());return reply({order:p.endsWith('transfer')?{...order,customer_ref:'REF123',status:'review'}:order});
   }
   if(p.startsWith('/api/auth/'))return reply({error:'Sin sesión'},401);
   return reply({categories:[],settings:{},items:[],notifications:[]});
  }
  if(url.origin!==host)return route.abort();
  const file=resolve(root,['/','/entrar','/catalogo','/carrito'].includes(p)?'index.html':'.'+decodeURIComponent(p));
  if(!file.startsWith(resolve(root)+sep))return route.abort();
  try{await route.fulfill({body:await readFile(file),contentType:types[extname(file)]||'application/octet-stream'})}catch{await route.fulfill({status:404,body:''})}
 });
 const click=name=>page.getByRole('button',{name,exact:true}).tap();
 await page.goto(host+'/catalogo');await click('Añadir al carrito');await page.locator('.purchase-buttons .buy').first().tap();
 await click('Sumar Panel 600 W');assert.equal(await page.locator('output').first().textContent(),'2');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await click('Entrar para comprar');assert.equal(new URL(page.url()).searchParams.get('next'),'/carrito');
 assert.equal(writes.length,0);
 await page.evaluate(()=>sessionStorage.setItem('energia_vital_customer_session','synthetic.shop.qa'));
 await page.goto(host+'/carrito');await page.getByRole('button',{name:'Solicitar cotización'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Confirmar pedido'}).count(),0);
 active=true;await page.reload();await page.getByRole('radio',{name:'Transferencia con verificación'}).check();
 await click('Confirmar pedido');await page.locator('dialog[data-proview-decision] [type=submit]').click();
 const acknowledge=()=>page.getByRole('dialog',{name:'Estado del pedido'}).getByRole('button',{name:'Aceptar'}).click();
 await acknowledge();
 await page.getByLabel('Referencia de la transferencia').fill('REF123');
 await click('Enviar referencia');await page.locator('dialog[data-proview-decision] [type=submit]').click();
 await acknowledge();await page.getByRole('heading',{name:'En revisión bancaria'}).waitFor();
 assert.equal(writes.length,2);assert.deepEqual(writes[0].items,[{id:'p',qty:2,unit:12500}]);assert.equal(writes[1].reference,'REF123');assert.deepEqual(errors,[]);
 console.log('PASS mobile guest basket, account return, legacy API fallback, signed-in checkout and unverified reference. Isolated fixtures.');
}finally{await browser.close()}
