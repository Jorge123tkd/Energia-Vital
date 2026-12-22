import {Hono} from 'hono';
import type {Env} from '../types';
import type {JwtPayload} from '../auth';
import {requireAdminAuth} from '../middleware';

export const economyRoutes=new Hono<{Bindings:Env;Variables:{user?:JwtPayload}}>();
economyRoutes.use('*',requireAdminAuth);
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const amount=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=999999999999;
const validString=(v:unknown,n=500)=>typeof v==='string'&&v.length<=n&&!v.includes('\0');
const keys=(v:any,names:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===names.slice().sort().join(',');
const terms=['supplier','notices_supplier','payment','schedule','warranty','obligations','changes','delivery'];
function scope(kind:string,year='',generation=''){
 if(kind==='annual')return /^20[0-9]{2}$/.test(year)&&validId(generation)?year+'/'+generation:null;
 if((kind==='product'||kind==='defaults')&&!year&&!generation)return 'all';
 return null
}
type Entry={entity:string;revision:number;payload:string;recorded_at:string;actor:string};
economyRoutes.get('/:kind',async c=>{
 const kind=c.req.param('kind'),q=c.req.query(),period=scope(kind,q.year,q.generation),after=q.after||'';
 if(!period||after&&!validId(after))return c.json({error:'Consulta económica inválida.'},400);
 const result=await c.env.DB.prepare('SELECT entity,revision,payload,recorded_at,actor FROM studio_economic_current WHERE kind=? AND period=? AND entity>? ORDER BY entity LIMIT 101').bind(kind,period,after).all<Entry>();
 const rows=result.results.slice(0,100);
 return c.json({items:rows.map(r=>({...r,payload:JSON.parse(r.payload)})),next:result.results.length>100?rows[99].entity:null})
});
// Load only the selected approvals. Private prices never enter the public quote JSON.
economyRoutes.post('/approved-costs',async c=>{
 const raw=await c.req.text();if(raw.length>10000)return c.json({error:'Consulta demasiado grande.'},400);
 let ids;try{ids=JSON.parse(raw).ids}catch{}
 if(!Array.isArray(ids)||!ids.length||ids.length>60||!ids.every(validId))return c.json({error:'Revisa los presupuestos.'},400);
 const {results}=await c.env.DB.prepare(`SELECT s.quote_id,s.line_index,s.product_id,s.cost_revision,json_extract(r.payload,'$.cost') AS cost
 FROM studio_quote_product_costs s LEFT JOIN studio_economic_revisions r ON r.kind='product' AND r.period='all'
 AND r.entity=s.product_id AND r.revision=s.cost_revision
 WHERE s.quote_id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all();
 return c.json({items:results})
});
economyRoutes.post('/:kind',async c=>{
 const kind=c.req.param('kind'),q=c.req.query(),period=scope(kind,q.year,q.generation);
 const invalid=()=>c.json({error:'Revisa los importes, el proyecto y los datos de la ficha.'},400);
 if(!period||!c.req.header('Content-Type')?.startsWith('application/json')||Number(c.req.header('content-length'))>20000)return invalid();
 const raw=await c.req.text();if(raw.length>20000)return invalid();
 let b:any;try{b=JSON.parse(raw)}catch{return invalid()}
 if(!keys(b,['entity','expected','payload'])||!validId(b.entity)||!Number.isSafeInteger(b.expected)||b.expected<0||b.expected>1000000)return invalid();
 const v=b.payload,actor=c.var.user!.user_id,stamp=new Date().toISOString();
 let check='1';const params:string[]=[];
 if(kind==='product'){
  if(!keys(v,['cost','note'])||!amount(v.cost)||!validString(v.note))return invalid();
  const p=await c.env.DB.prepare('SELECT name,price,currency,updated_at FROM products WHERE id=?').bind(b.entity).first<{name:string;price:number|null;currency:string;updated_at:string}>();
  if(!p)return c.json({error:'Este producto ya no existe.'},404);
  Object.assign(v,{name:p.name,sale:p.price==null?null:Math.round(p.price*100),currency:p.currency});
  check='EXISTS(SELECT 1 FROM products WHERE id=? AND updated_at IS ?)';params.push(b.entity,p.updated_at)
 }else if(kind==='annual'){
  if(!keys(v,['values','request','dossier','note'])||!validId(v.request)||!validId(v.dossier)||!Array.isArray(v.values)||v.values.length!==5||!v.values.every(amount)||!validString(v.note)||!v.note.trim())return invalid();
  check='EXISTS(SELECT 1 FROM warehouse_project_links WHERE project_id=? AND request_id=?)';params.push(b.entity,v.request)
 }else if(b.entity!=='company'||!keys(v,terms)||!terms.every(k=>validString(v[k],1000)))return invalid();
 const result=await c.env.DB.prepare(`INSERT INTO studio_economic_revisions(kind,period,entity,revision,payload,actor,recorded_at)
  SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM admin_users WHERE id=? AND role='admin' AND is_active=1)
  AND COALESCE((SELECT max(revision) FROM studio_economic_revisions WHERE kind=? AND period=? AND entity=?),0)=? AND ${check}`)
  .bind(kind,period,b.entity,b.expected+1,JSON.stringify(v),actor,stamp,actor,kind,period,b.entity,b.expected,...params).run();
 if(result.meta.changes!==1)return c.json({error:'La ficha, el producto o el vínculo comercial cambió. Actualiza antes de guardar.'},409);
 return c.json({entity:b.entity,revision:b.expected+1,payload:v,actor,recorded_at:stamp},201)
});
