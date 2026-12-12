import {Hono} from 'hono';
import type {Env} from '../types';
import {requireAdminAuth} from '../middleware';
import {cubaToday,validCubanWorkDate} from '../brigade-policy';
import {documentFormat,maxDocumentBytes,saveRequestDocument} from '../request-documents';
import {executionRoutes} from './execution';
import {linkStudioProject} from './warehouse';
import {verifyStudioCommercialProject,verifyStudioCommercialDraft,verifyStudioQuoteRevisionBinding} from '../studio-commercial-proof';
import {modelIds,knownModel,modelDigest,modelCatalog} from '../contract-models';
export const contractRoutes=new Hono<{Bindings:Env;Variables:{user?:any}}>();
contractRoutes.route('/execution',executionRoutes);
contractRoutes.use('*',requireAdminAuth);
contractRoutes.use('*',async(c,next)=>{
 c.header('Cache-Control','private, no-store');
 if(!await c.env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='service_contract_drafts'").first())return c.json({error:'Contratos pendientes de habilitación (migración 032).'},503);
 await next();
});
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const str=(x:unknown,min:number,max:number):x is string=>typeof x==='string'&&x.trim().length>=min&&x.length<=max;
const fields=['supplier','customer','site','scope','payment','schedule','warranty','obligations','changes','delivery'] as const;
async function readBody(req:Request,limit:number){
 if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return null;
 const reader=req.body?.getReader();if(!reader)return null;
 try{let length=0,raw='';const decoder=new TextDecoder();for(;;){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>limit){await reader.cancel();return null}raw+=decoder.decode(part.value,{stream:true})}const b=JSON.parse(raw+decoder.decode());return b&&typeof b==='object'&&!Array.isArray(b)?b:null}catch{return null}finally{reader.releaseLock()}
}
const conflict=(e:unknown)=>/constraint|service_contract_/i.test(String(e));
const baseQuote="SELECT q.id,q.request_id,q.status,q.title,q.version_no,q.currency,q.items_json,q.subtotal_cents,q.taxes_cents,q.freight_cents,q.discount_cents,q.total_cents,q.valid_until,q.stock_notes,q.payment_terms,q.delivery_terms,q.warranty_terms,sb.project_id AS studio_project_id,sb.revision AS studio_revision,r.location,r.title AS request_title,r.description AS request_description,r.customer_id,cu.name AS customer_name,r.status AS request_status,ri.customer_type,d.decided_at,d.decision AS customer_decision FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id LEFT JOIN request_intake ri ON ri.request_id=r.id LEFT JOIN customers cu ON cu.id=r.customer_id LEFT JOIN commercial_quote_decisions d ON d.quote_id=q.id LEFT JOIN studio_quote_revision_bindings sb ON sb.quote_id=q.id WHERE q.id=? AND q.status='approved_internal'";
const read=async(env:Env,id:string)=>{
 const draft=await env.DB.prepare('SELECT quote_id,revision,reference,body_json,created_at,updated_at FROM service_contract_drafts WHERE quote_id=? ORDER BY revision DESC LIMIT 1').bind(id).first<{quote_id:string;revision:number;reference:string;body_json:string;created_at:string;updated_at:string|null}>();
 const approved=await env.DB.prepare('SELECT revision,review_note,approved_at,approved_cuba_date FROM service_contract_approvals WHERE quote_id=?').bind(id).first<{revision:number;review_note:string;approved_at:string;approved_cuba_date:string}>();
 const signed=await env.DB.prepare('SELECT signed_on,evidence_note,filename,sha256,size_bytes,recorded_at FROM service_contract_signatures WHERE quote_id=?').bind(id).first();
 const issued=approved?await env.DB.prepare("SELECT d.id,d.filename,d.created_at,n.created_at AS notified_at FROM request_documents d JOIN commercial_quote_versions q ON q.request_id=d.request_id JOIN requests r ON r.id=q.request_id AND r.customer_id=d.customer_id LEFT JOIN notifications n ON n.id='notice-'||d.id AND n.user_id=d.customer_id AND n.user_type='customer' WHERE q.id=? AND d.id=? AND d.direction='staff'").bind(id,'contract-issued-'+id+'-r'+approved.revision).first():null;
 return {issued,draft:draft?{quote_id:draft.quote_id,revision:draft.revision,reference:draft.reference,created_at:draft.created_at,updated_at:draft.updated_at,edit_token:draft.updated_at||draft.created_at,terms:JSON.parse(draft.body_json)}:null,approved,signed};
};
// Use the existing project proof and unique project/request link for every client type.
contractRoutes.post('/project/:id/link',c=>linkStudioProject(c));
// Direct commercial intake from a saved Studio project. No public request or customer account required.
// The internal request is a compatibility record for the existing quote/contract/execution ledger.
contractRoutes.post('/project/:id/direct',async c=>{
 const project=c.req.param('id'),actor=c.var.user!.user_id,db=c.env.DB;
 const b=await readBody(c.req.raw,8192);
 if(!id(project)||project.length>100||!b||Object.keys(b).sort().join(',')!=='customer_type,location,name,phone,title'||!str(b.name,3,120)||!str(b.title,3,180)||typeof b.location!=='string'||b.location.length>500||typeof b.phone!=='string'||b.phone.length>22||(b.phone&&!/^[+]?[0-9 ()-]{8,22}$/.test(b.phone))||!['persona','estatal','empresa_privada','mipyme'].includes(b.customer_type))return c.json({error:'Comprueba nombre del cliente, tipo, proyecto y datos de contacto.'},400);
 const proof=await verifyStudioCommercialProject(c.env,c.req.raw,project,actor);
 if(!proof.ok)return c.json({error:proof.error},proof.status);
 const lookup=()=>db.prepare("SELECT l.project_id,l.request_id,r.status FROM warehouse_project_links l JOIN requests r ON r.id=l.request_id WHERE l.project_id=?").bind(project).first<{project_id:string;request_id:string;status:string}>();
 const previous=await lookup();
 if(proof.mode==='v2'){
  if(previous&&['cancelled','completed'].includes(previous.status))return c.json({error:'Solicitud comercial cerrada'},409);
  const reserved=await verifyStudioCommercialProject(c.env,c.req.raw,project,actor,true,true);
  if(!reserved.ok)return c.json({error:reserved.error},reserved.status);
 }
 if(previous)return c.json({link:previous,replayed:true});
 const requestId=crypto.randomUUID(),now=new Date().toISOString();
 const details='[Contacto directo desde EV Pro Studio - sin cuenta]\nNombre: '+b.name.trim()+'\nTeléfono: '+(b.phone.trim()||'No informado')+'\nProyecto: '+project;
 try{
  await db.batch([
   db.prepare("INSERT INTO requests(id,customer_id,type,request_category_id,title,description,status,priority,location,preferred_date,created_at,updated_at) SELECT ?,NULL,'consultation',NULL,?,?,'pending','medium',?,NULL,?,? WHERE NOT EXISTS(SELECT 1 FROM warehouse_project_links WHERE project_id=?)").bind(requestId,b.title.trim(),details,b.location.trim(),now,now,project),
   db.prepare("INSERT INTO request_intake(request_id,customer_type,created_at,updated_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM requests WHERE id=?)").bind(requestId,b.customer_type,now,now,requestId),
   db.prepare("INSERT INTO warehouse_project_links(project_id,request_id,linked_by) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM requests WHERE id=?)").bind(project,requestId,actor,requestId),
   db.prepare("INSERT INTO audit_logs(id,admin_user_id,action,entity_type,entity_id,details,created_at) SELECT ?,?,'request_created_manual','request',?,?,? WHERE EXISTS(SELECT 1 FROM requests WHERE id=?)").bind(crypto.randomUUID(),actor,requestId,JSON.stringify({origin:'studio_direct',project_id:project,linked_customer:false}),now,requestId)
  ]);
 }catch(e){if(!conflict(e))throw e;}
 const row=await lookup();
 return row?c.json({link:row,replayed:row.request_id!==requestId},row.request_id===requestId?201:200):c.json({error:'No se pudo preparar el registro comercial del proyecto.'},409);
});
// Read-only eligibility probe; actual writes recheck the binding independently.
contractRoutes.get('/project/:id/capabilities',async c=>{
 const project=c.req.param('id'),proof=await verifyStudioCommercialProject(c.env,c.req.raw,project,c.var.user!.user_id,true);
 if(!proof.ok)return c.json({error:proof.error},proof.status);
 const link=await c.env.DB.prepare("SELECT l.request_id FROM warehouse_project_links l JOIN requests r ON r.id=l.request_id WHERE l.project_id=? AND r.status NOT IN ('cancelled','completed')").bind(project).first<{request_id:string}>();
 return c.json({project_id:project,mode:proof.mode,can_link:true,can_create_contact:true,requires_registration:!!link&&proof.registered!==true,can_edit_drafts:!!link&&proof.registered===true&&c.env.STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED==='true',can_deliver:!!link&&proof.registered===true&&c.env.STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED==='true'&&c.env.STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED==='true',request_id:link?.request_id||null});
});
contractRoutes.get('/project/:id',async c=>{
 const projectId=c.req.param('id');if(!id(projectId))return c.json({error:'Proyecto inválido'},400);
 const row=await c.env.DB.prepare("SELECT l.project_id,l.request_id,r.title,r.status,ri.customer_type,cu.name AS customer_name FROM warehouse_project_links l JOIN requests r ON r.id=l.request_id LEFT JOIN request_intake ri ON ri.request_id=r.id LEFT JOIN customers cu ON cu.id=r.customer_id WHERE l.project_id=?").bind(projectId).first();
 return row?c.json(row):c.json({error:'Proyecto sin solicitud comercial vinculada.'},404);
});
// Read-only preflight for sharing a specific approved contract outside Bonaire.
contractRoutes.get('/:id/delivery-capability',async c=>{
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 if(!new URL(c.req.raw.url).searchParams.size)return c.json({error:'Se requiere contexto V2'},400);
 const proof=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId},false);if(!proof.ok)return c.json({error:proof.error},proof.status);
 const binding=await verifyStudioQuoteRevisionBinding(c.env,quoteId,proof);if(binding)return c.json({error:binding.error},binding.status);
 const row=await c.env.DB.prepare("SELECT q.request_id,d.reference,d.revision,d.created_at,d.updated_at FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id JOIN service_contract_approvals p ON p.quote_id=q.id JOIN service_contract_drafts d ON d.quote_id=q.id AND d.revision=p.revision WHERE q.id=? AND q.status='approved_internal' AND r.status NOT IN ('cancelled','completed') AND NOT EXISTS(SELECT 1 FROM service_contract_signatures s WHERE s.quote_id=q.id) AND NOT EXISTS(SELECT 1 FROM commercial_quote_decisions a WHERE a.quote_id=q.id AND a.decision<>'accept') AND (EXISTS(SELECT 1 FROM commercial_quote_decisions a WHERE a.quote_id=q.id AND a.decision='accept') OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions v WHERE v.request_id=q.request_id AND v.version_no>q.version_no AND v.status='approved_internal'))").bind(quoteId).first<{request_id:string;reference:string;revision:number;created_at:string;updated_at:string|null}>();
 if(!row)return c.json({error:'No existe una revisión contractual vigente disponible para entrega.'},409);
 return c.json({quote_id:quoteId,request_id:row.request_id,reference:row.reference,revision:row.revision,edit_token:row.updated_at||row.created_at,can_deliver:true});
});
contractRoutes.get('/:id',async c=>{
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const q=await c.env.DB.prepare(baseQuote).bind(quoteId).first<{items_json:string;[key:string]:unknown}>();
 if(!q)return c.json({error:'Se requiere una cotización aprobada internamente.'},409);
 const {items_json,request_description,...quote}=q;
 const manualName=typeof request_description==='string'&&/^\[Contacto (?:directo desde EV Pro Studio|por WhatsApp) - sin cuenta\]/.test(request_description)?request_description.match(/^Nombre: ([^\r\n]{1,120})/m)?.[1]:'';
 const state=await read(c.env,quoteId),stored=state.draft?.terms?.template_id;
 if(stored&&c.req.query('contract_models')!=='1')return c.json({error:'Actualiza EV Pro Studio: este documento usa una plantilla contractual versionada.'},409);
 const catalog=c.req.query('contract_models')==='1'?await modelCatalog(q.customer_type,stored):undefined;
 if(stored&&(!knownModel(stored)||state.draft?.terms.template_sha256!==await modelDigest(stored)))return c.json({error:'No se pudo verificar la versión contractual guardada. Conserva el documento original.'},409);
 return c.json({quote:{...quote,customer_name:q.customer_name||manualName||'',items:JSON.parse(items_json)},today:cubaToday(),...state,...(catalog?{model_catalog:catalog}:{})});
});
// Explicit, audited classification of legacy requests lacking a type. Existing
// classifications and historical documents are never silently rewritten.
contractRoutes.post('/:id/classify',async c=>{
 const scopeGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId:c.req.param('id')},true);if(!scopeGuard.ok)return c.json({error:scopeGuard.error},scopeGuard.status);
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const binding=await verifyStudioQuoteRevisionBinding(c.env,quoteId,scopeGuard);if(binding)return c.json({error:binding.error},binding.status);
 const b=await readBody(c.req.raw,2048);
 if(!b||Object.keys(b).sort().join(',')!=='customer_type,reviewed'||b.reviewed!==true||!['persona','mipyme','empresa_privada','estatal'].includes(b.customer_type))return c.json({error:'Confirma el tipo real del cliente.'},400);
 const row=await c.env.DB.prepare("SELECT r.id,r.status,ri.customer_type FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id LEFT JOIN request_intake ri ON ri.request_id=r.id WHERE q.id=? AND q.status='approved_internal'").bind(quoteId).first<{id:string;status:string;customer_type:string|null}>();
 if(!row||['cancelled','completed'].includes(row.status))return c.json({error:'Solicitud no disponible.'},409);
 if(row.customer_type!==null)return c.json({error:'La solicitud ya está clasificada. No se modifica automáticamente.'},409);
 const now=new Date().toISOString(),actor=c.var.user!.user_id;
 const statements=[
 c.env.DB.prepare("INSERT INTO request_intake(request_id,customer_type,created_at,updated_at) SELECT id,?,?,? FROM requests WHERE id=? AND status NOT IN ('cancelled','completed') ON CONFLICT(request_id) DO UPDATE SET customer_type=excluded.customer_type,updated_at=excluded.updated_at WHERE request_intake.customer_type IS NULL").bind(b.customer_type,now,now,row.id),
 c.env.DB.prepare("INSERT INTO audit_logs(id,admin_user_id,action,entity_type,entity_id,details,created_at) SELECT ?,?,'contract_customer_classified','request',?,?,? WHERE EXISTS(SELECT 1 FROM request_intake WHERE request_id=? AND customer_type=? AND updated_at=?)").bind(crypto.randomUUID(),actor,row.id,JSON.stringify({customer_type:b.customer_type,quote_id:quoteId}),now,row.id,b.customer_type,now)
 ];
 const result=await c.env.DB.batch(statements);
 return result[0]?.meta?.changes?c.json({customer_type:b.customer_type}):c.json({error:'La solicitud cambió. Actualiza antes de continuar.'},409);
});
contractRoutes.post('/:id',async c=>{
 const scopeGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId:c.req.param('id')},true);if(!scopeGuard.ok)return c.json({error:scopeGuard.error},scopeGuard.status);
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const binding=await verifyStudioQuoteRevisionBinding(c.env,quoteId,scopeGuard);if(binding)return c.json({error:binding.error},binding.status);
 const b=await readBody(c.req.raw,48000);
 const extraFields=['equipment_customer','technical_conditions','guarantee_installation','guarantee_service','guarantee_equipment','notices_supplier','notices_customer','coordinator_supplier','coordinator_customer','cost_materials','cost_labor','cost_fuel','cost_other'] as const;
 if(!b||Object.keys(b).some(k=>![...fields,...extraFields,'template_id','template_sha256','reference','expected_revision','expected_edit_token','subject','document_date'].includes(k as any))||!Number.isSafeInteger(b.expected_revision)||b.expected_revision<0||b.expected_revision>=1000000||!str(b.reference,3,80)||!fields.every(k=>str(b[k],3,k==='supplier'||k==='customer'?(b.template_id?2000:500):1200))||(b.subject!==undefined&&!str(b.subject,3,180))||(b.document_date!==undefined&&!validCubanWorkDate(b.document_date)))return c.json({error:'Completa identificación de las partes, asunto, fecha, alcance y condiciones del contrato.'},400);
 const terms=Object.fromEntries(fields.map(k=>[k,b[k].trim()]));
 if(b.subject!==undefined)terms.subject=b.subject.trim();
 if(b.document_date!==undefined)terms.document_date=b.document_date;
 const prior=await read(c.env,quoteId);
 if(prior.approved)return c.json({error:'El contrato aprobado se conserva sin cambios.'},409);
 const selected=b.template_id,previous=prior.draft?.terms?.template_id;
 const classification=await c.env.DB.prepare('SELECT ri.customer_type,q.total_cents FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id LEFT JOIN request_intake ri ON ri.request_id=r.id WHERE q.id=?').bind(quoteId).first<{customer_type:string|null;total_cents:number}>();
 if(!classification)return c.json({error:'Cotización no encontrada.'},404);
 if(!selected){
  if(!prior.draft||previous||b.template_sha256!==undefined||extraFields.some(k=>b[k]!==undefined))return c.json({error:'Selecciona un modelo contractual permitido. Actualiza EV Pro Studio si no aparece el selector.'},409);
  if(classification.customer_type==='estatal')return c.json({error:'Para una empresa estatal, convierte el borrador sin aprobar al contrato marco empresarial.'},409);
 }else{
  if(!knownModel(selected)||!modelIds(classification.customer_type).includes(selected)||b.template_sha256!==await modelDigest(selected))return c.json({error:'El modelo o la versión no corresponde al tipo de cliente. Actualiza la clasificación o recarga el contrato.'},409);
  terms.template_id=selected;terms.template_sha256=b.template_sha256;
  for(const k of extraFields){
   if(k.startsWith('cost_'))continue;
   if(b[k]!==undefined){if(!str(b[k],3,800))return c.json({error:'Completa los datos particulares del modelo contractual.'},400);terms[k]=b[k].trim()}
  }
  const common=['equipment_customer','technical_conditions','guarantee_equipment','notices_supplier','notices_customer'];
  const required=selected==='marco-empresarial-v1'?[...common,'coordinator_supplier','coordinator_customer']:[...common,'guarantee_installation','guarantee_service'];
  if(required.some(k=>!terms[k]))return c.json({error:'Completa los datos particulares, garantías y contactos del modelo.'},400);
  if(selected==='marco-empresarial-v1'){
   const costs=['cost_materials','cost_labor','cost_fuel','cost_other'];
   if(costs.some(k=>typeof b[k]!=='string'||!/^\d{1,12}$/.test(b[k]))||costs.reduce((sum,k)=>sum+Number(b[k]),0)!==classification.total_cents)return c.json({error:'El desglose comercial del anexo 4 debe sumar exactamente el presupuesto aprobado (en centavos USD).'},400);
   for(const k of costs)terms[k]=b[k];
  }
 }
 const body=JSON.stringify(terms),reference=b.reference.trim(),actor=c.var.user!.user_id,now=new Date().toISOString();
 if(body.length>16000)return c.json({error:'Los datos particulares superan el límite del contrato. Reduce el texto sin eliminar condiciones necesarias.'},400);
 if(prior.draft&&prior.draft.reference===reference&&JSON.stringify(prior.draft.terms)===body)return c.json(prior);
 if((prior.draft?.revision||0)!==b.expected_revision||(prior.draft&&prior.draft.edit_token!==b.expected_edit_token))return c.json({error:'Borrador desactualizado. Recarga el contrato antes de guardar.'},409);
 try{
  if(prior.draft){
   const result=await c.env.DB.prepare("UPDATE service_contract_drafts SET reference=?,body_json=?,updated_at=? WHERE quote_id=? AND revision=? AND COALESCE(updated_at,created_at)=? AND NOT EXISTS(SELECT 1 FROM service_contract_approvals WHERE quote_id=?)").bind(reference,body,now,quoteId,b.expected_revision,b.expected_edit_token,quoteId).run();
   if(!result.meta.changes)return c.json({error:'El borrador cambió. Recarga el contrato.'},409);
  }else await c.env.DB.prepare('INSERT INTO service_contract_drafts(quote_id,revision,reference,body_json,created_by,created_at) VALUES(?,?,?,?,?,?)').bind(quoteId,1,reference,body,actor,now).run();
 }catch(e){if(conflict(e))return c.json({error:'No se pudo guardar: presupuesto no apto, referencia repetida o expediente cerrado.'},409);throw e}
 return c.json(await read(c.env,quoteId),prior.draft?200:201);
});
contractRoutes.post('/:id/delete-draft',async c=>{
 const scopeGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId:c.req.param('id')},true);if(!scopeGuard.ok)return c.json({error:scopeGuard.error},scopeGuard.status);
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const b=await readBody(c.req.raw,2048);
 if(!b||!Number.isSafeInteger(b.revision)||!str(b.expected_edit_token,1,100))return c.json({error:'Confirma el borrador que deseas eliminar.'},400);
 const prior=await read(c.env,quoteId);
 if(!prior.draft||prior.approved||prior.draft.revision!==b.revision||prior.draft.edit_token!==b.expected_edit_token)return c.json({error:'El borrador cambió o está aprobado.'},409);
 const db=c.env.DB,now=new Date().toISOString();
 try{
  const results=await db.batch([
   db.prepare("INSERT INTO audit_logs(id,admin_user_id,action,entity_type,entity_id,details,created_at) SELECT ?,?,'contract_draft_deleted','quote',?,?,? WHERE EXISTS(SELECT 1 FROM service_contract_drafts WHERE quote_id=? AND revision=? AND COALESCE(updated_at,created_at)=?) AND NOT EXISTS(SELECT 1 FROM service_contract_approvals WHERE quote_id=?)").bind(crypto.randomUUID(),c.var.user!.user_id,quoteId,JSON.stringify({reference:prior.draft.reference,revision:b.revision}),now,quoteId,b.revision,b.expected_edit_token,quoteId),
   db.prepare("WITH allowed AS MATERIALIZED (SELECT quote_id FROM service_contract_drafts WHERE quote_id=? AND revision=? AND COALESCE(updated_at,created_at)=? AND NOT EXISTS(SELECT 1 FROM service_contract_approvals WHERE quote_id=?)) DELETE FROM service_contract_drafts WHERE quote_id IN (SELECT quote_id FROM allowed)").bind(quoteId,b.revision,b.expected_edit_token,quoteId)
  ]);
  if(!results[1].meta.changes)return c.json({error:'No se confirmó la eliminación del borrador.'},409);
 }catch(e){if(conflict(e))return c.json({error:'No se puede eliminar un contrato aprobado o relacionado con documentos históricos.'},409);throw e}
 return c.json({deleted:true,message:'Borrador eliminado. El presupuesto y los documentos aprobados se conservan.'});
});
contractRoutes.post('/:id/approve',async c=>{
 const scopeGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId:c.req.param('id')},true);if(!scopeGuard.ok)return c.json({error:scopeGuard.error},scopeGuard.status);
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const binding=await verifyStudioQuoteRevisionBinding(c.env,quoteId,scopeGuard);if(binding)return c.json({error:binding.error},binding.status);
 const b=await readBody(c.req.raw,8192);
 if(!b||Object.keys(b).some(k=>!['review_note','reviewed','revision','expected_edit_token'].includes(k))||b.reviewed!==true||!Number.isSafeInteger(b.revision)||!str(b.review_note,15,900))return c.json({error:'Confirma la revisión jurídica y administrativa del contenido.'},400);
 const old=await read(c.env,quoteId);
 if(old.approved)return old.approved.revision===b.revision&&old.approved.review_note===b.review_note.trim()?c.json(old):c.json({error:'Ya existe una aprobación.'},409);
 if(!old.draft||old.draft.revision!==b.revision||(old.draft.updated_at&&old.draft.edit_token!==b.expected_edit_token))return c.json({error:'Revisa la última versión del borrador.'},409);
 const chosen=old.draft.terms.template_id;
 const type=await c.env.DB.prepare('SELECT ri.customer_type FROM commercial_quote_versions q LEFT JOIN request_intake ri ON ri.request_id=q.request_id WHERE q.id=?').bind(quoteId).first<{customer_type:string|null}>();
 if(chosen?(!knownModel(chosen)||!modelIds(type?.customer_type).includes(chosen)||old.draft.terms.template_sha256!==await modelDigest(chosen)):type?.customer_type==='estatal')return c.json({error:'Revisa el modelo contractual y su versión antes de aprobar.'},409);
 try{const result=await c.env.DB.prepare('INSERT INTO service_contract_approvals(quote_id,revision,review_note,approved_by,approved_at,approved_cuba_date) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM service_contract_drafts WHERE quote_id=? AND revision=? AND COALESCE(updated_at,created_at)=?)').bind(quoteId,b.revision,b.review_note.trim(),c.var.user!.user_id,new Date().toISOString(),cubaToday(),quoteId,b.revision,old.draft.edit_token).run();if(!result.meta.changes)return c.json({error:'El borrador cambió antes de aprobar.'},409)}catch(e){if(conflict(e))return c.json({error:'No se pudo aprobar la revisión actual.'},409);throw e}
 return c.json(await read(c.env,quoteId),201);
});
contractRoutes.post('/:id/signed',async c=>{
 const scopeGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId:c.req.param('id')},false);if(!scopeGuard.ok)return c.json({error:scopeGuard.error},scopeGuard.status);
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const binding=await verifyStudioQuoteRevisionBinding(c.env,quoteId,scopeGuard);if(binding)return c.json({error:binding.error},binding.status);
 const b=await readBody(c.req.raw,Math.ceil(maxDocumentBytes/3)*4+4096);
 if(!b||Object.keys(b).sort().join(',')!==(scopeGuard.mode==='v2'?'evidence,filename,pdf,reviewed,revision,signed_on':'evidence,filename,pdf,reviewed,signed_on')||b.reviewed!==true||!validCubanWorkDate(b.signed_on)||b.signed_on>cubaToday()||!str(b.evidence,15,900)||!str(b.filename,5,120)||typeof b.pdf!=='string'||b.pdf.length>Math.ceil(maxDocumentBytes/3)*4)return c.json({error:'Adjunta el PDF firmado y confirma la comprobación presencial/documental.'},400);
 const old=await read(c.env,quoteId);if(!old.draft||!old.approved||old.draft.revision!==old.approved.revision)return c.json({error:'Primero genera y aprueba el contrato para firma.'},409);
 if(scopeGuard.mode==='v2'&&(!Number.isSafeInteger(b.revision)||b.revision!==old.approved.revision))return c.json({error:'La revisión contractual aprobada cambió.'},409);
 if(!await c.env.DB.prepare("SELECT quote_id FROM commercial_quote_decisions WHERE quote_id=? AND decision='accept'").bind(quoteId).first())return c.json({error:'Registra primero la aceptación real de la cotización. No se registra la firma antes de la aceptación.'},409);
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(b.pdf),s=>s.charCodeAt(0))}catch{return c.json({error:'PDF inválido'},400)}
 const format=documentFormat(b.filename,bytes);if(format?.contentType!=='application/pdf')return c.json({error:'Solo PDF de hasta 8 MB.'},400);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(old.signed)return old.signed.sha256===hash&&old.signed.signed_on===b.signed_on&&old.signed.evidence_note===b.evidence.trim()?c.json(old):c.json({error:'Ya existe evidencia firmada. No se reemplaza.'},409);
 if(scopeGuard.mode==='v2'){const fresh=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId},false);if(!fresh.ok)return c.json({error:fresh.error},fresh.status);}
 const key='private-documents/contract-'+crypto.randomUUID(),actor=c.var.user!.user_id;
 await c.env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'application/octet-stream'}});
 // The upload may take long enough for access or the technical revision to change.
 // Until the signature row is inserted, this unique object is not published.
 const finalGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,actor,{quoteId},false);
 const finalBinding=finalGuard.ok?await verifyStudioQuoteRevisionBinding(c.env,quoteId,finalGuard):finalGuard;
 if(finalBinding){await c.env.BUCKET.delete(key).catch(()=>{});return c.json({error:finalBinding.error},finalBinding.status);}
 try{await c.env.DB.prepare('INSERT INTO service_contract_signatures(quote_id,signed_on,evidence_note,r2_key,filename,sha256,size_bytes,reviewed_by,recorded_at,recorded_cuba_date) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(quoteId,b.signed_on,b.evidence.trim(),key,format.filename,hash,bytes.length,actor,new Date().toISOString(),cubaToday()).run()}catch(e){await c.env.BUCKET.delete(key).catch(()=>{});if(conflict(e))return c.json({error:'Contrato cerrado, fecha incompatible o firma ya registrada.'},409);throw e}
 return c.json(await read(c.env,quoteId),201);
});
contractRoutes.get('/:id/signed',async c=>{
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const row=await c.env.DB.prepare('SELECT r2_key,filename,size_bytes,sha256 FROM service_contract_signatures WHERE quote_id=?').bind(quoteId).first<{r2_key:string;filename:string;size_bytes:number;sha256:string}>();
 if(!row)return c.json({error:'Sin copia firmada'},404);
 const file=await c.env.BUCKET.get(row.r2_key);if(!file||file.size!==row.size_bytes||file.size>maxDocumentBytes)return c.json({error:'Copia no disponible o tamaño incompatible'},409);
 const bytes=new Uint8Array(await file.arrayBuffer()),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==row.sha256)return c.json({error:'Integridad de la copia no confirmada'},409);
 let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return c.json({filename:row.filename,pdf:btoa(raw),sha256:hash});
});

/** Publish only a manually reviewed PDF of the approved, immutable contract revision.
 * Reuse private request documents; no public links, signature or work authorization. */
contractRoutes.post('/:id/send',async c=>{
 const scopeGuard=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId:c.req.param('id')},false);if(!scopeGuard.ok)return c.json({error:scopeGuard.error},scopeGuard.status);
 const quoteId=c.req.param('id');if(!id(quoteId))return c.json({error:'Cotización inválida'},400);
 const binding=await verifyStudioQuoteRevisionBinding(c.env,quoteId,scopeGuard);if(binding)return c.json({error:binding.error},binding.status);
 const b=await readBody(c.req.raw,Math.ceil(maxDocumentBytes/3)*4+4096);
 if(!b||Object.keys(b).sort().join(',')!=='pdf,reviewed,revision'||b.reviewed!==true||!Number.isSafeInteger(b.revision)||typeof b.pdf!=='string')return c.json({error:'Confirma la revisión del PDF y la versión contractual.'},400);
 const q=await c.env.DB.prepare("SELECT r.id AS request_id,cu.id AS customer_id,d.reference,d.revision FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id JOIN customers cu ON cu.id=r.customer_id JOIN service_contract_approvals p ON p.quote_id=q.id JOIN service_contract_drafts d ON d.quote_id=q.id AND d.revision=p.revision WHERE q.id=? AND q.status='approved_internal' AND cu.is_active=1 AND r.status NOT IN ('cancelled','completed') AND d.revision=? AND NOT EXISTS(SELECT 1 FROM commercial_quote_decisions a WHERE a.quote_id=q.id AND a.decision<>'accept') AND (EXISTS(SELECT 1 FROM commercial_quote_decisions a WHERE a.quote_id=q.id AND a.decision='accept') OR NOT EXISTS(SELECT 1 FROM commercial_quote_versions v WHERE v.request_id=q.request_id AND v.version_no>q.version_no AND v.status='approved_internal'))").bind(quoteId,b.revision).first<{request_id:string;customer_id:string;reference:string;revision:number}>();
 if(!q)return c.json({error:'Se requiere contrato aprobado para firma, solicitud abierta y cuenta activa del cliente. Si no tiene cuenta, descarga el PDF para entregarlo por un canal acordado.'},409);
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(b.pdf),x=>x.charCodeAt(0))}catch{return c.json({error:'PDF inválido'},400)}
 const filename='Contrato-'+q.reference+'-R'+q.revision+'.pdf';
 if(!documentFormat(filename,bytes))return c.json({error:'Solo PDF válido de hasta 8 MB.'},400);
 if(scopeGuard.mode==='v2'){const fresh=await verifyStudioCommercialDraft(c.env,c.req.raw,c.var.user!.user_id,{quoteId},false);if(!fresh.ok)return c.json({error:fresh.error},fresh.status);}
 const documentId='contract-issued-'+quoteId+'-r'+q.revision;
 const prior=await c.env.DB.prepare("SELECT id,r2_key,size_bytes FROM request_documents WHERE id=? AND request_id=? AND customer_id=?").bind(documentId,q.request_id,q.customer_id).first<{id:string;r2_key:string;size_bytes:number}>();
 if(prior){
  const object=await c.env.BUCKET.get(prior.r2_key);
  if(!object||object.size!==prior.size_bytes)return c.json({error:'La copia publicada no está disponible. Revisa el expediente.'},409);
  const oldHash=await crypto.subtle.digest('SHA-256',await object.arrayBuffer()),newHash=await crypto.subtle.digest('SHA-256',bytes);
  if(!new Uint8Array(oldHash).every((v,i)=>v===new Uint8Array(newHash)[i]))return c.json({error:'Esta revisión ya se publicó; no se reemplaza el documento enviado.'},409);
 }else if(!await saveRequestDocument(c.env,{id:documentId,requestId:q.request_id,customerId:q.customer_id,direction:'staff',name:filename,bytes}))return c.json({error:'No se pudo publicar el documento. Comprueba la cuenta y el límite de documentos del expediente.'},409);
 // In a concurrent retry, validate the actual stored copy before reporting success.
 const saved=await c.env.DB.prepare("SELECT r2_key,size_bytes FROM request_documents WHERE id=? AND request_id=? AND customer_id=?").bind(documentId,q.request_id,q.customer_id).first<{r2_key:string;size_bytes:number}>();
 const actual=saved?await c.env.BUCKET.get(saved.r2_key):null;
 if(!actual||actual.size!==bytes.length)return c.json({error:'No se confirmó la copia publicada.'},409);
 const actualHash=new Uint8Array(await crypto.subtle.digest('SHA-256',await actual.arrayBuffer())),inputHash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(!actualHash.every((v,i)=>v===inputHash[i]))return c.json({error:'Ya existe otra copia publicada de esta revisión.'},409);
 await c.env.DB.prepare("INSERT INTO notifications(id,user_id,user_type,type,title,message,is_read,created_at) SELECT ?,cu.id,'customer','system','Contrato disponible para firma',?,0,? FROM requests r JOIN customers cu ON cu.id=r.customer_id JOIN request_documents d ON d.request_id=r.id AND d.customer_id=cu.id WHERE r.id=? AND cu.id=? AND cu.is_active=1 AND d.id=? ON CONFLICT(id) DO NOTHING").bind('notice-'+documentId,'Tu contrato '+q.reference+' R'+q.revision+' está disponible en los documentos de la solicitud '+q.request_id+'. Revisa el contenido antes de firmar.',new Date().toISOString(),q.request_id,q.customer_id,documentId).run();
 const notice=await c.env.DB.prepare("SELECT id FROM notifications WHERE id=? AND user_id=? AND user_type='customer'").bind('notice-'+documentId,q.customer_id).first();
 if(!notice)return c.json({error:'PDF guardado, aviso no confirmado. Reintenta con la misma copia.'},409);
 return c.json({document_id:documentId,message:'Contrato publicado en los documentos privados del cliente. No equivale a firma ni confirmación de instalación.'});
});
