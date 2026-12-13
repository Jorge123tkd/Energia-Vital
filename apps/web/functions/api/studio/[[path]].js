import {pdfEnabled,renderStudioPdf} from '../../../lib/studio-private-pdf.js';
// Read-only initial bridge. Production binding is never available to preview environments.
// Authentication is rechecked using the existing staff session; Studio independently checks membership.
const allowedHosts = new Set(['https://bnergiv.com','https://www.bnergiv.com','https://energia-vital-web.pages.dev']);
const safeId='[A-Za-z0-9_-]{1,100}';
const permitted = new RegExp('^/v1/(?:me|catalog(?:/'+safeId+')?|projects(?:/'+safeId+'/sections(?:/'+safeId+')?)?)$');
const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const fail=(status,error)=>new Response(JSON.stringify({error}),{status,headers});
// Native pilot: no browser cookies, no new accounts, no public writes to projects.
const nativeRead = new RegExp('^/v1/(?:me|devices/'+safeId+'/projects(?:/'+safeId+'/changes)?)$');
const nativeOperation = new RegExp('^/v1/devices/'+safeId+'/operations$');
const adminRead = new RegExp('^/v1/(?:admin/(?:members|conflicts|projects/'+safeId+'/backups/'+safeId+'/preview)|projects/'+safeId+'/assignments)$');
const projectCreate = '/v1/projects';
const publicationList = '/v1/publication-proposals';
const initialAdmin = '/v1/bootstrap/initial-admin';
const adminPut = new RegExp('^/v1/(?:admin/members/'+safeId+'|projects/'+safeId+'/assignments/'+safeId+')$');
const adminDelete = new RegExp('^/v1/projects/'+safeId+'/assignments/'+safeId+'$');
const typedRowPut = new RegExp('^/v1/projects/'+safeId+'/sections/(?:task-[A-Za-z0-9_-]{1,80}|material-[A-Za-z0-9_-]{1,75})$');
const adminPost = new RegExp('^/v1/admin/(?:conflicts/[1-9][0-9]{0,15}/resolve|projects/'+safeId+'/backups/'+safeId+'|publication-proposals/'+safeId+'/decision)$');
const nativeWrite = new Set(['/v1/devices','/v1/activation/challenge','/v1/activation/complete']);
const bearer = token=>typeof token==='string'&&token.length<=4103&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
async function smallJson(request){
  if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))throw Error('invalid');
  const reader=request.body?.getReader();if(!reader)throw Error('invalid');
  let total=0,raw='';const decoder=new TextDecoder();
  while(true){const chunk=await reader.read();if(chunk.done)break;total+=chunk.value.byteLength;if(total>8192){await reader.cancel();throw Error('too large')}raw+=decoder.decode(chunk.value,{stream:true})}
  const value=JSON.parse(raw+decoder.decode());
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid');
  return value;
}
// V2 metadata is explicitly GET-only; the Worker independently validates membership, generation and cursor.
const engineeringV2Read=(path,method)=>method==='GET'&&(/^\/v2\/engineering\/dossiers(?:\/[A-Za-z0-9_-]{1,100}\/(?:projects|history))?$/.test(path)||path==='/v2/engineering/retired');
const engineeringV2Globals=(path,method)=>['GET','PUT'].includes(method)&&/^\/v2\/engineering\/globals\/(catalog|preferences)$/.test(path);
const engineeringV2Dossier=(path,method)=>['GET','PUT'].includes(method)&&/^\/v2\/engineering\/dossiers\/[A-Za-z0-9_-]{1,100}(?:\/projects\/[A-Za-z0-9_-]{1,100})?$/.test(path);
const engineeringV2Mutation=(path,method)=>method==='POST'&&/^\/v2\/engineering\/dossiers\/[A-Za-z0-9_-]{1,100}\/mutations$/.test(path);
function engineeringRoute(path,method){
  if(path==='/v1/engineering/assets/check')return method==='POST';
  return (path==='/v1/engineering/workspace'||path==='/v1/engineering/manifest'||/^\/v1\/engineering\/assets\/[a-f0-9]{64}$/.test(path))&&['GET','PUT'].includes(method);
}
function engineeringLimit(path){return path==='/v1/engineering/assets/check'?8192:path.startsWith('/v1/engineering/assets/')?21*1024*1024+1024:8*1024*1024;}
// V2 writes must be fully bounded before forwarding, even for chunked bodies
// without Content-Length. Keep the exact bytes for operation-id retries.
async function boundedV2Body(request,limit){
 const reader=request.body?.getReader();if(!reader)return {error:400};
 const chunks=[];let total=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;if(total>limit){try{await reader.cancel()}catch{}return {error:413}}
   chunks.push(value);
  }
 }catch{return {error:400}}finally{reader.releaseLock()}
 if(!total)return {error:400};
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 return {bytes};
}
async function nativeRequest(request,env,url,path){
  // Browser pages must use their existing browser session. This check is not
  // authentication of a native binary; central Bearer validation is mandatory.
  if(url.origin!=='https://bnergiv.com'||request.headers.has('Origin')||request.headers.has('Sec-Fetch-Site')||request.headers.has('Cookie'))return fail(403,'Canal no autorizado');
  const method=request.method,auth=request.headers.get('Authorization')||'';
  const engineering=(!url.search&&engineeringRoute(path,method))||engineeringV2Read(path,method)||engineeringV2Dossier(path,method)||engineeringV2Mutation(path,method)||engineeringV2Globals(path,method);
  const login=path==='/login',logout=path==='/logout';
  if(login||logout){if(method!=='POST'||url.search)return fail(405,'Método no habilitado')}
  else if(!engineering&&!(method==='GET'&&nativeRead.test(path))&&!(method==='POST'&&(nativeWrite.has(path)||nativeOperation.test(path))&&!url.search))return fail(404,'Ruta no disponible');
  if(url.search.length>1024)return fail(400,'Consulta inválida');
  if(!login&&!bearer(auth))return fail(401,'Debes iniciar sesión');
  if(!env?.STUDIO_API||!env?.ADMIN_SESSION_API)return fail(503,'Servicio Studio no configurado');
  const central=async(route,authorization,body)=>{
    const h=new Headers({'Accept':'application/json','Content-Type':'application/json'});
    if(authorization)h.set('Authorization',authorization);
    const ip=request.headers.get('CF-Connecting-IP');if(ip)h.set('CF-Connecting-IP',ip);
    return env.ADMIN_SESSION_API.fetch(new Request('https://bonaire.internal/api/auth/'+route,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'}));
  };
  const studio=(route,authorization,body)=>env.STUDIO_API.fetch(new Request('https://studio.internal'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:authorization,Accept:'application/json','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'}));
  const relay=async response=>{
    if(response.status>=300&&response.status<400||!response.headers.get('content-type')?.includes('application/json'))return fail(502,'Respuesta de Studio inválida');
    return new Response(response.body,{status:response.status,headers});
  };
  let issued=null;
  try{
    if(login){
      // Disabled deployments must not mint sessions. /v1/me denies anonymous
      // callers with 403 when enabled and 503 while the global gate is closed.
      const probe=await studio('/v1/me','');
      if(probe.status!==403)return fail(503,'Activación aún no habilitada');
      let b;try{b=await smallJson(request)}catch{return fail(400,'Solicitud inválida')}
      if(Object.keys(b).sort().join(',')!=='email,password'||typeof b.email!=='string'||b.email.length>254||typeof b.password!=='string'||!b.password||b.password.length>128)return fail(400,'Credenciales inválidas');
      const result=await central('login',null,{email:b.email,password:b.password});
      if(!result.ok)return fail([401,403,429].includes(result.status)?result.status:503,'No se pudo iniciar sesión');
      const data=await result.json();
      if(!bearer('Bearer '+data.access_token))return fail(502,'Respuesta de sesión inválida');
      issued='Bearer '+data.access_token;
      if(!data.user||!['admin','operator'].includes(data.user.role))return fail(403,'Acceso de personal no autorizado');
      const me=await studio('/v1/me',issued);
      if(!me.ok)return fail([401,403].includes(me.status)?403:503,'Cuenta no autorizada o Studio no disponible');
      const member=(await me.json()).user;
      if(member?.id!==data.user.id||!['admin','worker'].includes(member.role)||typeof member.email!=='string')return fail(403,'Identidad de Studio inválida');
      const response=new Response(JSON.stringify({access_token:data.access_token,user:{id:member.id,email:member.email,role:member.role}}),{status:200,headers});
      issued=null;return response;
    }
    if(logout){const r=await central('logout',auth,{});return r.ok?new Response('{"ok":true}',{headers}):fail(r.status===401?401:503,'No se confirmó el cierre de sesión')}
    const staff=await central('admin/me',auth);
    if(staff.status===401||staff.status===403)return fail(staff.status,'Acceso de personal no autorizado');
    if(!staff.ok)return fail(503,'No se pudo verificar la sesión');
    const staffRole=(await staff.json()).user?.role;
    if(!['admin','operator'].includes(staffRole))return fail(403,'Acceso de personal no autorizado');
    if(engineering){
      if(staffRole!=='admin')return fail(403,'Solo administrador');
      if(method!=='GET'&&!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return fail(400,'Formato inválido');
      if(Number(request.headers.get('Content-Length')||0)>engineeringLimit(path))return fail(413,'Espacio demasiado grande');
      let body=request.method==='GET'?undefined:request.body;
      if(request.method!=='GET'&&path.startsWith('/v2/engineering/')){
        const bounded=await boundedV2Body(request,engineeringLimit(path));
        if(bounded.error)return fail(bounded.error,bounded.error===413?'Espacio demasiado grande':'Solicitud inválida');
        body=bounded.bytes;
      }
      return relay(await env.STUDIO_API.fetch(new Request('https://studio.internal'+path+url.search,{method,
       headers:{Authorization:auth,Accept:'application/json','Content-Type':'application/json'},
       body,duplex:'half',redirect:'manual'})));
    }
    let b;if(method==='POST'){try{b=await smallJson(request)}catch{return fail(400,'Solicitud inválida')}}
    return relay(await studio(path+url.search,auth,b));
  }catch{return fail(503,'Servicio Studio temporalmente no disponible')}
  finally{if(issued){try{await central('logout',issued,{})}catch{}}}
}

export async function onRequest({request,env}){
  const url=new URL(request.url);
  if(!allowedHosts.has(url.origin))return fail(403,'Origen no autorizado');
  if(url.pathname.startsWith('/api/studio/native/'))return nativeRequest(request,env,url,url.pathname.slice('/api/studio/native'.length));
  const site=request.headers.get('Sec-Fetch-Site');
  if(site&&site!=='same-origin'&&site!=='none')return fail(403,'Origen no autorizado');
  const origin=request.headers.get('Origin');
  if(origin&&origin!==url.origin)return fail(403,'Origen no autorizado');
  const path=url.pathname.slice('/api/studio'.length);
  const engineeringWorkspace=(!url.search&&engineeringRoute(path,request.method))||engineeringV2Read(path,request.method)||engineeringV2Dossier(path,request.method)||engineeringV2Mutation(path,request.method)||engineeringV2Globals(path,request.method);
  const adminMutation=!url.search&&(request.method==='POST'&&(adminPost.test(path)||path===projectCreate||path===publicationList||path===initialAdmin)||request.method==='PUT'&&adminPut.test(path)||request.method==='DELETE'&&adminDelete.test(path));
  const staffRowMutation=!url.search&&request.method==='PUT'&&typedRowPut.test(path);
  const pdfRoute=!url.search&&path==='/v1/engineering/pdf'&&['GET','POST'].includes(request.method);
  const adminOnly=pdfRoute||engineeringWorkspace||adminRead.test(path)||(adminMutation&&path!==publicationList);
  if(request.method!=='GET'&&!adminMutation&&!staffRowMutation&&!engineeringWorkspace&&!pdfRoute)return fail(405,'Método no habilitado');
  if(!url.pathname.startsWith('/api/studio/')||!(request.method==='GET'&&(permitted.test(path)||adminRead.test(path)||path===publicationList)||adminMutation||staffRowMutation||engineeringWorkspace||pdfRoute)||url.search.length>1024)return fail(404,'Ruta no disponible');
  const authorization=request.headers.get('Authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)||authorization.length>4103)return fail(401,'Debes iniciar sesión');
  if(!env?.STUDIO_API||!env?.ADMIN_SESSION_API)return fail(503,'Servicio Studio no configurado');
  try{
    const auth=await env.ADMIN_SESSION_API.fetch(new Request('https://bonaire.internal/api/auth/admin/me',{headers:{Authorization:authorization},redirect:'manual'}));
    if(auth.status===401||auth.status===403)return fail(auth.status,'Acceso de personal no autorizado');
    if(!auth.ok)return fail(503,'No se pudo verificar la sesión');
    const staff=(await auth.json()).user;
    if(!staff||!['admin','operator'].includes(staff.role))return fail(403,'Acceso de personal no autorizado');
    if(adminOnly&&staff.role!=='admin')return fail(403,'Solo administrador');
    if(pdfRoute){
      const membership=await env.STUDIO_API.fetch(new Request('https://studio.internal/v1/me',{headers:{Authorization:authorization},redirect:'manual'}));
      if(!membership.ok)return fail([401,403].includes(membership.status)?403:503,'Studio no autorizado');
      const member=(await membership.json()).user;
      if(!member||member.id!==staff.id||member.role!=='admin')return fail(403,'Solo administrador Studio');
      if(request.method==='GET')return new Response(JSON.stringify({available:pdfEnabled(env)}),{headers});
      return renderStudioPdf(request,env);
    }
    if(engineeringWorkspace){
      // The Worker independently checks membership, account scope and revisions.
      if(request.method!=='GET'&&!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return fail(400,'Formato inválido');
      if(Number(request.headers.get('Content-Length')||0)>engineeringLimit(path))return fail(413,'Espacio demasiado grande');
      let body=request.method==='GET'?undefined:request.body;
      if(request.method!=='GET'&&path.startsWith('/v2/engineering/')){
        const bounded=await boundedV2Body(request,engineeringLimit(path));
        if(bounded.error)return fail(bounded.error,bounded.error===413?'Espacio demasiado grande':'Solicitud inválida');
        body=bounded.bytes;
      }
      const upstream=await env.STUDIO_API.fetch(new Request('https://studio.internal'+path+url.search,{
        method:request.method,headers:{Authorization:authorization,Accept:'application/json','Content-Type':'application/json'},
        body,duplex:'half',redirect:'manual'}));
      if(upstream.status>=300&&upstream.status<400||!upstream.headers.get('content-type')?.includes('application/json'))return fail(502,'Respuesta de Studio inválida');
      return new Response(upstream.body,{status:upstream.status,headers});
    }
    let payload;
    if(['POST','PUT'].includes(request.method)){try{payload=await smallJson(request)}catch{return fail(400,'Solicitud inválida')}}
    const upstream=await env.STUDIO_API.fetch(new Request('https://studio.internal'+path+url.search,{method:request.method,headers:{Authorization:authorization,Accept:'application/json','Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload),redirect:'manual'}));
    if(upstream.status>=300&&upstream.status<400)return fail(502,'Respuesta de Studio inválida');
    if(!upstream.headers.get('content-type')?.includes('application/json'))return fail(502,'Respuesta de Studio inválida');
    // Do not propagate upstream cookies, redirects, CORS or cache rules.
    return new Response(upstream.body,{status:upstream.status,headers});
  }catch{return fail(503,'Servicio Studio temporalmente no disponible')}
}
