// Amounts are integer hundredths in one currency. No client may attest payment.
export type Method='transfer'|'bank';
export type Item={id:string;qty:number;unit:number};
export type Product={id:string;name:string;price:number|null;currency:string;stock_status:string;stock_quantity:number|null;is_active:number};
export type Order={id:string;customer_id:string;method:Method;currency:string;amount:number;lines:string;instructions:string;status:string;customer_ref:string|null;created_at:string};
export type Config={version:number;manual:number;online:number;currency:string;instructions:string};
export class ShopError extends Error { status:400|404|409|503; constructor(message:string,status:400|404|409|503=400){super(message);this.status=status} }
const validId=(s:unknown)=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
export function readCart(b:any):{attempt:string;method:Method;currency:string;items:Item[];version:number}{
 if(!b||!['bank','transfer'].includes(b.method)||!['CUP','USD','MLC'].includes(b.currency)||
  typeof b.attempt!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(b.attempt)||
  !Number.isSafeInteger(b.version)||!Array.isArray(b.items)||b.items.length<1||b.items.length>20)
  throw new ShopError('Revisa la forma de pago y el carrito.');
 const ids=new Set<string>();
 const items=b.items.map((r:any)=>{
  if(!r||!validId(r.id)||ids.has(r.id)||!Number.isInteger(r.qty)||r.qty<1||r.qty>99||!Number.isSafeInteger(r.unit)||r.unit<=0)
   throw new ShopError('Revisa los productos y sus cantidades.');
  ids.add(r.id);return {id:r.id,qty:r.qty,unit:r.unit};
 });
 return {attempt:b.attempt,method:b.method,currency:b.currency,items,version:b.version};
}
export function quote(cart:ReturnType<typeof readCart>,products:Product[]){
 const rows=new Map(products.map(p=>[p.id,p]));
 let amount=0;
 const lines=cart.items.map(({id,qty,unit})=>{
  const p=rows.get(id);
  if(!p||p.is_active!==1||p.stock_status!=='in_stock'||p.currency!==cart.currency||p.price==null||
    p.stock_quantity!==null&&p.stock_quantity<qty||Math.abs(p.price*100-unit)>0.000001||Math.round(p.price*100)!==unit)
    throw new ShopError('Cambió el precio o la disponibilidad. Actualiza el carrito.',409);
  amount+=unit*qty;
  if(!Number.isSafeInteger(amount)||amount>999999999999)throw new ShopError('Importe fuera del límite.');
  return {id,qty,unit,name:p.name};
 });
 return {lines:JSON.stringify(lines),amount};
}
export function replay(o:Order,cart:ReturnType<typeof readCart>){
 const lines=JSON.parse(o.lines).map(({id,qty,unit}:Item)=>({id,qty,unit}));
 if(o.method!==cart.method||o.currency!==cart.currency||JSON.stringify(lines)!==JSON.stringify(cart.items))
  throw new ShopError('La referencia ya corresponde a otro pedido.',409);
 return o;
}
export function reference(v:unknown){
 if(typeof v!=='string'||!/^[a-zA-Z0-9_-]{5,48}$/.test(v.trim())||/^\d{13,19}$/.test(v.trim()))throw new ShopError('Indica el identificador de la operación. Nunca escribas el número de tarjeta.');
 return v.trim().toUpperCase();
}
export function bankOrigin(origin?:string){
 try{const url=new URL(origin||'');return url.protocol==='https:'&&url.origin===origin?url.origin:''}catch{return ''}
}
export function bankResult(o:Order,res:any,origin:string){
 if(!res||o.method!=='bank'||res.order!==o.id||res.currency!==o.currency||res.amount!==o.amount||
   !['pending','paid','cancelled'].includes(res.status))throw new ShopError('El banco no confirmó los datos del pedido.',503);
 let payUrl='';
 if(res.status==='pending'&&res.url){
  try{const u=new URL(res.url);if(!bankOrigin(origin)||u.origin!==origin||u.username||u.password||u.hash||u.href.length>2000)throw Error();payUrl=u.href}
  catch{throw new ShopError('El banco no devolvió un enlace válido.',503)}
 }
 return {status:res.status,ref:res.status==='paid'?reference(res.transaction):null,payUrl};
}
