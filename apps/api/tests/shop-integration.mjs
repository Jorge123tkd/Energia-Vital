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
const env={ENVIRONMENT:'qa',DB:{prepare},JWT_SECRET:crypto.randomUUID()+crypto.randomUUID()};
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
env.ENVIRONMENT='production';
const live=await request('/public/checkout');
assert.equal(live.manual,false);assert.equal(live.online,false);
await request('/private/orders','buyer',cart,409);
await request('/private/orders','buyer',{...cart,method:'bank'},409);
await request('/admin/checkout','owner',config,409,'PUT');
await request('/admin/checkout/connections','owner',{provider:'bank',action:'replace'},409,'PUT');
assert.equal(db.prepare('SELECT COUNT(*) n FROM shop_orders').get().n,0);
env.ENVIRONMENT='qa';
console.log('PASS production rejects both legacy payment methods even when previously enabled');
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
console.log('PASS shopping API, isolated SQLite, all migrations, permissions, transfer, idempotency, synthetic banking reconciliation');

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

import {specialistRoutes} from '../src/routes/specialists.ts';
import {publicRoutes} from '../src/routes/public.ts';
const profPassword='test-professional-password-2026!';
const memberTokens={};
async function prof(path,who='',data,code=200,method=data===undefined?'GET':'POST'){
 const token=memberTokens[who]||tokens[who];
 const resp=await specialistRoutes.request('https://example.invalid'+path,{method,headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...(token?{Authorization:'Bearer '+token}:{})},body:data===undefined?undefined:JSON.stringify(data)},env);
 const json=await resp.json();assert.equal(resp.status,code,path+' '+JSON.stringify(json));return json;
}
db.prepare('UPDATE customers SET email=?,password_hash=? WHERE id=?').run('newhire@example.invalid',await hashPassword(originalPassword),'guest2');
await prof('/admin/users','mod',{email:'new@example.invalid',role:'manager',password:profPassword},403);
await prof('/admin/users','owner',{customerId:'guest2',role:'engineer',password:originalPassword},400);
await prof('/admin/users','owner',{customerId:'buyer',role:'manager',password:profPassword},409);
const employees={};
for(const role of ['manager','marketing','designer','engineer','worker']){
 const identity=role==='engineer'?{customerId:'guest2'}:{email:role+'@example.invalid'};
 const {id}=await prof('/admin/users','owner',{...identity,role,password:profPassword,display_name:role},201);
 employees[role]=id;
 const login=await prof('/login','',{email:role==='engineer'?'newhire@example.invalid':identity.email,password:profPassword});
 memberTokens[role]=login.token;assert.match(login.token,/^evstaff_[a-f0-9]{64}$/);assert.equal(login.user.role,role);
 assert.equal((await prof('/workspace/me',role)).user.role,role);
 const persisted=db.prepare('SELECT fingerprint FROM specialist_sessions WHERE specialist_id=?').get(id);assert.notEqual(persisted.fingerprint,login.token);
 assert.equal((await prof('/workspace/work',role)).items.length,0);
 const oldApi=await adminRoutes.request('https://example.invalid/users',{headers:{Authorization:'Bearer '+login.token}},env);assert.equal(oldApi.status,401);
 const forbidden=await shopRoutes.request('https://example.invalid/admin/orders',{headers:{Authorization:'Bearer '+login.token}},env);assert.equal(forbidden.status,401);
}
await staff('owner',{customerId:'guest2',password:'separate-legacy-staff-pass',role:'operator'},409);
assert.equal(await comparePassword(originalPassword,db.prepare("SELECT password_hash FROM customers WHERE id='guest2'").get().password_hash),true);
assert.equal((await prof('/admin/users','owner')).users.length,5);
await prof('/admin/users','worker',undefined,401);
await prof('/workspace/me','owner',undefined,401);
await prof('/workspace/me','buyer',undefined,401);
db.exec(`INSERT INTO requests(id,title,type,description,preferred_date) VALUES('privacy-req','PRIVATE_TITLE','installation','PRIVATE_NOTES','2026-12-20');
INSERT INTO appointments(id,title,starts_at,ends_at) VALUES('privacy-appt','PRIVATE_APPT','2026-12-20T14:00:00.000Z','2026-12-20T15:00:00.000Z')`);
for(const role of Object.keys(employees)){
 const agenda=await prof('/workspace/calendar?month=2026-12',role);
 assert.ok(agenda.appointments.some(a=>a.starts_at==='2026-12-20T14:00:00.000Z'));
 assert.ok(!JSON.stringify(agenda).includes('PRIVATE_'));assert.ok(!JSON.stringify(agenda).includes('privacy-appt'));
}
await prof('/admin/users/'+employees.worker+'/work','owner',{title:'No gestionar expedientes',request_id:'privacy-req'},400);
const task=await prof('/admin/users/'+employees.manager+'/work','owner',{title:'Revisar solicitud',brief:'Revisar estado',due_date:'2026-12-20',request_id:'privacy-req'},201);
const assignedItem=(await prof('/workspace/work','manager')).items[0];
assert.equal(assignedItem.request_title,'PRIVATE_TITLE');assert.equal((await prof('/workspace/work','worker')).items.length,0);
await prof('/workspace/work/'+task.id,'worker',{status:'submitted',result:'ajeno',version:assignedItem.updated_at},409,'PATCH');
await prof('/workspace/work/'+task.id,'manager',{status:'submitted',result:'Revisado',version:assignedItem.updated_at},200,'PATCH');
await prof('/workspace/work/'+task.id,'manager',{status:'in_progress',result:'Repetido',version:assignedItem.updated_at},409,'PATCH');
await prof('/admin/work/'+task.id+'/review','manager',{},401);
await prof('/admin/work/'+task.id+'/review','owner',{});
assert.equal((await prof('/workspace/work','manager')).items[0].status,'reviewed');
await prof('/workspace/catalog/categories','worker',undefined,403);
await prof('/workspace/catalog/drafts','worker',{name:'No autorizado'},403);
const cats=await prof('/workspace/catalog/categories','marketing');assert.ok(cats.categories.some(c=>c.id==='solar-demo'));
const draft=await prof('/workspace/catalog/drafts','marketing',{name:'Borrador de panel',category_id:'solar-demo',description:'Descripción',price:50},201);
assert.equal(draft.published,false);assert.equal(db.prepare('SELECT is_active FROM products WHERE id=?').get(draft.id).is_active,0);
assert.equal((await publicRoutes.request('https://example.invalid/products/'+draft.id,{},env)).status,404);
await prof('/admin/work/'+draft.task+'/review','owner',{});
assert.equal(db.prepare('SELECT is_active FROM products WHERE id=?').get(draft.id).is_active,0);
await prof('/admin/users/'+employees.manager,'owner',{role:'admin'},400,'PATCH');
await prof('/admin/users/'+employees.manager,'owner',{role:'worker'},200,'PATCH');
await prof('/workspace/me','manager',undefined,401);
memberTokens.manager=(await prof('/login','',{email:'manager@example.invalid',password:profPassword})).token;
assert.equal((await prof('/workspace/work','manager')).items.length,0);
await prof('/admin/users/'+employees.worker,'owner',{is_active:false},200,'PATCH');
await prof('/workspace/me','worker',undefined,401);
await prof('/workspace/logout','designer',{});
await prof('/workspace/me','designer',undefined,401);
assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
console.log('PASS specialist isolation, five roles, independent customer link, team calendar privacy, task ownership, unpublished product, revocation');
await prof('/workspace/password','engineer',{current_password:profPassword,new_password:originalPassword},400);
await prof('/workspace/password','engineer',{current_password:profPassword,new_password:'replacement-pass-2026'},200);
await prof('/workspace/me','engineer',undefined,401);
await prof('/login','',{email:'newhire@example.invalid',password:profPassword},401);
const updated=await prof('/login','',{email:'newhire@example.invalid',password:'replacement-pass-2026'});
assert.equal(updated.user.id,employees.engineer);
assert.ok(await comparePassword(originalPassword,db.prepare("SELECT password_hash FROM customers WHERE id='guest2'").get().password_hash));
console.log('PASS professional password changes revoke sessions without changing customer credential');

// Private company figures never appear in a product record or in checkout.
{
 const route='/admin/economy/product';
 await request(route,'mod',undefined,403);await request(route,'buyer',undefined,401);
 const record={entity:'p',expected:0,payload:{cost:700,note:'Recibo QA'}};
 const added=await request(route,'owner',record,201);assert.equal(added.revision,1);
 assert.equal(added.payload.currency,'CUP');assert.equal(added.actor,'owner');
 await request(route,'owner',record,409);
 await request(route,'owner',{...record,expected:1,payload:{cost:-5,note:''}},400);
 await request(route,'owner',{...record,expected:1,payload:{cost:900,note:'Revisión QA'}},201);
 const latest=await request(route,'owner');assert.equal(latest.items.length,1);
 assert.equal(latest.items[0].payload.cost,900);
 assert.throws(()=>db.exec("DELETE FROM studio_economic_revisions"));
 assert.throws(()=>db.exec("UPDATE studio_economic_revisions SET payload='{}'"));
 const defaults={entity:'company',expected:0,payload:{supplier:'Bonaire QA',notices_supplier:'',payment:'',schedule:'',warranty:'',changes:'',obligations:'',delivery:''}};
 await request('/admin/economy/defaults','owner',defaults,201);
 const annual='/admin/economy/annual?year=2026&generation=test';
 const totals={entity:'demo-proj',expected:0,payload:{values:[100,200,300,400,500],request:'test-economy',dossier:'test-dossier',note:'Cierre QA'}};
 await request(annual,'owner',totals,409);
 db.exec("INSERT INTO requests(id,title,type,description,preferred_date) VALUES('test-economy','Test','installation','Test','2026-12-20');INSERT INTO warehouse_project_links(project_id,request_id,linked_by) VALUES('demo-proj','test-economy','owner')");
 await request(annual,'owner',totals,201);await request(annual,'owner',totals,409);
 assert.equal((await request(annual,'owner')).items[0].payload.values[1],200);
 assert.equal((await request(annual.replace('2026','2025'),'owner')).items.length,0);
 console.log('PASS business revisions, admin boundaries, product costs, contract defaults, linked annual report')
}
// Catalog intake is one unit of work. A duplicate code must roll back the product insert.
{
 const intake={sku:'EV-P600',unit:'ud',warehouse:'Principal',note:'Factura privada',extra:500,purchase:9000,attempt:crypto.randomUUID()};
 const data={name:'Panel 600',category_id:'solar-demo',price:150,currency:'USD',stock_quantity:10,intake};
 async function call(path,user,body,status,method=body?'POST':'GET'){
  const result=await adminRoutes.request('https://example.invalid'+path,{method,headers:{Authorization:'Bearer '+tokens[user],'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined},env);
  const raw=await result.text();assert.equal(result.status,status,path+' '+raw.slice(0,160));return JSON.parse(raw);
 }
 await call('/products','owner',{...data,intake:null},400);
 await call('/products','mod',data,403);
 await call('/product-intake','buyer',data,401);
 await call('/product-intake','mod',{...data,is_active:true},403);
 await call('/product-intake','mod',{...data,intake:{...intake,purchase:-1}},400);
 await call('/product-intake/categories','mod',undefined,200);
 const {id}=await call('/product-intake','mod',data,201);
 assert.equal((await call('/product-intake','mod',data,200)).id,id);
 await call('/product-intake','mod',{...data,price:300},409);
 await call('/products','owner',{...data,intake:{...intake,sku:'ev-p600',attempt:crypto.randomUUID()}},409);
 assert.equal(db.prepare("SELECT count(*) n FROM products WHERE name='Panel 600'").get().n,1);
 const p=db.prepare('SELECT * FROM products WHERE id=?').get(id);
 assert.equal(p.is_active,0);assert.equal(p.stock_quantity,10);assert.ok(!JSON.stringify(p).includes('Factura privada'));
 await call('/products/'+id,'mod',{is_active:true},403,'PATCH');
 await call('/products/'+draft.id,'owner',{is_active:true},409,'PATCH');
 await call('/products/'+id,'owner',{is_active:true},200,'PATCH');
 assert.equal((await call('/products','owner',undefined,200)).products.find(x=>x.id===id).sku,'EV-P600');
 const other=await call('/products','owner',{...data,is_active:true,intake:{...intake,sku:'EV-P601',attempt:crypto.randomUUID()}},201);
 assert.equal((await call('/products','owner',undefined,200)).products.find(x=>x.id===other.id).is_active,1);
 const external=await publicRoutes.request('https://example.invalid/products/'+id,{},env);
 assert.equal(external.status,200);assert.doesNotMatch(await external.text(),/Factura privada|purchase_cents|cost_revision|warehouse/);
 const lines=JSON.stringify([{product_id:id,description:'Panel',quantity:2,unit_price_usd_cents:15000,line_total_usd_cents:30000}]);
 db.prepare("INSERT INTO commercial_quote_versions(id,request_id,version_no,title,items_json,subtotal_cents,total_cents,created_by,created_at,updated_at) VALUES('quote-demo','test-economy',1,'Panel',?,30000,30000,'owner','2026','2026')").run(lines);
 db.exec("UPDATE commercial_quote_versions SET status='in_review' WHERE id='quote-demo';UPDATE commercial_quote_versions SET status='approved_internal',reviewed_by='owner',reviewed_at='2026-12-21' WHERE id='quote-demo'");
 await request('/admin/economy/product','owner',{entity:id,expected:1,payload:{cost:12100,note:'Nuevo precio'}},201);
 await request('/admin/economy/approved-costs','mod',{ids:['quote-demo']},403);
 const history=await request('/admin/economy/approved-costs','owner',{ids:['quote-demo']});
 assert.equal(history.items[0].cost,9500);assert.equal(history.items[0].cost_revision,1);
 assert.equal(db.prepare('SELECT stock_quantity FROM products WHERE id=?').get(id).stock_quantity,10);
 console.log('PASS atomic intake, moderation, retry, publication and historical quote cost, no stock movement');
}
