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
await request('/admin/orders/summary','mod',undefined,403);
const summary=await request('/admin/orders/summary','owner');
assert.equal(summary.groups.reduce((n,r)=>n+r.count,0),2);
assert.equal(summary.checks.find(r=>r.order_id===bank.order.id).state,'paid');
console.log('PASS shopping API, isolated SQLite, 40 migrations, permissions, transfer, idempotency, synthetic banking reconciliation');

import {adminCustomersRoutes} from '../src/routes/admin-customers.ts';
import {retryRequestAssets} from '../src/routes/request-removal.ts';
async function inbox(path,user='owner',body,code=200){
 const res=await adminCustomersRoutes.request('https://example.invalid/requests'+path,{method:body?'POST':'GET',
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+tokens[user]},body:body?JSON.stringify(body):undefined},env);
 assert.equal(res.status,code,path);return res.json();
}
let race=false;
env.DB.batch=async jobs=>{
 if(race){race=false;db.exec("UPDATE requests SET updated_at='changed' WHERE id='rq'")}
 db.exec('BEGIN');try{const receipts=[];for(const j of jobs)receipts.push(await j.run());db.exec('COMMIT');return receipts}
 catch(e){db.exec('ROLLBACK');throw e}
};
db.exec(`INSERT INTO requests(id,title,type,customer_id) VALUES ('rq','Prueba','installation','buyer'),('linked','Protegida','repair','buyer');
 INSERT INTO appointments(id,title,request_id,starts_at,ends_at) VALUES('appt','Visita','rq','2026','2027');
 INSERT INTO appointments_notes(id,appointment_id,note) VALUES ('n','appt','detalle');
 INSERT INTO request_images(id,request_id,customer_id,r2_key,content_type) VALUES ('img','rq','buyer','demo.jpg','image/jpeg');
 INSERT INTO request_financial_declarations(id,request_id,actor_id,source,funding_stage,payment_method,notes,created_at)
 VALUES ('money','linked','owner','customer_reported','not_confirmed','transfer','demo','2026');`);
await inbox('/rq/removal','mod',undefined,403);
const act=(id,scope,plan,code=200)=>inbox('/'+id+'/removal','owner',{scope,version:plan.version,confirm:true},code);
const protectedPlan=await inbox('/linked/removal');
assert.equal(protectedPlan.locked.length,1);
await act('linked','cascade',protectedPlan,409);await act('linked','hide',protectedPlan);
assert.equal((await inbox('?page=1')).total,1);
assert.equal((await inbox('?page=1&withdrawn=1')).requests[0].id,'linked');
await act('linked','restore',await inbox('/linked/removal'));
const preview=await inbox('/rq/removal');
assert.equal(preview.allowRemove,false);assert.equal(preview.related.length,3);
await act('rq','remove',preview,409);
race=true;await act('rq','cascade',preview,409);
assert.equal(db.prepare('SELECT COUNT(*) n FROM appointments_notes').get().n,1);
await act('rq','cascade',preview,409);
const deleted=await act('rq','cascade',await inbox('/rq/removal'));
assert.equal(deleted.pending,true);
env.BUCKET={delete:async key=>assert.equal(key,'demo.jpg')};await retryRequestAssets(env);
for(const t of ['request_asset_cleanup','appointments','appointments_notes','request_images'])assert.equal(db.prepare('SELECT COUNT(*) n FROM '+t).get().n,0);
assert.equal(db.prepare('SELECT COUNT(*) n FROM request_financial_declarations').get().n,1);
assert.ok(db.prepare("SELECT id FROM customers WHERE id='buyer'").get());
assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
console.log('PASS withdrawal, restore, protected records, concurrent update, deletion batch and deferred file removal');
import {bankCredentials} from '../src/payment-connections.ts';
const endpoint='/admin/checkout/connections';
const conn={provider:'bank',action:'replace',revision:0,identifier:'synthetic',secret:crypto.randomUUID()};
await request(endpoint,'mod',undefined,403);
await request(endpoint,'owner',conn,503,'PUT');
env.BONAIRE_PAYMENT_MASTER=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
await request(endpoint,'owner',conn,409,'PUT');
env.BONAIRE_BANK={fetch:async(url,init)=>{assert.equal(url,'https://bank.internal/credentials/check');assert.equal(init.redirect,'error');return Response.json({valid:true,provider:'bank'})}};
await request(endpoint,'owner',conn,409,'PUT');
await request('/admin/checkout','owner',{...config,version:2,online:false},200,'PUT');
const status=await request(endpoint,'owner',conn,200,'PUT');
assert.equal(status.providers[0].configured,true);
assert.ok(!JSON.stringify(status).includes(conn.secret));
assert.ok(!JSON.stringify(db.prepare('SELECT * FROM shop_connections').all()).includes(conn.secret));
assert.equal((await bankCredentials(env)).secret,conn.secret);
await request(endpoint,'owner',conn,409,'PUT');
const rotated={...conn,secret:crypto.randomUUID(),revision:1};
await request(endpoint,'owner',rotated,200,'PUT');
assert.equal((await bankCredentials(env)).secret,rotated.secret);
await request(endpoint,'owner',{provider:'bank',action:'remove',revision:2},200,'PUT');
await assert.rejects(()=>bankCredentials(env));
await request(endpoint,'owner',{...conn,provider:'paypal'},409,'PUT');
console.log('PASS payment connections, protected metadata, verification, stale revision, rotation and disconnection');

assert.equal((await request(endpoint,'owner')).providers.find(p=>p.provider==='applepay').connected,false);
await request(endpoint,'owner',{...conn,provider:'applepay'},409,'PUT');
env.BONAIRE_APPLEPAY={fetch:async(url)=>{assert.equal(url,'https://applepay.internal/credentials/check');return Response.json({valid:true,provider:'applepay'})}};
const apple=await request(endpoint,'owner',{...conn,provider:'applepay'},200,'PUT');
assert.equal(apple.providers.find(p=>p.provider==='applepay').configured,true);
assert.ok(!JSON.stringify(apple).includes(conn.secret));
assert.equal((await request('/public/checkout')).applepay,undefined);

import {adminRoutes} from '../src/routes/admin.ts';
import {hashPassword,comparePassword} from '../src/auth.ts';
const originalPassword='synthetic-client-password';
db.prepare('UPDATE customers SET email=?,password_hash=? WHERE id=?').run('hire@example.invalid',await hashPassword(originalPassword),'buyer');
async function staff(user,body,code=200){
 const r=await adminRoutes.request('https://example.invalid/users',{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tokens[user]},body:body?JSON.stringify(body):undefined},env);
 assert.equal(r.status,code,await r.clone().text());return r.json();
}
await staff('mod',{customerId:'buyer',password:'synthetic-staff-password',role:'admin'},403);
await staff('owner',{customerId:'buyer',password:originalPassword,role:'operator'},400);
await staff('owner',{email:'hire@example.invalid',password:'synthetic-staff-password',role:'operator'},409);
const hired=await staff('owner',{customerId:'buyer',password:'synthetic-staff-password',role:'operator'},201);
assert.equal((await staff('owner')).users.find(u=>u.id===hired.id).customer_id,'buyer');
assert.equal(await comparePassword(originalPassword,db.prepare('SELECT password_hash FROM customers WHERE id=?').get('buyer').password_hash),true);
assert.equal(await comparePassword(originalPassword,db.prepare('SELECT password_hash FROM admin_users WHERE id=?').get(hired.id).password_hash),false);
await staff('owner',{customerId:'buyer',password:'another-synthetic-password',role:'operator'},409);
assert.equal((await request('/private/orders','buyer')).orders.length,2);
console.log('PASS linked customer creates separate staff ID and password, keeps customer access, prevents operator escalation');
