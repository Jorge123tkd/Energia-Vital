import {economyRoutes} from './economy';
import {connectionStatus,saveConnection,bankCredentials} from '../payment-connections';
import {Hono,type Context} from 'hono';
import type {Env} from '../types';
import type {JwtPayload} from '../auth';
import {requireAdminAuth,requireCustomerAuth} from '../middleware';
import {ShopError,readCart,quote,replay,reference,bankOrigin,bankResult,type Product,type Config,type Order} from '../shop';

type Bindings={Bindings:Env;Variables:{user?:JwtPayload}};
type C=Context<Bindings>;
export const shopRoutes=new Hono<Bindings>();
shopRoutes.route('/admin/economy',economyRoutes);
const now=()=>new Date().toISOString();
const available=(env:Env)=>!!env.BONAIRE_BANK&&!!bankOrigin(env.BANK_CHECKOUT_ORIGIN);
const columns='id,customer_id,method,currency,amount,lines,instructions,status,customer_ref,created_at';
const owner=(c:C)=>c.var.user!.user_id;
const receipt=(o:Order)=>({id:o.id,method:o.method,currency:o.currency,amount:o.amount,lines:JSON.parse(o.lines),
 status:o.status,instructions:o.status==='pending'?o.instructions:'',customer_ref:o.customer_ref,created_at:o.created_at});
async function payload(c:C){
 if(!c.req.header('content-type')?.includes('application/json')||Number(c.req.header('content-length'))>12000)throw new ShopError('Solicitud inválida.');
 const s=await c.req.text();
 if(s.length>12000)throw new ShopError('Solicitud demasiado grande.');
 try{const data=JSON.parse(s);if(data&&typeof data==='object'&&!Array.isArray(data))return data}catch{}
 throw new ShopError('Datos de solicitud inválidos.');
}
const settings=async(env:Env)=>{
 const row=await env.DB.prepare('SELECT manual,online,currency,instructions,version FROM shop_settings WHERE id=1').first<Config>();
 if(!row)throw new ShopError('Los pedidos no están habilitados.',503);return row;
};
// Transfers are kept only for isolated simulations and reconciliation of old orders.
const simulated=(env:Env)=>env.ENVIRONMENT==='qa';
const config=(s:Config,env:Env)=>({simulated:simulated(env),manual:simulated(env)&&!!s.manual,online:simulated(env)&&!!s.online&&available(env),currency:simulated(env)?s.currency:'USD',version:s.version});
const unavailable=()=>new ShopError('Para compras nuevas contacta con Bonaire por WhatsApp.',409);
async function order(c:C,admin=false){
 const o=await c.env.DB.prepare('SELECT '+columns+' FROM shop_orders WHERE id=?'+(admin?'':' AND customer_id=?'))
  .bind(c.req.param('id'),...(admin?[]:[owner(c)])).first<Order>();
 if(!o)throw new ShopError('Pedido no disponible.',404);
 return o;
}
const safe=(fn:(c:C)=>Promise<Response>)=>async(c:C)=>{
 c.header('Cache-Control','private, no-store');
 try{return await fn(c)}
 catch(e){
  if(e instanceof ShopError)return c.json({error:e.message},e.status);
  const msg=String(e);
  if(/UNIQUE constraint failed: shop_orders.bank_ref/.test(msg))return c.json({error:'La referencia ya fue utilizada.'},409);
  if(/shop_stale|shop_off|shop_transition|UNIQUE constraint failed: shop_orders.customer_id/.test(msg))
   return c.json({error:'El pedido, la disponibilidad o el método cambiaron. Revisa tus pedidos y actualiza el carrito.'},409);
  return c.json({error:'El servicio de pedidos no está disponible. Comprueba el estado antes de repetir la operación.'},503);
 }
};
shopRoutes.get('/public/checkout',safe(async c=>c.json(config(await settings(c.env),c.env))));
shopRoutes.get('/admin/checkout/connections',requireAdminAuth,safe(async c=>c.json(await connectionStatus(c.env))));
shopRoutes.put('/admin/checkout/connections',requireAdminAuth,safe(async c=>{
 const body=await payload(c);
 if(!simulated(c.env)&&body.provider==='bank'&&body.action!=='remove')throw unavailable();
 return c.json(await saveConnection(c.env,owner(c),body));
}));
shopRoutes.get('/admin/checkout',requireAdminAuth,safe(async c=>{
 const s=await settings(c.env);
 return c.json({...config(s,c.env),instructions:simulated(c.env)?s.instructions:"",connected:simulated(c.env)&&available(c.env)});
}));
shopRoutes.put('/admin/checkout',requireAdminAuth,safe(async c=>{
 if(!simulated(c.env))throw unavailable();
 const b=await payload(c);
 if(Object.keys(b).some(k=>!['manual','online','version','currency','instructions'].includes(k))||
  typeof b.online!=='boolean'||typeof b.manual!=='boolean'||!Number.isInteger(b.version)||
  !['CUP','MLC','USD'].includes(b.currency)||typeof b.instructions!=='string'||b.instructions.length>500||
  (b.manual&&b.instructions.trim().length<10))throw new ShopError('Revisa la moneda y las instrucciones de transferencia.');
 if(b.online&&!available(c.env))throw new ShopError('Conecta primero el servicio bancario del comercio.',409);
 if(b.online)await bankCredentials(c.env);
 const r=await c.env.DB.prepare('UPDATE shop_settings SET manual=?, online=?, currency=?, instructions=?, version=version+1, changed_by=?, changed_at=? WHERE id=1 AND version=? AND (?=0 OR NOT EXISTS(SELECT 1 FROM shop_connections WHERE provider=\'bank\' AND encrypted IS NULL))')
  .bind(+b.manual,+b.online,b.currency,b.instructions.trim(),owner(c),now(),b.version,+b.online).run();
 if(r.meta.changes!==1)throw new ShopError('La configuración cambió. Actualiza antes de guardar.',409);
 return c.json({ok:true,version:b.version+1});
}));
shopRoutes.post('/private/orders',requireCustomerAuth,safe(async c=>{
 const cart=readCart(await payload(c)),db=c.env.DB;
 const existing=()=>db.prepare('SELECT '+columns+' FROM shop_orders WHERE customer_id=? AND attempt=?').bind(owner(c),cart.attempt).first<Order>();
 const old=await existing();
 if(old)return c.json({order:receipt(replay(old,cart))});
 if(!simulated(c.env))throw unavailable();
 const s=await settings(c.env);
 if(cart.version!==s.version||(cart.method==='bank'?!s.online||!available(c.env)||cart.currency!=='CUP':!s.manual||s.currency!==cart.currency))
  throw new ShopError('La forma de pago cambió o no admite esta moneda. Actualiza el carrito.',409);
 const {results}=await db.prepare('SELECT id,name,price,currency,stock_status,stock_quantity,is_active FROM products WHERE id IN ('+
  cart.items.map(()=>'?').join(',')+')').bind(...cart.items.map(r=>r.id)).all<Product>();
 const {lines,amount}=quote(cart,results),id=crypto.randomUUID(),date=now();
 const instructions=cart.method==='transfer'?s.instructions:'';
 try{
  await db.prepare('INSERT INTO shop_orders(id,customer_id,attempt,method,currency,amount,lines,settings_version,instructions,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
   .bind(id,owner(c),cart.attempt,cart.method,cart.currency,amount,lines,s.version,instructions,date,date).run();
 }catch(e){
  const retry=await existing();if(retry)return c.json({order:receipt(replay(retry,cart))});throw e;
 }
 return c.json({order:receipt({id,customer_id:owner(c),method:cart.method,currency:cart.currency,amount,lines,status:'pending',instructions,customer_ref:null,created_at:date})},201);
}));
shopRoutes.get('/private/orders',requireCustomerAuth,safe(async c=>{
 const {results}=await c.env.DB.prepare('SELECT '+columns+' FROM shop_orders WHERE customer_id=? ORDER BY created_at DESC LIMIT 50').bind(owner(c)).all<Order>();
 return c.json({orders:results.map(receipt)});
}));
shopRoutes.get('/admin/orders/summary',requireAdminAuth,safe(async c=>{
 const groups=await c.env.DB.prepare('SELECT method,currency,status,COUNT(*) AS count,SUM(amount) AS total FROM shop_orders GROUP BY method,currency,status').all();
 const checks=await c.env.DB.prepare('SELECT p.order_id,p.state,p.checked_at,o.method,o.currency,o.amount FROM shop_payment_checks p JOIN shop_orders o ON o.id=p.order_id ORDER BY p.checked_at DESC,p.order_id LIMIT 50').all();
 return c.json({groups:groups.results,checks:checks.results});
}));
shopRoutes.get('/admin/orders',requireAdminAuth,safe(async c=>{
 const page=Math.max(1,Math.min(100000,Number.parseInt(c.req.query('page')||'1',10)||1));
 const filter=c.req.query('history')==='1'?"('paid','cancelled')":"('pending','review')";
 const {results}=await c.env.DB.prepare('SELECT o.*,c.name AS customer_name FROM shop_orders o JOIN customers c ON c.id=o.customer_id WHERE o.status IN '+filter+' ORDER BY o.created_at DESC,o.id DESC LIMIT 16 OFFSET ?')
  .bind((page-1)*15).all<Order&{customer_name:string;bank_ref:string}>();
 return c.json({more:results.length>15,orders:results.slice(0,15).map(o=>({...receipt(o),name:o.customer_name,bank_ref:o.bank_ref}))});
}));
shopRoutes.post('/private/orders/:id/transfer',requireCustomerAuth,safe(async c=>{
 const o=await order(c),ref=reference((await payload(c)).reference);
 if(o.method!=='transfer')throw new ShopError('Este pedido no acepta una referencia manual.',409);
 if(o.status==='review'&&ref===o.customer_ref)return c.json({order:receipt(o)});
 const r=await c.env.DB.prepare("UPDATE shop_orders SET customer_ref=?,status='review',updated_at=? WHERE id=? AND customer_id=? AND method='transfer' AND status='pending'")
  .bind(ref,now(),o.id,owner(c)).run();
 if(r.meta.changes!==1)throw new ShopError('Este pedido ya cambió de estado.',409);
 return c.json({order:receipt(await order(c))});
}));
shopRoutes.post('/admin/orders/:id/decision',requireAdminAuth,safe(async c=>{
 const o=await order(c,true),b=await payload(c);
 if(o.method!=='transfer'||b.observed!==o.status||!['paid','cancelled'].includes(b.status)||
   !['pending','review'].includes(o.status)||b.amount!==o.amount||b.currency!==o.currency||b.checked!==true||
   (b.status==='paid'&&o.status!=='review'))throw new ShopError('Verifica el estado y el importe del pedido.',409);
 const ref=b.status==='paid'?reference(b.reference):null;
 const r=await c.env.DB.prepare("UPDATE shop_orders SET status=?,bank_ref=?,verified_by=?,updated_at=? WHERE id=? AND method='transfer' AND status=?")
  .bind(b.status,ref,owner(c),now(),o.id,o.status).run();
 if(r.meta.changes!==1)throw new ShopError('El pedido se modificó. Vuelve a consultarlo.',409);
 return c.json({order:receipt(await order(c,true))});
}));
// Only the private service binding can confirm a hosted payment. Never trust browser redirects.
function bank(admin:boolean){return safe(async c=>{
 const o=await order(c,admin),b=await payload(c);
 if(o.method!=='bank'||!['start','status'].includes(b.action)||admin&&b.action!=='status')throw new ShopError('Operación no admitida.');
 if(o.status!=='pending')return c.json({order:receipt(o)});
 if(!simulated(c.env)&&b.action==='start')throw unavailable();
 if(!available(c.env)||b.action==='start'&&!(await settings(c.env)).online)throw new ShopError('El cobro bancario está desactivado.',503);
 const verified=await reconcile(c.env,o,b.action);
 const latest=await order(c,admin);
 return c.json({order:receipt(latest),payUrl:latest.status==='pending'&&!admin&&b.action==='start'?verified.payUrl:''});
})}
shopRoutes.post('/private/orders/:id/bank',requireCustomerAuth,bank(false));
shopRoutes.post('/admin/orders/:id/bank',requireAdminAuth,bank(true));

async function reconcile(env:Env,o:Order,action:'start'|'status'){
 let state='error';
 try{const verified=await reconcileBank(env,o,action);state=verified.status;return verified}
 finally{
  // Diagnostics must not turn an already reconciled payment into an apparent failure.
  try{await env.DB.prepare('INSERT INTO shop_payment_checks(order_id,state,checked_at) VALUES(?,?,?) ON CONFLICT(order_id) DO UPDATE SET state=excluded.state,checked_at=excluded.checked_at')
    .bind(o.id,state,now()).run()}catch{console.warn('No se pudo registrar diagnóstico bancario.')}
 }
}
async function reconcileBank(env:Env,o:Order,action:'start'|'status'){
 const credentials=await bankCredentials(env);
 const result=await env.BONAIRE_BANK!.fetch('https://bank.internal/'+action,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{'Content-Type':'application/json','Idempotency-Key':o.id},body:JSON.stringify({credentials,order:o.id,amount:o.amount,currency:o.currency,returnUrl:'https://bnergiv.com/carrito'})});
 if(!result.ok)throw new ShopError('El banco todavía no confirmó la operación.',503);
 const verified=bankResult(o,await result.json(),env.BANK_CHECKOUT_ORIGIN!);
 if(verified.status!=='pending'){
  await env.DB.prepare("UPDATE shop_orders SET status=?,bank_ref=?,verified_by='bank',updated_at=? WHERE id=? AND method='bank' AND status='pending'")
   .bind(verified.status,verified.ref,now(),o.id).run();
 }
 return verified;
}
// Every 15 minutes, visit at most 10 pending payments in round-robin order.
// No automatic release on timeout. A bank may have received the funds.
export async function checkBankOrders(env:Env){
 if(!available(env))return;
 const {results}=await env.DB.prepare("SELECT "+columns+" FROM shop_orders WHERE method='bank' AND status='pending' ORDER BY checked_at,created_at LIMIT 10").all<Order>();
 for(const row of results){
  try{await reconcile(env,row,'status')}catch{console.warn('Comprobación bancaria pendiente.')}
  await env.DB.prepare("UPDATE shop_orders SET checked_at=? WHERE id=? AND status='pending'").bind(now(),row.id).run();
 }
}
