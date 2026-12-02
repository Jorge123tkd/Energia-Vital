// Deliberately isolated from the production Pages service bindings.
const fail=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
const production=new Set(['https://bnergiv.com','https://www.bnergiv.com','https://energia-vital-web.pages.dev']);
export async function v3QaRequest(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
 if(env?.STUDIO_V3_QA_ENABLED!=='true'||production.has(url.origin)||env.STUDIO_V3_QA_ORIGIN!==url.origin||url.protocol!=='https:')return fail(403,'Canal QA no autorizado');
 if((origin&&origin!==url.origin)||(site&&site!=='same-origin'&&site!=='none'))return fail(403,'Origen no autorizado');
 const path=url.pathname.slice('/api/studio'.length);
 const patch=request.method==='PATCH'&&(/^\/v1\/engineering\/v3\/projects\/[A-Za-z0-9_-]{1,100}$/.test(path)||(env.STUDIO_V3_QA_LIFECYCLE_ENABLED==='true'&&/^\/v1\/engineering\/v3\/companies\/[A-Za-z0-9_-]{1,100}$/.test(path)));
 const create=request.method==='POST'&&env.STUDIO_V3_QA_CREATE_ENABLED==='true'&&/^\/v1\/engineering\/v3\/(?:companies|projects)$/.test(path);
 const upload=request.method==='PUT'&&env.STUDIO_V3_QA_ASSETS_ENABLED==='true'&&/^\/v1\/engineering\/v3\/projects\/[A-Za-z0-9_-]{1,100}\/assets\/[a-f0-9]{64}$/.test(path);
 const writing=patch||create;
 if(request.method!=='GET'&&((!writing&&!upload)||env.STUDIO_V3_QA_WRITE_ENABLED!=='true'||url.search))return fail(405,'Operación no habilitada');
 if(upload&&(!request.body||request.headers.get('Content-Type')!=='text/plain;charset=UTF-8'||Number(request.headers.get('Content-Length')||0)>21*1024*1024||!/^g-[a-f0-9]{64}$/.test(request.headers.get('X-Studio-Generation')||'')||!/^[A-Za-z0-9_:.-]{1,160}$/.test(request.headers.get('X-Studio-Revision')||'')))return fail(400,'Subida QA inválida');
 let payload;
 if(writing){try{if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))throw Error();const reader=request.body?.getReader();if(!reader)throw Error();let size=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>16384){await reader.cancel();throw Error()}raw+=decoder.decode(part.value,{stream:true})}payload=JSON.parse(raw+decoder.decode());if(!payload||Array.isArray(payload)||typeof payload!=='object')throw Error()}catch{return fail(400,'Solicitud QA inválida')}}
 if(writing&&payload?.changes?.asset!==undefined&&env.STUDIO_V3_QA_ASSETS_ENABLED!=='true')return fail(405,'Archivos QA no habilitados');
 if(writing&&payload?.changes?.lifecycle!==undefined&&env.STUDIO_V3_QA_LIFECYCLE_ENABLED!=='true')return fail(405,'Archivado QA no habilitado');
 if(path!=='/v1/engineering/v3/me'&&!/^\/v1\/engineering\/v3\/(?:companies|projects)(?:\/[A-Za-z0-9_-]{1,100}(?:\/assets\/[a-f0-9]{64})?)?$/.test(path)||url.search.length>2048)return fail(404,'Ruta no disponible');
 const auth=request.headers.get('Authorization')||'';
 if(auth.length>4103||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return fail(401,'Debes iniciar sesión');
 const central=env.STUDIO_V3_QA_AUTH,studio=env.STUDIO_V3_QA_API;
 if(!central||!studio||central===env.ADMIN_SESSION_API||studio===env.STUDIO_API)return fail(503,'Servicios QA aislados no configurados');
 try{
  const identity=await central.fetch(new Request('https://bonaire.internal/api/auth/admin/me',{headers:{Authorization:auth},redirect:'manual'}));
  if(!identity.ok)return fail([401,403].includes(identity.status)?identity.status:503,'Sesión QA no confirmada');
  const staff=(await identity.json()).user;
  if(staff?.role!=='admin'||typeof staff.id!=='string')return fail(403,'Solo administrador');
  if(path==='/v1/engineering/v3/me'){
   if(url.search)return fail(400,'Consulta inválida');
   const me=await studio.fetch(new Request('https://studio.internal/v1/me',{headers:{Authorization:auth,Accept:'application/json'},redirect:'manual'}));
   if(!me.ok)return fail(me.status===403?403:503,'Cuenta Studio QA no confirmada');
   const member=(await me.json()).user;
   if(member?.id!==staff.id||member.role!=='admin'||typeof member.email!=='string')return fail(403,'Identidad Studio QA inválida');
   return Response.json({user:{id:member.id,email:member.email,role:member.role}},{headers:{'Cache-Control':'private, no-store'}});
  }
  const result=await studio.fetch(new Request('https://studio.internal'+path+url.search,{method:request.method,headers:{Authorization:auth,Accept:'application/json',...(writing?{'Content-Type':'application/json'}:{}),...(upload?{'Content-Type':'text/plain;charset=UTF-8','X-Studio-Generation':request.headers.get('X-Studio-Generation'),'X-Studio-Revision':request.headers.get('X-Studio-Revision')}:{})},...(writing?{body:JSON.stringify(payload)}:{}),...(upload?{body:request.body,duplex:'half'}:{}),redirect:'manual'}));
  if(result.status>=300&&result.status<400||!result.headers.get('content-type')?.includes('application/json'))return fail(502,'Respuesta QA inválida');
  return new Response(result.body,{status:result.status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return fail(503,'Servicio QA no disponible')}
}
