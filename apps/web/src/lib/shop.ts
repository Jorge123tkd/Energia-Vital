import {get,writable} from 'svelte/store';
import {apiRequest} from './api';
import {askEditor} from './proview/dialog.js';
export type CartItem={id:string;qty:number};
export type Product={id:string;name:string;price?:number|null;currency?:string;stock_status?:string;stock_quantity?:number|null;primary_image_url?:string};
export type Order={id:string;method:'transfer'|'bank';amount:number;currency:string;status:'pending'|'review'|'paid'|'cancelled';instructions:string;customer_ref?:string;bank_ref?:string;created_at:string;name?:string;lines:(CartItem&{name:string;unit:number})[]};
export type Settings={simulated?:boolean;version:number;manual:boolean;online:boolean;currency:string;instructions?:string;connected?:boolean};
export const orderState={pending:'Pendiente de pago',review:'En revisión bancaria',paid:'Pago confirmado',cancelled:'Cancelado'};
const key='bonaire-cart-v1';
function read(raw:string|null):CartItem[]{
 try{
  const parsed=JSON.parse(raw||'[]');
  if(!Array.isArray(parsed)||parsed.length>20)return [];
  const seen=new Set<string>(),rows:CartItem[]=[];
  for(const x of parsed)if(typeof x?.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)&&!seen.has(x.id)&&Number.isInteger(x.qty)&&x.qty>=1&&x.qty<=99){
   seen.add(x.id);rows.push({id:x.id,qty:x.qty});
  }
  return rows;
 }catch{return []}
}
export const cart=writable<CartItem[]>([]);
export const ephemeral=writable(false);
if(typeof window!=='undefined'){
 try{cart.set(read(localStorage.getItem(key)))}catch{ephemeral.set(true)}
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)cart.set(read(e.newValue))});
}
function persist(items:CartItem[]){
 cart.set(items);
 try{localStorage.setItem(key,JSON.stringify(items));ephemeral.set(false)}catch{ephemeral.set(true)}
}
export function quantity(id:string,n:number){
 const items=get(cart);
 if(!Number.isInteger(n)||n<0||n>99||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return false;
 const row=items.find(x=>x.id===id);
 if(!row&&items.length>=20)return false;
 persist(n===0?items.filter(x=>x.id!==id):row?items.map(x=>x.id===id?{id,qty:n}:x):[...items,{id,qty:n}]);return true;
}
export function clearMatching(snapshot:string){if(JSON.stringify(get(cart))===snapshot)persist([])}
export function money(n:number,currency:string){return (n/100).toLocaleString('es-CU',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+currency}
export function modal(node:HTMLDialogElement){node.showModal();return {destroy(){node.close()}}}
export const confirmShop=(msg:string,accept:string)=>askEditor(msg,{titleText:'Bonaire · Pedidos',accept});
export function checkout(path:string,body?:unknown,token?:string,method=body?'POST':'GET'){
 return apiRequest('/api/'+path,{method,cache:'no-store',signal:AbortSignal.timeout(25000),
  ...(token?{headers:{Authorization:'Bearer '+token}}:{}),...(body?{body:JSON.stringify(body)}:{})});
}
