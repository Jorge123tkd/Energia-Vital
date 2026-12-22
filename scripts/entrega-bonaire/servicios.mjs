import {createHash} from 'node:crypto';
import {check,schema} from './control.mjs';
export const sha=b=>createHash('sha256').update(b).digest('hex');
const host='https://bnergiv.com',api='https://energia-vital-api.astrustrus.workers.dev';
export const project='energia-vital-web',name='energia-vital-api';
const tables=[
 ['studio_quote_revision_bindings'],
 ['shop_settings','shop_orders'],
 ['request_withdrawals','request_removal_receipts','request_asset_cleanup','shop_connections'],
 ['shop_payment_checks'],['staff_customer_links'],['specialist_users','specialist_sessions','specialist_work_items'],
 ['studio_economic_revisions'],['studio_product_intake','studio_quote_product_costs']
];
export function services(cfg,token,fetcher=fetch){
 const base='https://api.cloudflare.com/client/v4/accounts/'+cfg.account;
 async function cf(path,sql,params=[]){
  const r=await fetcher(base+path,{method:sql?'POST':'GET',headers:{Authorization:'Bearer '+token,...(sql?{'Content-Type':'application/json'}:{})},...(sql?{body:JSON.stringify({sql,params})}:{}),redirect:'error',signal:AbortSignal.timeout(30000)});
  check(r.ok,'Cloudflare HTTP '+r.status+' al comprobar '+path.split('/')[1]+'. Revisa la sesión de Wrangler.');
  const data=await r.json();
  check(data.success===true&&data.result,'Cloudflare no confirmó la lectura.');
  if(!sql)return data.result;
  const [q]=data.result;
  check(q?.success&&Array.isArray(q.results),'Consulta D1 no confirmada.');
  return q.results
 }
 const db='/d1/database/'+cfg.database;
 const query=sql=>cf(db+'/query',sql);
 const mark=async()=> (await cf(db+'/time_travel/bookmark')).bookmark;
 async function status(url,allowed,parse=true){
  const r=await fetcher(url,{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(22000)});
  check(allowed.includes(r.status)&&(!parse||/application\/json/i.test(r.headers.get('content-type')||'')),new URL(url).pathname+' devolvió HTTP '+r.status+' o un formato no esperado.');
  if(!parse){await r.body?.cancel();return r.status}
  const body=await r.json();check(body&&typeof body==='object','Respuesta no válida.');
  return {code:r.status,body}
 }
 async function deployed(script){
  const result=await cf('/workers/scripts/'+script+'/deployments');
  const list=Array.isArray(result)?result:result.deployments;
  const latest=list?.sort((a,b)=>Date.parse(b.created_on)-Date.parse(a.created_on))[0];
  check(latest?.versions?.length===1&&latest.versions[0].percentage===100&&latest.versions[0].version_id,'No se reconoce el despliegue de '+script);
  return latest.versions[0].version_id
 }
 async function inspect(){
  const [p,active,studio,rows,objs,privateHead,warehouse]=await Promise.all([
   cf('/pages/projects/'+project),deployed(name),deployed('evpro-sync-api'),
   query('SELECT id,name FROM d1_migrations ORDER BY id'),
   query("SELECT type,name FROM sqlite_master WHERE type='table' OR (type IN ('view','trigger') AND name LIKE 'studio_%')"),
   cf('/d1/database/'+cfg.studioDb+'/query',"SELECT g.generation,h.revision,h.digest FROM engineering_v2_generations g JOIN engineering_v2_global_heads h ON h.scope=g.scope AND h.generation=g.generation WHERE g.scope='@company' AND g.state='active' AND h.kind='catalog' AND h.owner='@shared'"),
   status(api+'/api/warehouse/items',[401,503])
  ]);
  const deployment=p.canonical_deployment,web=deployment?.deployment_trigger?.metadata?.commit_hash;
  check(p.name===project&&p.production_branch==='main'&&deployment?.id&&/^[a-f0-9]{40}$/.test(web||''),'No se reconoce la versión activa de Pages.');
  check(studio===cfg.studioWorker&&privateHead.length===1&&privateHead[0].generation===cfg.generation&&privateHead[0].revision&&privateHead[0].digest,'Cambió el servidor de Studio o su generación de datos.');
  const pending=schema(rows,cfg.names);
  const available=new Set(objs.filter(o=>o.type==='table').map(o=>o.name));
  const controls=[['view','studio_economic_current',42],['trigger','studio_economic_no_edit',42],['trigger','studio_economic_no_delete',42],['trigger','studio_intake_access',43],['trigger','studio_capture_product_cost',43]];
  for(const [type,name,revision] of controls){
   check(objs.some(o=>o.type===type&&o.name===name)===(rows.length>=revision),'Falta o no corresponde el control de costos '+name)
  }
  for(const [i,group] of tables.entries())for(const table of group)check(available.has(table)===(i+36<=rows.length),'El historial comercial no coincide con '+table);
  check(!available.has('shop_connections_next'),'Hay una migración de pagos incompleta.');
  const connections=rows.length>=38?Number((await query('SELECT count(*) AS n FROM shop_connections'))[0].n):0;
  const apiTag=active===cfg.worker?'':(await cf('/workers/scripts/'+name+'/versions/'+active)).annotations?.['workers/tag']||'';
  return {pages:deployment.id,web,api:active,apiTag,studio,generation:privateHead[0].generation,
   catalog:privateHead[0].revision+'|'+privateHead[0].digest,warehouse:warehouse.code,connections,pending}
 }
 async function apiChecks(state){
  const health=await status(api+'/health',[200]);
  check(health.body.status==='ok'&&health.body.service===name,'La API comercial no está disponible.');
  await Promise.all([
   status(api+'/api/quotes/contracts/execution/delivery/nonexistent',[401]),
   status(api+'/api/warehouse/items',[state.warehouse]),
   status(api+'/api/business-finance/payables',[503]),
   status(api+'/api/specialists/workspace/me',[401]),
   status(api+'/api/admin/orders',[401]),
   status(api+'/api/admin/product-intake/categories',[401]),
   status(api+'/api/admin/economy/product',[401])
  ])
 }
 async function verifyPublic(newSite,prior=cfg.previous){
  const expected=newSite?cfg.next:cfg.predecessors?.[prior]??(prior===cfg.previous?cfg.live:null);
  check(expected,'Faltan los recursos de la versión activa.');
  const files=Object.keys(expected);
  check(files.length>=33&&files.includes('dist/index.html')&&files.includes('dist/evpro/vidcut/index.html')&&files.includes('dist/proview/index.html'),'Faltan archivos de control.');
  async function verify(path){
   const url=new URL('/'+path.slice(5).replace(/(^|\/)index\.html$/,'$1').replace(/\.html$/,''),host);
   url.searchParams.set('verify',newSite?cfg.candidate:prior);
   const r=await fetcher(url.href,{headers:{'Cache-Control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(30000)});
   check(r.status===200&&sha(Buffer.from(await r.arrayBuffer()))===expected[path],'Archivo distinto en el dominio '+path);
   if(path==='dist/proview/index.html'){
    const csp=r.headers.get('content-security-policy')||'';
    check(csp.includes("connect-src 'none'")&&csp.includes("frame-ancestors 'self'"),'La política de ProView ha cambiado.')
   }
  }
  for(let i=0;i<files.length;i+=4)await Promise.all(files.slice(i,i+4).map(verify));
  await status(host+'/api/studio/v1/me',[401]);
  await status(host+'/admin/ev-pro-studio',[200],false);
  if(newSite){
   const probe=await status(host+'/api/conexion',[200]);
   check(probe.body.api===true&&probe.body.pages===true,'Falló el enlace entre Pages y el Worker.');
   await status(host+'/api/specialists/workspace/me',[401]);
   await status(host+'/api/admin/orders',[401]);
   await status(host+'/api/admin/product-intake/categories',[401]);
   await status(host+'/api/admin/economy/product',[401]);
   await status(host+'/admin/equipo',[200],false)
  }
 }
 return {inspect,mark,apiChecks,verifyPublic}
}
