// Only published public content; never forward cookies, bearer tokens or arbitrary paths.
const SITE='https://bnergiv.com', API='https://energia-vital-api.astrustrus.workers.dev';
const TYPES={producto:{route:'/catalogo',param:'product'},servicio:{route:'/servicios',param:'service'},galeria:{route:'/galeria',param:'project'}};
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
function safeImage(value){try{if(typeof value!=='string'||!value.trim())return null;const u=new URL(value,API);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
const response=(body,status=200,type='text/html; charset=utf-8')=>new Response(body,{status,headers:{...headers,'Content-Type':type}});
async function load(env,path){
 // Service bindings support manual/follow; never follow redirects to another endpoint.
 const r=await env.ADMIN_SESSION_API.fetch(API+path,{method:'GET',headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(r.status===404)return null;
 if(r.status>=300&&r.status<400){console.warn('PUBLIC_SHARE_UPSTREAM_REDIRECT',r.status);throw Error('Public API redirect');}
 if(!r.ok){console.warn('PUBLIC_SHARE_UPSTREAM_STATUS',r.status);throw Error('Public API unavailable');}
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Public API did not return JSON');
 return r.json();
}
async function publication(env,kind,id){
 const encoded=encodeURIComponent(id);let item,photos=[];
 if(kind==='producto'){
  const data=await load(env,'/api/public/products/'+encoded);if(!data?.product)return null;item=data.product;photos=data.images||[];
 }else if(kind==='servicio'){
  const data=await load(env,'/api/public/services/'+encoded);if(!data?.service)return null;item=data.service;
  const images=await load(env,'/api/public/extras/services/'+encoded+'/images');if(!images)return null;photos=images.images||[];
 }else{
  // Current Worker has no individual gallery metadata endpoint. Bound public pagination.
  for(let page=1;page<=20;page++){
   const data=await load(env,'/api/public/gallery?page='+page+'&page_size=100');if(!data)return null;
   item=(data.gallery||[]).find(x=>x.id===id);if(item||!data.has_more)break;
  }
  if(!item)return null;
  const images=await load(env,'/api/public/extras/gallery/'+encoded+'/images');if(!images)return null;photos=images.images||[];
 }
 if(item.id!==id||!item.is_active)return null;
 const title=clean(item.name||item.title,200)||'Bonaire';
 const description=clean(item.short_description||item.description,1200)||'Conoce esta publicación de Bonaire.';
 const cover=kind==='producto'?(photos.find(x=>x.is_primary)?.url||item.primary_image_url):kind==='servicio'?item.image_url:item.url;
 const images=[...new Set([cover,...photos.map(x=>x.url)].map(safeImage).filter(Boolean))];
 const t=TYPES[kind];
 return {title,description,images,url:SITE+'/compartir/'+kind+'/'+encoded,detail:SITE+t.route+'?'+t.param+'='+encoded};
}
export async function onRequest({request,env,params}){
 if(!['GET','HEAD'].includes(request.method))return response('Método no permitido',405,'text/plain; charset=utf-8');
 const {kind,id}=params;if(!Object.hasOwn(TYPES,kind)||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(id))return response('Publicación no encontrada',404,'text/plain; charset=utf-8');
 if(!env.ADMIN_SESSION_API)return response('Servicio temporalmente no disponible',503,'text/plain; charset=utf-8');
 try{
  const p=await publication(env,kind,id);if(!p)return response('Publicación no disponible',404,'text/plain; charset=utf-8');
  if(new URL(request.url).searchParams.get('format')==='json')return response(request.method==='HEAD'?null:JSON.stringify(p),200,'application/json; charset=utf-8');
  const e=escape,meta=p.images.slice(0,15).map(url=>'<meta property="og:image" content="'+e(url)+'"><meta property="og:image:alt" content="'+e(p.title)+'">').join('');
  const body='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(p.title)+' | Bonaire</title><meta name="description" content="'+e(p.description)+'"><link rel="canonical" href="'+e(p.url)+'"><meta property="og:type" content="website"><meta property="og:site_name" content="Bonaire"><meta property="og:url" content="'+e(p.url)+'"><meta property="og:title" content="'+e(p.title)+'"><meta property="og:description" content="'+e(p.description)+'">'+meta+'<meta name="twitter:card" content="summary_large_image"><style>body{font:16px system-ui,sans-serif;margin:0;background:#f4f7f7;color:#172b2b}main{max-width:760px;margin:auto;padding:24px}a{display:inline-block;background:#08796f;color:white;padding:12px 18px;border-radius:10px;text-decoration:none}img{max-width:100%;max-height:580px;object-fit:contain;border-radius:12px;margin:12px 0}p{white-space:pre-line}</style></head><body><main><strong>BONAIRE · ENERGÍA VITAL</strong><h1>'+e(p.title)+'</h1><p>'+e(p.description)+'</p><a href="'+e(p.detail)+'">Ver publicación en Bonaire</a>'+p.images.map((u,i)=>'<img src="'+e(u)+'" alt="'+e(p.title)+' · '+(i+1)+'" loading="'+(i?'lazy':'eager')+'">').join('')+'</main></body></html>';
  return response(request.method==='HEAD'?null:body);
 }catch(e){console.warn('PUBLIC_SHARE_UNAVAILABLE',kind,e?.name==='TimeoutError'?'TimeoutError':e instanceof TypeError?'TypeError':'Other');return response('No se pudo consultar esta publicación. Inténtalo más tarde.',503,'text/plain; charset=utf-8')}
}
