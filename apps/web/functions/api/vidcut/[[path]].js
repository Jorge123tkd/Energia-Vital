// The namespace comes exclusively from Bonaire's authenticated staff identity.
// Ten independent slots avoid a shared catalog lock. The manifest is published
// atomically only after all immutable media chunks have been verified.
const MB=1024*1024,partSize=8*MB,slots=10,limit=1024*MB;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/,digest=/^[a-f0-9]{64}$/;
const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const reply=(data,status=200)=>Response.json(data,{status,headers:privateHeaders});
const fail=(status,error)=>{throw reply({error},status)};
const conflict=()=>fail(409,'La versión en Bonaire cambió. Conserva tu copia local o guárdala como otro proyecto.');
const guard=(ok)=>{if(!ok)fail(400,'Los datos del proyecto no son válidos.')};
const summary=p=>({id:p.id,version:p.version,name:Array.from(p.name).slice(0,50).join(''),updated:p.updated,removing:!!p.removing,bytes:Object.values(p.parts).reduce((a,b)=>a+b,0)});
async function readJson(req){
 guard(req.headers.get('Content-Type')?.split(';')[0]==='application/json'&&req.body);
 const reader=req.body.getReader(),decoder=new TextDecoder();
 let size=0,text='';
 for(;;){
  const {value,done}=await reader.read();if(done)break;
  if((size+=value.byteLength)>MB){await reader.cancel();fail(413,'La edición supera 1 MiB de instrucciones. Los medios se cuentan aparte.')}
  text+=decoder.decode(value,{stream:true})
 }
 try{return JSON.parse(text+decoder.decode())}catch{fail(400,'Documento no válido.')}
}
async function list(bucket,prefix,include=[]){
 let cursor,rows=[];
 do{
  const page=await bucket.list({prefix,include,cursor});
  rows.push(...page.objects);cursor=page.truncated?page.cursor:undefined
 }while(cursor);
 return rows
}
async function handle(request,env){
 const url=new URL(request.url),h=request.headers,method=request.method;
 if(!['https://bnergiv.com','https://www.bnergiv.com'].includes(url.origin)||
  (h.has('Sec-Fetch-Site')&&h.get('Sec-Fetch-Site')!=='same-origin')||
  ((h.has('Origin')||method!=='GET')&&h.get('Origin')!==url.origin))fail(403,'Origen no autorizado.');
 const route=/^\/api\/vidcut\/(projects|[0-9])(?:\/(prepare|[a-f0-9]{64}))?$/.exec(url.pathname);
 if(!route||url.search)fail(404,'Ruta no disponible.');
 const token=h.get('Authorization')||'';
 if(token.length>4103||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))fail(401,'Inicia sesión en Bonaire con una cuenta del equipo.');
 if(!env.ADMIN_SESSION_API)fail(503,'No se pudo consultar la sesión.');
 const auth=await env.ADMIN_SESSION_API.fetch(new Request('https://bonaire.internal/api/auth/admin/me',{headers:{Authorization:token},redirect:'manual'}));
 if(!auth.ok)fail([401,403].includes(auth.status)?auth.status:503,'No se pudo verificar tu sesión en Bonaire.');
 const user=(await auth.json()).user;
 if(!['admin','operator'].includes(user?.role)||!user.id||!/^[a-zA-Z0-9_-]{1,100}$/.test(user.id))fail(403,'Solo para el equipo de Bonaire.');
 const owner=String(user.id),bucket=env.VIDCUT_PRIVATE;
 if(!bucket)fail(503,'El almacenamiento privado de VidCut aún no está activado en Bonaire.');
 const [,slot,op]=route,root='vidcut/v1/'+owner+'/',catalog=root+'projects/';
 if(slot==='projects'){
  if(method!=='GET'||op)fail(405,'Método no disponible.');
  const rows=await list(bucket,catalog,['customMetadata']);
  const projects=rows.filter(r=>r.customMetadata?.summary).map(r=>({slot:r.key.slice(catalog.length),...JSON.parse(decodeURIComponent(r.customMetadata.summary))}));
  return reply({owner,slots,limit,partSize,projects})
 }
 if(h.get('X-VidCut-Owner')!==owner)fail(403,'La sesión cambió. Abre la cuenta que vinculó el proyecto.');
 const id=h.get('X-VidCut-Id'),base=h.get('X-VidCut-Version'),key=catalog+slot;
 guard(uuid.test(id)&&(base==='new'||uuid.test(base)));
 const obj=await bucket.get(key),record=obj?await obj.json():null;
 const p=record||{id,version:'new',name:'Subida pendiente',parts:{}};
 if(record&&(p.id!==id||p.version!==base))conflict();
 if(!record&&(method!=='POST'||op!=='prepare'||base!=='new'))fail(404,'No se encontró el proyecto en Bonaire.');
 const prefix=root+'media/'+slot+'/'+id+'/';
 async function commit(){
  p.updated=Date.now();
  const saved=await bucket.put(key,JSON.stringify(p),{
   onlyIf:obj?{etagMatches:obj.etag}:new Headers({'If-None-Match':'*'}),
   customMetadata:{summary:encodeURIComponent(JSON.stringify(summary(p)))}
  });
  if(!saved)conflict();
  return saved.etag
 }
 if(method==='DELETE'&&!op){
  // Tombstone first so a concurrent editor cannot publish during removal.
  let etag=obj.etag;
  if(!p.removing){p.removing=true;etag=await commit()}
  const keys=(await list(bucket,prefix)).map(o=>o.key);
  if(keys.length)await bucket.delete(keys);
  // Conditional replacement, never delete a newly allocated slot on a second retry.
  if(!await bucket.put(key,'null',{onlyIf:{etagMatches:etag},customMetadata:{}}))conflict();
  return reply({removed:true})
 }
 if(p.removing)conflict();
 if(method==='GET'&&!op){
  if(!p.doc)fail(409,'La primera subida sigue pendiente.');
  return reply({doc:p.doc})
 }
 if(digest.test(op)){
  const bytes=p.parts[op];if(!bytes)fail(404,'Bloque no registrado.');
  if(method==='PUT'){
   guard(h.get('Content-Type')==='application/octet-stream'&&Number(h.get('Content-Length'))===bytes&&request.body);
   // R2 rejects any content which does not match the supplied SHA-256.
   await bucket.put(prefix+op,request.body,{sha256:op,onlyIf:new Headers({'If-None-Match':'*'})});
   return reply({ok:true})
  }
  if(method==='GET'){
   const data=await bucket.get(prefix+op);
   if(!data||data.size!==bytes)fail(404,'Falta un bloque de medios.');
   return new Response(data.body,{headers:{...privateHeaders,'Content-Type':'application/octet-stream','Content-Length':String(bytes),'Content-Disposition':'attachment'}})
  }
 }
 if(method!=='POST')fail(405,'Método no disponible.');
 const body=await readJson(request);
 if(op==='prepare'){
  const count=Object.keys(p.parts).length;
  guard(typeof body?.name==='string'&&body.name.length<=90&&Array.isArray(body.parts)&&body.parts.length<=512);
  for(const part of body.parts){
   guard(Array.isArray(part)&&typeof part[0]==='string'&&digest.test(part[0])&&Number.isInteger(part[1])&&part[1]>0&&part[1]<=partSize);
   const [hash,size]=part;guard(!p.parts[hash]||p.parts[hash]===size);p.parts[hash]=size
  }
  if(Object.keys(p.parts).length>512||summary(p).bytes>limit)fail(413,'Límite por proyecto de 1 GiB o 512 bloques. Puedes crear otro proyecto.');
  if(!p.doc)p.name=body.name;
  if(!record||Object.keys(p.parts).length!==count)await commit();
  const present=new Set((await list(bucket,prefix)).filter(o=>p.parts[o.key.slice(prefix.length)]===o.size).map(o=>o.key.slice(prefix.length)));
  return reply({missing:body.parts.map(([hash])=>hash).filter(hash=>!present.has(hash))})
 }
 guard(!op&&body?.type==='EV-VidCut-1'&&typeof body.state?.name==='string'&&body.state.name.trim()&&body.state.name.length<=90);
 guard(Array.isArray(body.refs)&&body.refs.length<=512&&Array.isArray(body.state.library)&&body.state.library.length===body.refs.length);
 const ids=new Set(),needed=new Set();
 let logical=0;
 for(const [i,r] of body.refs.entries()){
  guard(typeof r?.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(r.id)&&r.id!=='scene'&&!ids.has(r.id)&&body.state.library[i]===r.id);
  ids.add(r.id);
  guard(['image','audio','video'].includes(r.kind)&&typeof r.name==='string'&&r.name.length<=512&&Number.isSafeInteger(r.size)&&r.size>0);
  logical+=r.size;
  guard(logical<=limit&&Array.isArray(r.blocks)&&r.blocks.length===Math.ceil(r.size/partSize));
  for(const [j,hash] of r.blocks.entries()){
   guard(typeof hash==='string'&&digest.test(hash)&&p.parts[hash]===Math.min(partSize,r.size-j*partSize));needed.add(hash)
  }
 }
 if(needed.size){
  const confirmed=new Set(p.doc?.refs.flatMap(r=>r.blocks));
  if([...needed].some(hash=>!confirmed.has(hash))){
   for(const o of await list(bucket,prefix)){const hash=o.key.slice(prefix.length);if(p.parts[hash]===o.size)confirmed.add(hash)}
   if([...needed].some(hash=>!confirmed.has(hash)))fail(422,'Subida incompleta. Vuelve a sincronizar el proyecto.')
  }
 }
 p.version=crypto.randomUUID();p.name=body.state.name;p.doc=body;
 await commit();
 return reply(summary(p))
}
export async function onRequest({request,env}){
 try{return await handle(request,env)}
 catch(e){return e instanceof Response?e:reply({error:'Bonaire no pudo completar la operación. Vuelve a intentarlo.'},503)}
}
