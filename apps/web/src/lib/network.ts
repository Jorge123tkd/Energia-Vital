/** A stalled server is not an expired session. Preserve credentials on transport failure. */
export const PRODUCTION_ORIGINS = ['https://bnergiv.com','https://www.bnergiv.com','https://energia-vital-web.pages.dev'] as const;
const WORKER_ORIGIN = 'https://energia-vital-api.astrustrus.workers.dev';
export const SESSION_TIMEOUT_MS = 18000;
export function isProductionOrigin(origin:string){return (PRODUCTION_ORIGINS as readonly string[]).includes(origin);}
export function browserApiBase(configured:string,origin:string,qa:boolean){
 return !qa&&isProductionOrigin(origin)?'':configured.replace(/\/$/,'');
}
export function connectionError(message='No se pudo conectar con Bonaire. Comprueba tu conexión y vuelve a intentar.',code='NETWORK_UNAVAILABLE',status=503){
 return Object.assign(new Error(message),{status,code});
}
export async function fetchRead<T>(target:string,options:RequestInit,consume:(response:Response)=>Promise<T>,timeoutMs:number):Promise<T>{
 const controller=new AbortController(),external=options.signal;
 let timer:ReturnType<typeof setTimeout>|undefined;
 let rejectDeadline:(reason:unknown)=>void=()=>{};
 const deadline=new Promise<never>((_,reject)=>{rejectDeadline=reject;});
 const abort=()=>{rejectDeadline(connectionError('Solicitud cancelada.','NETWORK_CANCELLED'));controller.abort();};
 if(external?.aborted){abort();}
 else external?.addEventListener('abort',abort,{once:true});
 timer=setTimeout(()=>{rejectDeadline(connectionError('La conexión con Bonaire tardó demasiado. Comprueba tu red y vuelve a intentar.','NETWORK_TIMEOUT'));controller.abort();},timeoutMs);
 try{
  return await Promise.race([deadline,
   Promise.resolve().then(()=>{if(controller.signal.aborted)throw connectionError('Solicitud cancelada.','NETWORK_CANCELLED');return fetch(target,{...options,signal:controller.signal,redirect:'error'});}).then(consume)]);
 }catch(e){
  if(e instanceof TypeError)throw connectionError();
  throw e;
 }finally{clearTimeout(timer);external?.removeEventListener('abort',abort);}
}
export async function fetchJson(target:string,options:RequestInit,timeoutMs:number){
 return fetchRead(target,options,async response=>{
  if(response.status===204||response.status===205)return {response,data:{}};
  const type=response.headers.get('Content-Type')||'';
  if(!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(type))throw connectionError('El servicio devolvió una respuesta no válida. Intenta de nuevo.','NETWORK_INVALID_RESPONSE',502);
  let data:any;try{data=await response.json();}catch{throw connectionError('La respuesta de Bonaire llegó incompleta.','NETWORK_INVALID_RESPONSE',502);}
  if(data===null||typeof data!=='object')throw connectionError('Respuesta de Bonaire no válida.','NETWORK_INVALID_RESPONSE',502);
  return {response,data};
 },timeoutMs);
}
const mediaPath=/^\/api\/public\/(?:products\/image|services\/image|gallery\/(?:image|media)|site\/media)\//;
/** Historical asset links from our own Worker are resolved through the Pages origin.
 * Never redirect an external image/link, private asset or any user-supplied URL to our API.
 */
export function sameOriginPublicMedia(value:string,origin:string):string{
 if(!isProductionOrigin(origin))return value;
 try{
  const u=new URL(value);
  if(u.origin===WORKER_ORIGIN&&!u.username&&!u.password&&mediaPath.test(u.pathname))return origin+u.pathname+u.search;
 }catch{}
 return value;
}
export function mapPublicMedia<T>(value:T,origin:string):T{
 if(!isProductionOrigin(origin))return value;
 if(typeof value==='string')return sameOriginPublicMedia(value,origin) as T;
 if(Array.isArray(value))return value.map(v=>mapPublicMedia(v,origin)) as T;
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,mapPublicMedia(v,origin)])) as T;
 return value;
}
