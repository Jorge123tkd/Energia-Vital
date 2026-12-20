import { Hono } from 'hono';
import type { Env } from '../types';
import { comparePassword, hashPassword, type JwtPayload } from '../auth';
import { requireAdminAuth } from '../middleware';
import { rateLimited } from '../rate-limit';
import { calendarMonthWindow } from '../staff-calendar';

const kinds = {manager:'operations',marketing:'catalog',designer:'design',engineer:'engineering',worker:'installation'} as const;
type Role = keyof typeof kinds;
type Member = {id:string;email:string;display_name:string;role:Role;is_active:number};
const roleValid=(r:unknown):r is Role=>typeof r==='string'&&Object.hasOwn(kinds,r);
const clean=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
const pwdValid=(v:unknown):v is string=>typeof v==='string'&&v.length>=12&&v.length<=128;
const dateValid=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const body=async(c:{req:{json:()=>Promise<unknown>}})=>{
 const v=await c.req.json().catch(()=>null);
 return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
};
const hex=(b:ArrayBuffer|Uint8Array)=>Array.from(b instanceof Uint8Array?b:new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const fingerprint=async(t:string)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
const authFormat=/^Bearer (evstaff_[a-f0-9]{64})$/;
const now=()=>new Date().toISOString();
export const specialistRoutes = new Hono<{Bindings:Env;Variables:{user?:JwtPayload;member?:Member;staffFingerprint?:string}}>();
specialistRoutes.use('*',async(c,next)=>{await next();c.header('Cache-Control','private, no-store');});
specialistRoutes.use('/admin/*',requireAdminAuth);
specialistRoutes.get('/admin/users',async c=>{
 const {results}=await c.env.DB.prepare(`SELECT s.id,s.email,s.display_name,s.role,s.is_active,s.created_at,s.customer_id,c.name AS customer_name
 FROM specialist_users s LEFT JOIN customers c ON c.id=s.customer_id ORDER BY s.created_at DESC`).all();
 return c.json({users:results||[]});
});
specialistRoutes.post('/admin/users',async c=>{
 const b=await body(c);if(!b)return c.json({error:'Datos inválidos.'},400);
 const customerId=clean(b.customerId,128);
 if(customerId&&b.email!==undefined)return c.json({error:'Selecciona un cliente sin introducir otro correo.'},400);
 const customer=customerId?await c.env.DB.prepare('SELECT id,name,email,password_hash FROM customers WHERE id=? AND is_active=1').bind(customerId).first<{id:string;name:string;email:string;password_hash:string|null}>():null;
 if(customerId&&!customer)return c.json({error:'Cliente activo no encontrado.'},404);
 const email=clean(customer?.email??b.email,254).toLowerCase(),name=clean(customer?.name??b.display_name,120)||email;
 const password=b.password,role=b.role;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!pwdValid(password)||!roleValid(role))return c.json({error:'Correo, cargo y contraseña de 12 a 128 caracteres obligatorios.'},400);
 if(!customer&&await c.env.DB.prepare('SELECT id FROM customers WHERE lower(email)=?').bind(email).first())return c.json({error:'Ese correo pertenece a un cliente. Selecciona Contratar cliente.'},409);
 if(customer?.password_hash&&await comparePassword(password,customer.password_hash))return c.json({error:'Usa una contraseña distinta de la de cliente.'},400);
 const id=crypto.randomUUID(),time=now(),actor=c.var.user!.user_id,hash=await hashPassword(password);
 try{
 // A linked customer must remain active and unchanged while the account is created.
 const ins=customer?c.env.DB.prepare(`INSERT INTO specialist_users(id,email,display_name,password_hash,role,customer_id,created_by,created_at,updated_at)
 SELECT ?,?,?,?,?,id,?,?,? FROM customers WHERE id=? AND is_active=1 AND lower(email)=? AND password_hash IS ?`).bind(id,email,name,hash,role,actor,time,time,customerId,email,customer.password_hash):
 c.env.DB.prepare(`INSERT INTO specialist_users(id,email,display_name,password_hash,role,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)`).bind(id,email,name,hash,role,actor,time,time);
 const [receipt]=await c.env.DB.batch([ins,c.env.DB.prepare(`INSERT INTO audit_logs(id,admin_user_id,action,entity_type,entity_id,details,created_at)
 SELECT ?,?,'specialist_created','specialist_users',id,?,? FROM specialist_users WHERE id=?`).bind(crypto.randomUUID(),actor,JSON.stringify({role,customerId:customerId||null}),time,id)]);
 if(receipt.meta.changes!==1)return c.json({error:'El cliente cambió. Actualiza la búsqueda.'},409);
 }catch(e){if(/constraint|unique|staff_identity_conflict/i.test(String(e)))return c.json({error:'El correo o cliente ya tiene una cuenta de personal.'},409);throw e;}
 return c.json({id},201);
});
specialistRoutes.patch('/admin/users/:id',async c=>{
 const b=await body(c),id=c.req.param('id');
 if(!b||Object.keys(b).length!==1||(!roleValid(b.role)&&typeof b.is_active!=='boolean'))return c.json({error:'Selecciona un cargo profesional o estado válido.'},400);
 const old=await c.env.DB.prepare('SELECT role,is_active FROM specialist_users WHERE id=?').bind(id).first<{role:Role;is_active:number}>();
 if(!old)return c.json({error:'Cuenta no encontrada.'},404);
 const time=now(),role=roleValid(b.role)?b.role:old.role,active=typeof b.is_active==='boolean'?Number(b.is_active):old.is_active;
 // Task permissions are re-evaluated against the current role. Revoke all tokens.
 await c.env.DB.batch([(roleValid(b.role)?c.env.DB.prepare('UPDATE specialist_users SET role=?,updated_at=? WHERE id=?').bind(role,time,id):c.env.DB.prepare('UPDATE specialist_users SET is_active=?,updated_at=? WHERE id=?').bind(active,time,id)),
 c.env.DB.prepare('DELETE FROM specialist_sessions WHERE specialist_id=?').bind(id),
 c.env.DB.prepare(`INSERT INTO audit_logs(id,admin_user_id,action,entity_type,entity_id,details,created_at) VALUES(?,?,'specialist_permissions','specialist_users',?,?,?)`).bind(crypto.randomUUID(),c.var.user!.user_id,id,JSON.stringify({role,active}),time)]);
 return c.json({ok:true});
});
specialistRoutes.get('/admin/users/:id/work',async c=>{
 const id=c.req.param('id');
 const {results}=await c.env.DB.prepare('SELECT id,kind,title,brief,due_date,status,result,updated_at,request_id,draft_product_id FROM specialist_work_items WHERE specialist_id=? ORDER BY updated_at DESC LIMIT 200').bind(id).all();
 return c.json({items:results||[]});
});
specialistRoutes.post('/admin/users/:id/work',async c=>{
 const id=c.req.param('id'),b=await body(c),title=clean(b?.title,160),brief=clean(b?.brief,4000),due=clean(b?.due_date,10);
 if(!title||(due&&!dateValid(due)))return c.json({error:'Indica una tarea y fecha válida.'},400);
 const user=await c.env.DB.prepare('SELECT role FROM specialist_users WHERE id=? AND is_active=1').bind(id).first<{role:Role}>();
 if(!user||!roleValid(user.role))return c.json({error:'Miembro activo no encontrado.'},404);
 const requestId=clean(b?.request_id,128);
 if(requestId&&(user.role!=='manager'||!await c.env.DB.prepare('SELECT r.id FROM requests r WHERE r.id=? AND NOT EXISTS(SELECT 1 FROM request_withdrawals w WHERE w.request_id=r.id)').bind(requestId).first()))return c.json({error:'Selecciona una solicitud activa para un gestor.'},400);
 const time=now(),task=crypto.randomUUID();
 const inserted=await c.env.DB.prepare(`INSERT INTO specialist_work_items(id,specialist_id,kind,title,brief,due_date,request_id,created_by,created_at,updated_at)
 SELECT ?,id,?,?,?,?,?,?,?,? FROM specialist_users WHERE id=? AND is_active=1 AND role=?`).bind(task,kinds[user.role],title,brief,due||null,requestId||null,c.var.user!.user_id,time,time,id,user.role).run();
 if(inserted.meta.changes!==1)return c.json({error:'El cargo cambió; vuelve a cargar.'},409);
 return c.json({id:task},201);
});
specialistRoutes.post('/admin/work/:id/review',async c=>{
 const r=await c.env.DB.prepare("UPDATE specialist_work_items SET status='reviewed',updated_at=? WHERE id=? AND status='submitted'").bind(now(),c.req.param('id')).run();
 return r.meta.changes===1?c.json({ok:true}):c.json({error:'La tarea no está pendiente de revisión.'},409);
});
specialistRoutes.post('/login',async c=>{
 if(await rateLimited(c.env,c.req.raw,'specialist_login',10,900))return c.json({error:'Demasiados intentos. Intenta más tarde.'},429);
 const b=await body(c),email=clean(b?.email,254).toLowerCase(),password=b?.password;
 if(!email||!pwdValid(password))return c.json({error:'Credenciales no válidas.'},401);
 const user=await c.env.DB.prepare('SELECT id,email,display_name,role,is_active,password_hash FROM specialist_users WHERE email=?').bind(email).first<Member&{password_hash:string}>();
 if(!user||!user.is_active||!roleValid(user.role)||!await comparePassword(password,user.password_hash))return c.json({error:'Credenciales no válidas.'},401);
 const token='evstaff_'+hex(crypto.getRandomValues(new Uint8Array(32))),time=now(),expires=new Date(Date.now()+8*60*60*1000).toISOString();
 const [receipt]=await c.env.DB.batch([c.env.DB.prepare(`INSERT INTO specialist_sessions(fingerprint,specialist_id,expires_at,created_at)
 SELECT ?,id,?,? FROM specialist_users WHERE id=? AND role=? AND is_active=1 AND password_hash=?`).bind(await fingerprint(token),expires,time,user.id,user.role,user.password_hash),
 c.env.DB.prepare('DELETE FROM specialist_sessions WHERE specialist_id=? AND expires_at<=?').bind(user.id,time)]);
 if(receipt.meta.changes!==1)return c.json({error:'Credenciales no válidas.'},401);
 return c.json({token,expires_at:expires,user:{id:user.id,email:user.email,display_name:user.display_name,role:user.role}});
});
specialistRoutes.use('/workspace/*',async(c,next)=>{
 const match=authFormat.exec(c.req.header('authorization')||'');
 if(!match)return c.json({error:'Inicia sesión con tu cuenta profesional.'},401);
 const hash=await fingerprint(match[1]);
 const user=await c.env.DB.prepare(`SELECT u.id,u.email,u.display_name,u.role,u.is_active FROM specialist_sessions s JOIN specialist_users u ON u.id=s.specialist_id
 WHERE s.fingerprint=? AND s.expires_at>? AND u.is_active=1`).bind(hash,now()).first<Member>();
 if(!user||!roleValid(user.role))return c.json({error:'Sesión profesional vencida o revocada.'},401);
 c.set('member',user);c.set('staffFingerprint',hash);await next();
});
specialistRoutes.get('/workspace/me',c=>c.json({user:c.var.member}));
specialistRoutes.post('/workspace/logout',async c=>{
 await c.env.DB.prepare('DELETE FROM specialist_sessions WHERE fingerprint=?').bind(c.var.staffFingerprint).run();
 return c.json({ok:true});
});
specialistRoutes.get('/workspace/calendar',async c=>{
 const month=c.req.query('month')||'',range=calendarMonthWindow(month),user=c.var.member!;
 if(!range)return c.json({error:'Mes no válido.'},400);
 // General team visibility: no customer names, contacts, locations or record IDs.
 const [a,r,w]=await Promise.all([
 c.env.DB.prepare("SELECT starts_at,ends_at,status FROM appointments WHERE status!='cancelled' AND starts_at<? AND ends_at>? ORDER BY starts_at LIMIT 501").bind(range.end,range.start).all(),
 c.env.DB.prepare("SELECT preferred_date,status FROM requests WHERE status!='cancelled' AND preferred_date>=? AND preferred_date<? ORDER BY preferred_date LIMIT 501").bind(range.monthStart,range.monthEnd).all(),
 c.env.DB.prepare('SELECT title,due_date,status FROM specialist_work_items WHERE specialist_id=? AND kind=? AND due_date>=? AND due_date<? ORDER BY due_date LIMIT 501').bind(user.id,kinds[user.role],range.monthStart,range.monthEnd).all()]);
 const aa=a.results||[],rr=r.results||[],ww=w.results||[];
 return c.json({month,timezone:'America/Havana',appointments:aa.slice(0,500),requests:rr.slice(0,500),tasks:ww.slice(0,500),truncated:[aa,rr,ww].some(x=>x.length>500)});
});
specialistRoutes.get('/workspace/work',async c=>{
 const u=c.var.member!;
 const {results}=await c.env.DB.prepare(`SELECT w.id,w.kind,w.title,w.brief,w.due_date,w.status,w.result,w.updated_at,w.draft_product_id,r.title AS request_title,r.description AS request_description,r.status AS request_status FROM specialist_work_items w LEFT JOIN requests r ON w.kind='operations' AND r.id=w.request_id AND NOT EXISTS(SELECT 1 FROM request_withdrawals h WHERE h.request_id=r.id) WHERE w.specialist_id=? AND w.kind=? ORDER BY w.updated_at DESC LIMIT 200`).bind(u.id,kinds[u.role]).all();
 return c.json({items:results||[]});
});
specialistRoutes.patch('/workspace/work/:id',async c=>{
 const u=c.var.member!,b=await body(c),id=c.req.param('id');
 if(!b||!['in_progress','submitted'].includes(String(b.status))||typeof b.result!=='string'||b.result.length>8000||typeof b.version!=='string')return c.json({error:'Datos de tarea inválidos.'},400);
 // Include the live session and role in the actual write to avoid revocation races.
 const result=await c.env.DB.prepare(`UPDATE specialist_work_items SET status=?,result=?,updated_at=? WHERE id=? AND specialist_id=? AND kind=? AND updated_at=? AND status IN ('pending','in_progress')
 AND EXISTS(SELECT 1 FROM specialist_sessions s JOIN specialist_users u ON u.id=s.specialist_id WHERE s.fingerprint=? AND s.expires_at>? AND u.id=? AND u.role=? AND u.is_active=1)`).bind(b.status,b.result.trim(),now(),id,u.id,kinds[u.role],b.version,c.var.staffFingerprint,now(),u.id,u.role).run();
 return result.meta.changes===1?c.json({ok:true}):c.json({error:'Tarea no disponible o modificada. Actualiza la lista.'},409);
});

// Marketing may prepare real, unpublished products. Approval of a task is NOT publication.
specialistRoutes.get('/workspace/catalog/categories',async c=>{
 if(c.var.member!.role!=='marketing')return c.json({error:'Función reservada a marketing.'},403);
 const {results}=await c.env.DB.prepare('SELECT id,name FROM categories WHERE is_active=1 ORDER BY name LIMIT 200').all();
 return c.json({categories:results||[]});
});
specialistRoutes.post('/workspace/catalog/drafts',async c=>{
 const u=c.var.member!;
 if(u.role!=='marketing')return c.json({error:'Función reservada a marketing.'},403);
 if(await rateLimited(c.env,c.req.raw,'specialist_catalog',20,900))return c.json({error:'Demasiadas operaciones. Intenta más tarde.'},429);
 const b=await body(c),name=clean(b?.name,150),category=clean(b?.category_id,128),description=clean(b?.description,4000);
 const price=b?.price===null?null:b?.price;
 if(!name||!category||!description||(price!==null&&(typeof price!=='number'||!Number.isFinite(price)||price<0||price>100000000)))return c.json({error:'Completa nombre, categoría, descripción y precio válido.'},400);
 const id=crypto.randomUUID(),task=crypto.randomUUID(),time=now(),slug='borrador-'+id;
 const [r]=await c.env.DB.batch([
 c.env.DB.prepare(`INSERT INTO products(id,category_id,name,slug,description,price,currency,stock_quantity,stock_status,is_featured,is_active,created_at,updated_at)
 SELECT ?,c.id,?,?,?,?, 'USD',0,'out_of_stock',0,0,?,? FROM categories c
 WHERE c.id=? AND c.is_active=1 AND EXISTS(SELECT 1 FROM specialist_sessions s JOIN specialist_users u ON u.id=s.specialist_id WHERE s.fingerprint=? AND s.expires_at>? AND u.id=? AND u.role='marketing' AND u.is_active=1)`).bind(id,name,slug,description,price,time,time,category,c.var.staffFingerprint,time,u.id),
 c.env.DB.prepare(`INSERT INTO specialist_work_items(id,specialist_id,kind,title,brief,status,result,draft_product_id,created_by,created_at,updated_at)
 SELECT ?,?,'catalog',?,'Borrador de catálogo pendiente de revisión','submitted',description,id,?,?,? FROM products WHERE id=? AND is_active=0`).bind(task,u.id,'Producto: '+name,u.id,time,time,id)]);
 return r.meta.changes===1?c.json({id,task,published:false},201):c.json({error:'Categoría no disponible o sesión modificada.'},409);
});

specialistRoutes.post('/workspace/password',async c=>{
 const u=c.var.member!,b=await body(c),current=b?.current_password,next=b?.new_password;
 if(!pwdValid(current)||!pwdValid(next)||current===next)return c.json({error:'Introduce una nueva contraseña distinta, de 12 a 128 caracteres.'},400);
 if(await rateLimited(c.env,c.req.raw,'specialist_password',6,900))return c.json({error:'Demasiados intentos.'},429);
 const row=await c.env.DB.prepare('SELECT s.password_hash,c.password_hash AS customer_password FROM specialist_users s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.id=? AND s.is_active=1').bind(u.id).first<{password_hash:string;customer_password:string|null}>();
 if(!row||!await comparePassword(current,row.password_hash))return c.json({error:'No se pudo comprobar la contraseña actual.'},400);
 if(row.customer_password&&await comparePassword(next,row.customer_password))return c.json({error:'Usa una contraseña distinta de la de cliente.'},400);
 const time=now(),hash=await hashPassword(next);
 const [r]=await c.env.DB.batch([
 c.env.DB.prepare(`UPDATE specialist_users SET password_hash=?,updated_at=? WHERE id=? AND is_active=1 AND password_hash=?
 AND EXISTS(SELECT 1 FROM specialist_sessions WHERE fingerprint=? AND specialist_id=? AND expires_at>?)`).bind(hash,time,u.id,row.password_hash,c.var.staffFingerprint,u.id,time),
 c.env.DB.prepare('DELETE FROM specialist_sessions WHERE specialist_id=?').bind(u.id)]);
 return r.meta.changes===1?c.json({ok:true}):c.json({error:'La sesión cambió. Vuelve a entrar.'},409);
});
