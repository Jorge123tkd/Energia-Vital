import type {Env} from './types';
import {ShopError} from './shop';
const providers=['bank','paypal','stripe','applepay'] as const;
type Provider=typeof providers[number];
type Entry={provider:Provider;revision:number;encrypted:string|null;nonce:string|null;changed_at:string};
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const encode=(b:Uint8Array)=>btoa(String.fromCharCode(...b));
const text=new TextEncoder();
const binding=(env:Env,p:Provider)=>p==='bank'?env.BONAIRE_BANK:p==='paypal'?env.BONAIRE_PAYPAL:p==='applepay'?env.BONAIRE_APPLEPAY:env.BONAIRE_STRIPE;
const enabled=(env:Env)=>{
 try{return !!env.BONAIRE_PAYMENT_MASTER&&bytes(env.BONAIRE_PAYMENT_MASTER).length===32}catch{return false}
};
function key(env:Env){
 if(!enabled(env))throw new ShopError('El almacén de credenciales está desactivado.',503);
 return crypto.subtle.importKey('raw',bytes(env.BONAIRE_PAYMENT_MASTER!),'AES-GCM',false,['encrypt','decrypt']);
}
const context=(provider:Provider,revision:number)=>text.encode('bonaire/shop/'+provider+'/'+revision);
export async function connectionStatus(env:Env){
 const rows=await env.DB.prepare('SELECT provider,revision,encrypted IS NOT NULL as configured,changed_at FROM shop_connections').all<{provider:string;configured:number;revision:number;changed_at:string}>();
 return {enabled:enabled(env),providers:providers.map(provider=>{
  const current=rows.results.find(r=>r.provider===provider);
  return {provider,connected:!!binding(env,provider),configured:!!current?.configured,revision:current?.revision||0,changed:current?.changed_at||''};
 })};
}
export async function saveConnection(env:Env,actor:string,b:Record<string,unknown>){
 const p=b.provider as Provider;
 if(!providers.includes(p)||!Number.isSafeInteger(b.revision)||Number(b.revision)<0||!['replace','remove'].includes(String(b.action))||
  Object.keys(b).some(k=>!['provider','revision','action','identifier','secret'].includes(k)))throw new ShopError('Revisa el proveedor y la revisión.');
 const revision=Number(b.revision)+1;
 let encrypted:string|null=null,nonce:string|null=null;
 if(b.action==='replace'){
  const connector=binding(env,p);
  if(!connector)throw new ShopError('Este proveedor requiere un conector de comercio habilitado.',409);
  if(typeof b.identifier!=='string'||typeof b.secret!=='string'||!/^\S{2,256}$/.test(b.identifier)||!/^\S{8,2048}$/.test(b.secret))throw new ShopError('Revisa el identificador y la clave de la API.');
  const master=await key(env);
  const credentials=JSON.stringify({identifier:b.identifier,secret:b.secret});
  // Only explicitly bound, private connectors. Do not accept an endpoint URL from the browser.
  const result=await connector.fetch('https://'+p+'.internal/credentials/check',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:credentials,signal:AbortSignal.timeout(8000)});
  const check=result.ok?await result.json<{valid?:boolean;provider?:string}>():null;
  if(check?.valid!==true||check.provider!==p)throw new ShopError('El conector no validó las credenciales.',409);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  nonce=encode(iv);
  encrypted=encode(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(p,revision)},master,text.encode(credentials))));
 }else if(b.action!=='remove'||revision===1||b.secret!==undefined||b.identifier!==undefined)throw new ShopError('Revisa la desconexión.');
 const changed=await env.DB.prepare(`INSERT INTO shop_connections(provider,revision,encrypted,nonce,changed_by,changed_at)
  SELECT ?,?,?,?,?,? WHERE COALESCE((SELECT revision FROM shop_connections WHERE provider=?),0)=?
  AND (?!='bank' OR (NOT EXISTS (SELECT 1 FROM shop_settings WHERE online=1) AND NOT EXISTS (SELECT 1 FROM shop_orders WHERE method='bank' AND status='pending')))
  ON CONFLICT(provider) DO UPDATE SET revision=excluded.revision,encrypted=excluded.encrypted,nonce=excluded.nonce,changed_by=excluded.changed_by,changed_at=excluded.changed_at`)
  .bind(p,revision,encrypted,nonce,actor,new Date().toISOString(),p,b.revision,p).run();
 if(changed.meta.changes!==1)throw new ShopError('Actualiza la configuración. Para cambiar el banco, desactiva el cobro en línea y concilia los pedidos bancarios pendientes.',409);
 return connectionStatus(env);
}
export async function bankCredentials(env:Env){
 const row=await env.DB.prepare("SELECT * FROM shop_connections WHERE provider='bank'").first<Entry>();
 if(!row)return undefined; // Existing integrated bank using its own credentials.
 if(!row.encrypted||!row.nonce)throw new ShopError('Vuelve a conectar la API del banco.',409);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(row.nonce),additionalData:context('bank',row.revision)},await key(env),bytes(row.encrypted));
 return JSON.parse(new TextDecoder().decode(plain)) as {identifier:string;secret:string};
}
