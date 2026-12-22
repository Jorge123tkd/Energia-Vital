import type {Context} from 'hono';
import type {Env} from '../types';
import type {JwtPayload} from '../auth';
type C=Context<{Bindings:Env;Variables:{user?:JwtPayload}}>;
const text=(v:unknown,len:number)=>typeof v==='string'?v.trim().slice(0,len):'';
const validInt=(v:unknown,max:number)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
const money=(v:unknown)=>validInt(v,99999999999);
const units=['ud','m','m²','kg','caja','juego','rollo','par'];
const stamp=async (v:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,'0')).join('');
export async function registerProduct(c:C,review:boolean){
 const db=c.env.DB,actor=c.var.user!.user_id;
 const invalid=(error:string)=>c.json({error},400);
 if(!c.req.header('content-type')?.includes('application/json')||Number(c.req.header('content-length'))>40000)return invalid('Formulario de alta inválido.');
 const raw=await c.req.text();
 if(raw.length>40000)return invalid('Reduce el tamaño de los textos.');
 let b;try{b=JSON.parse(raw)}catch{return invalid('Formulario incompleto.')}
 const f=b?.intake;
 if(!f||typeof f.attempt!=='string'||f.attempt!==f.attempt.trim()||!money(f.purchase)||!money(f.extra)||!money(f.purchase+f.extra)||!units.includes(f.unit)||
   !/^[a-z0-9_-]{16,80}$/i.test(text(f.attempt,81))||!validInt(b.stock_quantity,1000000000))return invalid('Completa la ficha de costo en USD, la unidad y las existencias.');
 const sku=text(f.sku,49).toUpperCase(),note=text(f.note,501),warehouse=text(f.warehouse,101);
 if(!/^[A-Z0-9][A-Z0-9._-]{0,47}$/.test(sku)||note.length>500||warehouse.length>100||!warehouse)return invalid('Revisa el código, el almacén y la referencia de compra.');
 if(f.purchase===0&&!note)return invalid('Explica en la referencia por qué el costo de compra es cero.');
 if(review&&(b.is_active||b.is_featured))return c.json({error:'El administrador revisa y publica las altas.'},403);
 const published=!review&&b.is_active===true,featured=!review&&b.is_featured===true;
 const category=text(b.category_id,101),name=text(b.name,121),price=b.price,sale=Math.round(price*100);
 if(!category||category.length>100||!name||name.length>120||!['USD','CUP','MLC'].includes(b.currency)||
    typeof price!=='number'||!money(sale)||Math.abs(price*100-sale)>.00002||price<0||
    b.warranty_months!=null&&!validInt(b.warranty_months,1200))return invalid('Revisa nombre, categoría, precio de venta y garantía.');
 const status=b.stock_quantity>0?'in_stock':b.stock_status==='on_order'?'on_order':'out_of_stock';
 const data=[category,name,text(b.brand,120),text(b.model,120),text(b.description,5000),text(b.short_description,500),sale/100,b.currency,b.stock_quantity,status,text(b.specifications,5000),b.warranty_months??null,text(b.compatibility,3000),+featured,+published];
 const fingerprint=await stamp([data,sku,f.unit,warehouse,f.purchase,f.extra,note]);
 const replay=async()=>{
  const prev=await db.prepare('SELECT product_id,fingerprint FROM studio_product_intake WHERE actor=? AND attempt=?').bind(actor,f.attempt).first<{product_id:string;fingerprint:string}>();
  if(!prev)return null;
  return prev.fingerprint===fingerprint?c.json({id:prev.product_id,replayed:true}):c.json({error:'Esta alta ya se registró con otros datos. Actualiza el catálogo.'},409);
 };
 const previous=await replay();if(previous)return previous;
 if(!await db.prepare('SELECT id FROM categories WHERE id=? AND (?=0 OR is_active=1)').bind(category,+review).first())return invalid('Selecciona una categoría válida.');
 if(featured&&published){
  const row=await db.prepare('SELECT COUNT(*) AS n FROM products WHERE is_active=1 AND is_featured=1').first<{n:number}>();
  if((row?.n??0)>=5)return c.json({error:'Ya tienes cinco destacados publicados.'},409)
 }
 const id=crypto.randomUUID(),now=new Date().toISOString();
 const payload={cost:f.purchase+f.extra,purchase:f.purchase,extra:f.extra,note,name,sale,currency:b.currency,sku,unit:f.unit,warehouse,initialQuantity:b.stock_quantity};
 try{
  await db.batch([
   db.prepare(`INSERT INTO products(id,slug,category_id,name,brand,model,description,short_description,price,currency,stock_quantity,stock_status,specifications,warranty_months,compatibility,is_featured,is_active,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,'equipo-'+id,...data,now,now),
   db.prepare('INSERT INTO studio_product_intake(product_id,sku,unit,warehouse,initial_qty,actor,attempt,fingerprint,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(id,sku,f.unit,warehouse,b.stock_quantity,actor,f.attempt,fingerprint,now),
   db.prepare("INSERT INTO studio_economic_revisions(kind,period,entity,revision,payload,actor,recorded_at) VALUES('product','all',?,1,?,?,?)")
    .bind(id,JSON.stringify(payload),actor,now)
  ]);
 }catch(e){
  const prior=await replay();if(prior)return prior;
  if(String(e).includes('studio_product_intake.sku'))return c.json({error:'El código ya está registrado. Para reponer existencias, usa la ficha existente.'},409);
  if(String(e).includes('intake_denied'))return c.json({error:'Revisa tu acceso y la categoría.'},403);
  return c.json({error:'No se confirmó el alta. Reintenta con el mismo formulario.'},503);
 }
 return c.json({id,review},201)
}
