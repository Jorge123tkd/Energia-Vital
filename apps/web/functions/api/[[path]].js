/**
 * Production same-origin commercial gateway. No public Internet hop to workers.dev.
 * Dedicated /api/admin-session and /api/studio Functions retain their own policies.
 * The downstream Worker remains the source of authentication and authorization.
 */
const origins=new Set(['https://bnergiv.com','https://www.bnergiv.com','https://energia-vital-web.pages.dev']);
const scopes=new Set(['public','private','assistant','auth','admin','admin-customers','specialists','brigades','brigade-work','warehouse','dossiers','quotes','finance','business-finance','technical','chief','calendar','telegram','whatsapp','giveaways','rewards','notifications']);
const methods=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE']);
const authRoutes=new Set(['me','admin/me','password','telegram/link-code','logout','refresh']);
const mediaPath=/^\/api\/public\/(?:products\/image|services\/image|gallery\/(?:image|media)|site\/media)\//;
const noStore={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:noStore});
function failure(status,message){return json({error:message},status);}
async function boundFetch(binding,target,init,limit,consume=x=>x){
 const controller=new AbortController();let timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'));},limit)});
 try{return await Promise.race([binding.fetch(new Request(target,{...init,signal:controller.signal,redirect:'manual'})).then(consume),deadline]);}
 finally{clearTimeout(timer);}
}
export async function connectionProbe(binding,origin){
 if(!binding)return json({pages:true,api:false,code:'binding_missing'},503);
 try{
  const payload=await boundFetch(binding,origin+'/health',{method:'GET',headers:{Accept:'application/json'}},6000,async upstream=>{
   if(!upstream.ok||!upstream.headers.get('Content-Type')?.includes('application/json'))return null;
   return upstream.json();
  });
  if(!payload)return json({pages:true,api:false,code:'api_unavailable'},503);
  // Limit the test to the public service health response (no account or business data).
  if(payload.status!=='ok'||payload.service!=='energia-vital-api')return json({pages:true,api:false,code:'unexpected_response'},503);
  return json({pages:true,api:true,code:'ok'});
 }catch{return json({pages:true,api:false,code:'api_timeout'},503);}
}
export async function onRequest({request,env}){
 const url=new URL(request.url),origin=url.origin,method=request.method;
 if(!origins.has(origin))return failure(403,'Origen no autorizado.');
 if(!methods.has(method))return failure(405,'Método no permitido.');
 // Browser credentials must never be forwarded from a cross-origin caller.
 if(request.headers.has('Origin')&&request.headers.get('Origin')!==origin)return failure(403,'Origen no autorizado.');
 const path=url.pathname;
 if(path==='/api/conexion'&&method==='GET'&&!url.search)return connectionProbe(env?.ADMIN_SESSION_API,origin);
 // Only canonical browser API paths; no internal endpoints, setup, webhook or special bridges.
 let legacyGallery=false;
 if(path.startsWith('/api/public/gallery/image/')){
  try{const key=decodeURIComponent(path.slice('/api/public/gallery/image/'.length));legacyGallery=key.startsWith('gallery/')&&key.length<=1024&&!key.includes('..')&&!/[\\%\x00-\x1f]/.test(key);}catch{}
 }
 if(!path.startsWith('/api/')||/%(?:5c|00|25)/i.test(path)||(!legacyGallery&&/%2f/i.test(path))||path.includes('//')||url.search.length>8192)return failure(400,'Ruta inválida.');
 const parts=path.slice(5).split('/'),scope=parts.shift(),rest=parts.join('/');
 if(!scopes.has(scope))return failure(404,'Ruta no disponible.');
 if(scope==='auth'&&!authRoutes.has(rest))return failure(404,'Usa el acceso de Bonaire.');
 if(scope==='telegram'||scope==='whatsapp'){let normalized;try{normalized=decodeURIComponent(rest).replace(/\/+$/,'');}catch{return failure(400,'Ruta inválida.');}if(normalized==='webhook')return failure(404,'Ruta no disponible.');}
 if(scope==='public'&&!['GET','HEAD'].includes(method))return failure(405,'Método no permitido.');
 if(!['GET','HEAD'].includes(method)&&request.headers.get('Sec-Fetch-Site')==='cross-site')return failure(403,'Origen no autorizado.');
 if(!env?.ADMIN_SESSION_API)return failure(503,'Servicio de Bonaire no configurado.');
 const headers=new Headers();
 for(const name of ['Accept','Authorization','Content-Type','If-None-Match','If-Modified-Since','Range','Origin','CF-Connecting-IP']){
  const value=request.headers.get(name);if(value!==null)headers.set(name,value);
 }
 // Cookie, credentials for setup, forwarded host/URL and arbitrary client headers are not relayed.
 const hasBody=!['GET','HEAD'].includes(method)&&request.body!==null;
 const init={method,headers,...(hasBody?{body:request.body,duplex:'half'}:{})};
 try{
  const upstream=await boundFetch(env.ADMIN_SESSION_API,origin+path+url.search,init,hasBody?90000:30000);
  if(upstream.status>=300&&upstream.status<400&&upstream.status!==304)return failure(502,'Respuesta de servicio inválida.');
  const type=upstream.headers.get('Content-Type')||'';
  if(upstream.status>=400&&!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(type)){
   if(upstream.status===404)return failure(404,'Recurso no disponible.');
   return failure(502,'No se pudo verificar la respuesta del servicio.');
  }
  if(/^text\/html\b/i.test(type))return failure(502,'Respuesta de servicio inválida.');
  const out=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  for(const name of ['Content-Type','Content-Disposition','Content-Length','Content-Range','Accept-Ranges','ETag','Last-Modified','Retry-After']){
   const value=upstream.headers.get(name);if(value!==null)out.set(name,value);
  }
  // Only existing public image endpoints may use upstream public cache policy.
  const publicImage=method==='GET'&&!headers.has('Authorization')&&mediaPath.test(path)&&(/^image\//i.test(type)||upstream.status===304);
  const policy=upstream.headers.get('Cache-Control')||'';
  if(publicImage&&/^public,\s*max-age=\d+/i.test(policy)&&[200,206,304].includes(upstream.status))out.set('Cache-Control',policy);
  return new Response(['HEAD'].includes(method)||[204,205,304].includes(upstream.status)?null:upstream.body,{status:upstream.status,headers:out});
 }catch{return failure(503,'No se pudo conectar con el servicio de Bonaire. Vuelve a intentar.');}
}
