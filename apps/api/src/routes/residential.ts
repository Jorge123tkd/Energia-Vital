import {Hono} from 'hono';
import type {Env} from '../types';
import {requireStaffAuth,requireAdminAuth} from '../middleware';
import {validateSurvey,surveyQuote} from '../residential-survey';
import {linkStudioProject} from './warehouse';
import {verifyStudioCommercialDraft} from '../studio-commercial-proof';
export const residentialRoutes=new Hono<{Bindings:Env;Variables:{user?:any}}>();
residentialRoutes.use('*',requireStaffAuth);
residentialRoutes.use('*',async(c,next)=>{
 c.header('Cache-Control','private, no-store');
 if(!await c.env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='residential_survey_versions'").first())return c.json({error:'Levantamiento residencial pendiente de migración 030.'},503);
 await next();
});
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
residentialRoutes.post('/project/:id/link',requireAdminAuth,c=>linkStudioProject(c,true));
residentialRoutes.get('/project/:id',requireAdminAuth,async c=>{
 const id=c.req.param('id');if(!validId(id))return c.json({error:'Proyecto inválido'},400);
 const includeClosed=c.req.query('include_closed')==='1';
 const link=await c.env.DB.prepare("SELECT l.request_id,r.title,r.status,ri.customer_type FROM warehouse_project_links l JOIN requests r ON r.id=l.request_id LEFT JOIN request_intake ri ON ri.request_id=r.id WHERE l.project_id=?"+(includeClosed?'':" AND r.status NOT IN ('cancelled','completed')")).bind(id).first();
 if(!link)return c.json({error:'Vincula primero el proyecto con su solicitud comercial.'},404);
 return c.json(link);
});
residentialRoutes.get('/requests/:id',async c=>{
 const id=c.req.param('id');if(!validId(id))return c.json({error:'Solicitud inválida'},400);
 if(new URL(c.req.raw.url).searchParams.size){
  const proof=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{requestId:id},true);
  if(!proof.ok)return c.json({error:proof.error},proof.status);
  if(!await c.env.DB.prepare("SELECT request_id FROM request_intake WHERE request_id=? AND customer_type='persona'").bind(id).first())return c.json({error:'La solicitud no es residencial'},409);
 }
 const request=await c.env.DB.prepare('SELECT id,status,location FROM requests WHERE id=?').bind(id).first();if(!request)return c.json({error:'Solicitud inexistente'},404);
 const row=await c.env.DB.prepare('SELECT revision,body_json,created_at FROM residential_survey_versions WHERE request_id=? ORDER BY revision DESC LIMIT 1').bind(id).first<{revision:number;body_json:string;created_at:string}>();
 if(!row)return c.json({revision:0,survey:null,proposal:null,request});
 const survey=validateSurvey(JSON.parse(row.body_json));if(!survey)return c.json({error:'Levantamiento incompatible'},409);
 return c.json({revision:row.revision,survey,proposal:surveyQuote(survey,row.revision),request,created_at:row.created_at});
});
residentialRoutes.post('/requests/:id',async c=>{
 const id=c.req.param('id');if(!validId(id))return c.json({error:'Solicitud inválida'},400);
 const actor=c.var.user!.user_id;
 const proof=await verifyStudioCommercialDraft(c.env,c.req.raw,actor,{requestId:id},true);
 if(!proof.ok)return c.json({error:proof.error},proof.status);
 const length=Number(c.req.header('content-length')||'0');if(length>8192)return c.json({error:'Levantamiento demasiado grande'},413);
 const raw=await c.req.text();if(new TextEncoder().encode(raw).length>8192)return c.json({error:'Levantamiento demasiado grande'},413);
 let b:any;try{b=JSON.parse(raw)}catch{return c.json({error:'JSON inválido'},400)}
 const survey=validateSurvey(b?.survey),expected=b?.expected_revision;
 if(!survey||!Number.isSafeInteger(expected)||expected<0||expected>=1000000||Object.keys(b).sort().join(',')!=='expected_revision,survey')return c.json({error:'Revisa cantidades, modalidad y precios. El aporte del cliente y almacén no puede superar la necesidad.'},400);
 const mapped=survey.lines.filter(l=>l.warehouse_item_id);
 if(mapped.length){
  const ids=[...new Set(mapped.map(l=>l.warehouse_item_id!))];
  const result=await c.env.DB.prepare('SELECT id,unit FROM warehouse_items WHERE id IN ('+ids.map(()=>'?').join(',')+')').bind(...ids).all<{id:string;unit:string}>();
  const units=new Map(result.results.map(r=>[r.id,r.unit]));
  if(mapped.some(l=>units.get(l.warehouse_item_id!)!==l.unit))return c.json({error:'La referencia de inventario no existe o su unidad es incompatible.'},400);
 }
 // Keep the existing staff workflow for unlinked legacy requests. V2 requires
 // an active administrator and the exact residential request/project link at insertion.
 let guard='',guardArgs:string[]=[];
 if(proof.mode==='v2'){
  const fresh=await verifyStudioCommercialDraft(c.env,c.req.raw,actor,{requestId:id},true);
  if(!fresh.ok)return c.json({error:fresh.error},fresh.status);
  if(fresh.mode!=='v2'||fresh.projectId!==proof.projectId||!fresh.projectId)return c.json({error:'El contexto comercial cambió'},409);
  guard=" AND EXISTS(SELECT 1 FROM admin_users WHERE id=? AND role='admin' AND is_active=1) AND EXISTS(SELECT 1 FROM warehouse_project_links l JOIN request_intake ri ON ri.request_id=l.request_id WHERE l.project_id=? AND l.request_id=? AND ri.customer_type='persona')";
  guardArgs=[actor,fresh.projectId,id];
 }
 try{
 const r=await c.env.DB.prepare("INSERT INTO residential_survey_versions(request_id,revision,mode,body_json,actor_id,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM requests WHERE id=? AND status NOT IN ('cancelled','completed')) AND COALESCE((SELECT MAX(revision) FROM residential_survey_versions WHERE request_id=?),0)=? AND NOT EXISTS(SELECT 1 FROM service_work_orders o JOIN commercial_quote_versions q ON q.id=o.quote_id WHERE q.request_id=?)"+guard).bind(id,expected+1,survey.mode,JSON.stringify(survey),actor,new Date().toISOString(),id,id,expected,id,...guardArgs).run();
 if(r.meta?.changes!==1)return c.json({error:'El expediente cambió, está cerrado o tiene una orden autorizada. Actualiza antes de guardar.'},409);
 return c.json({revision:expected+1,survey,proposal:surveyQuote(survey,expected+1)},201);
 }catch(e){if(/constraint|residential_survey/i.test(String(e)))return c.json({error:'Conflicto de revisión. Actualiza el expediente.'},409);throw e}
});
