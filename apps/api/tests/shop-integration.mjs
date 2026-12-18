// Bundle with the workspace esbuild. The Hono routes, session middleware and migration are real.
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {shopRoutes,checkBankOrders} from '../src/routes/shop.ts';
import {generateTokenPair} from '../src/auth.ts';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync('apps/api/migrations').filter(v=>v.endsWith('.sql')).sort())db.exec(readFileSync('apps/api/migrations/'+file,'utf8'));
function prepare(sql){const stmt=db.prepare(sql);let args=[];return {
 bind(...v){args=v;return this},first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})
}}
const env={DB:{prepare},JWT_SECRET:crypto.randomUUID()+crypto.randomUUID()};
const tokens={};
for(const [user,role] of [['owner','admin'],['mod','operator'],['buyer','customer'],['guest2','customer']]){
 const type=role==='customer'?'customer':'admin';
 db.prepare("INSERT INTO auth_sessions(id,user_id,user_type,created_at,expires_at) VALUES(?,?,?,'2026','2099')").run(user,user,type);
 if(type==='admin')db.prepare("INSERT INTO admin_users(id,email,password_hash,role) VALUES(?,?,'test',?)").run(user,user+'@example.invalid',role);
 else db.prepare('INSERT INTO customers(id,name) VALUES(?,?)').run(user,user);
 tokens[user]=(await generateTokenPair(env,user,type,role,user)).access_token;
}
db.exec("INSERT INTO categories(id,name,slug) VALUES('solar-demo','Solar','demo-solar');INSERT INTO products(id,category_id,name,slug,price,currency,stock_quantity,stock_status) VALUES('p','solar-demo','Panel','demo-panel',12.5,'CUP',10,'in_stock')");
async function request(path,user='',body,code=200,method=body?'POST':'GET'){
 const res=await shopRoutes.request('https://example.invalid'+path,{method,headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+tokens[user]}:{})},body:body?JSON.stringify(body):undefined},env);
 const json=await res.json();assert.equal(res.status,code,path+' '+JSON.stringify(json));return json;
}
const config={version:0,manual:true,online:false,currency:'CUP',instructions:'Instrucciones simuladas'};
const item={id:'p',unit:1250,qty:2},cart={method:'transfer',items:[item],attempt:crypto.randomUUID(),version:1,currency:'CUP'};
await request('/private/orders','',cart,401);await request('/private/orders','owner',cart,401);
await request('/admin/checkout','mod',undefined,403);
await request('/admin/checkout','owner',{...config,online:true},409,'PUT');
await request('/admin/checkout','owner',config,200,'PUT');
assert.equal((await request('/public/checkout')).instructions,undefined);
await request('/private/orders','buyer',{...cart,items:[{...item,unit:1}]},409);
const {order}=await request('/private/orders','buyer',cart,201);
assert.equal(order.amount,2500);assert.equal((await request('/private/orders','buyer',cart)).order.id,order.id);
const customer='/private/orders/'+order.id,admin='/admin/orders/'+order.id;
const proof={reference:'FAKE-54321'};await request(customer+'/transfer','guest2',proof,404);
await request(customer+'/transfer','buyer',proof);
const decision={reference:'BANK-54321',checked:true,status:'paid',observed:'review',amount:2500,currency:'CUP'};
await request(admin+'/decision','mod',decision,403);await request(admin+'/decision','owner',decision);await request(admin+'/decision','owner',decision,409);
assert.equal((await request('/private/orders','buyer')).orders[0].status,'paid');
assert.equal((await request('/private/orders','guest2')).orders.length,0);
env.BANK_CHECKOUT_ORIGIN='https://bank.example';
env.BONAIRE_BANK={async fetch(url,init){const r=JSON.parse(init.body);return Response.json({...r,...(url.endsWith('start')?{status:'pending',url:'https://bank.example/pay'}:{status:'paid',transaction:'TEST-22334'})})}};
await request('/admin/checkout','owner',{...config,online:true,version:1},200,'PUT');
const bank=await request('/private/orders','buyer',{...cart,method:'bank',version:2,attempt:crypto.randomUUID()},201);
assert.equal((await request('/private/orders/'+bank.order.id+'/bank','buyer',{action:'start'})).payUrl,'https://bank.example/pay');
await checkBankOrders(env);
assert.equal((await request('/private/orders','buyer')).orders.find(o=>o.id===bank.order.id).status,'paid');
assert.equal((await request('/admin/orders?history=1','owner')).orders.length,2);
console.log('PASS shopping API, isolated SQLite, 37 migrations, permissions, transfer, idempotency, synthetic banking reconciliation');
