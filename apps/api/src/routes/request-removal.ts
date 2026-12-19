import {Hono} from 'hono';
import {requireAdminAuth} from '../middleware';
import type {Env} from '../types';

export const removalRoutes=new Hono<{Bindings:Env; Variables:{user?:any}}>();
// The same expression is evaluated at preview, at confirmation and inside the batch.
// No client-supplied identifier is interpolated into the query text.
const ids=(table:string,filter='request_id=r.id',key='id')=>
 '(SELECT json_group_array(k) FROM (SELECT '+key+' AS k FROM '+table+' WHERE '+filter+' ORDER BY k))';
const appointments='appointment_id IN (SELECT id FROM appointments WHERE request_id=r.id)';
const snapshot=`SELECT json_object(
 'request',r.id,'updated',r.updated_at,'title',r.title,
 'hidden',(SELECT withdrawn_at FROM request_withdrawals WHERE request_id=r.id),
 'appointments',json(${ids('appointments',undefined,"json_array(id,updated_at)")}),
 'notes',json(${ids('appointments_notes',appointments)}),
 'slots',json(${ids('slot_locks',appointments,'slot_start')}),
 'images',json(${ids('request_images',undefined,'json_array(id,r2_key)')}),
 'documents',json(${ids('request_documents',undefined,'json_array(id,r2_key)')}),
 'activities',json(${ids('request_activities')}),
 'intake',(SELECT updated_at FROM request_intake WHERE request_id=r.id),
 'quotes',(SELECT COUNT(*) FROM commercial_quote_versions WHERE request_id=r.id),
 'finance',(SELECT COUNT(*) FROM request_financial_declarations WHERE request_id=r.id)
   +(SELECT COUNT(*) FROM request_payment_reports WHERE request_id=r.id),
 'work',(SELECT COUNT(*) FROM brigade_work WHERE request_id=r.id)
   +(SELECT COUNT(*) FROM service_followup_cases WHERE request_id=r.id),
 'projects',(SELECT COUNT(*) FROM warehouse_project_links WHERE request_id=r.id),
 'surveys',(SELECT COUNT(*) FROM residential_survey_versions WHERE request_id=r.id)
 ) AS value FROM requests r WHERE r.id=?`;
async function inspect(db:D1Database,id:string){
 const row=await db.prepare(snapshot).bind(id).first<{value:string}>();
 if(!row)return null;
 const v=JSON.parse(row.value);
 const groups:Record<string,number>={'Citas':v.appointments.length,'Notas de citas':v.notes.length,'Reservas de horario':v.slots.length,
  'Fotos':v.images.length,'Documentos':v.documents.length,'Actividades':v.activities.length,'Ficha inicial':v.intake?1:0};
 const locks:Record<string,number>={'Presupuestos':v.quotes,'Finanzas y pagos':v.finance,'Trabajos y seguimiento':v.work,'Proyectos vinculados':v.projects,'Levantamientos':v.surveys};
 const detail=(m:Record<string,number>)=>Object.entries(m).filter(([,n])=>n>0).map(([label,n])=>({label,n}));
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(row.value));
 const version=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 const locked=detail(locks);
 return {raw:row.value,plan:{title:v.title,version,hidden:v.hidden!==null,related:detail(groups),locked,
  allowRemove:!locked.length&&!v.appointments.length&&!v.activities.length&&!v.documents.length}};
}
export async function cleanRequestAssets(env:Env,receipt:string){
 const keys=await env.DB.prepare('SELECT storage_key FROM request_asset_cleanup WHERE receipt_id=? LIMIT 50').bind(receipt).all<{storage_key:string}>();
 for(const row of keys.results){
  const key=row.storage_key;
  const stillUsed=await env.DB.prepare('SELECT 1 FROM request_images WHERE r2_key=? UNION ALL SELECT 1 FROM request_documents WHERE r2_key=? LIMIT 1').bind(key,key).first();
  if(!stillUsed)await env.BUCKET.delete(key);
  await env.DB.prepare('DELETE FROM request_asset_cleanup WHERE receipt_id=? AND storage_key=?').bind(receipt,key).run();
 }
 return !!await env.DB.prepare('SELECT 1 FROM request_asset_cleanup WHERE receipt_id=?').bind(receipt).first();
}
removalRoutes.get('/requests/:id/removal',requireAdminAuth,async c=>{
 c.header('Cache-Control','private, no-store');
 const preview=await inspect(c.env.DB,c.req.param('id')||'');
 return preview?c.json(preview.plan):c.json({error:'Solicitud no encontrada.'},404);
});
removalRoutes.post('/requests/:id/removal',requireAdminAuth,async c=>{
 c.header('Cache-Control','private, no-store');
 const db=c.env.DB,id=c.req.param('id')||'',actor=c.get('user').user_id;
 const body=await c.req.json().catch(()=>null);
 if(!body||!['hide','restore','remove','cascade'].includes(body.scope)||typeof body.version!=='string'||body.confirm!==true)return c.json({error:'Confirma el alcance de la operación.'},400);
 const preview=await inspect(db,id);
 if(!preview)return c.json({error:'Solicitud no encontrada.'},404);
 const {raw,plan}=preview,scope=body.scope;
 if(plan.version!==body.version||plan.hidden!==(scope==='restore'))return c.json({error:'La solicitud cambió. Vuelve a revisar los datos.'},409);
 if(scope==='remove'&&!plan.allowRemove||scope==='cascade'&&plan.locked.length)return c.json({error:'Hay historial protegido o vínculos adicionales. Revisa la opción Retirar.'},409);
 const receipt=crypto.randomUUID(),now=new Date().toISOString();
 const batch=[db.prepare(`INSERT INTO request_removal_receipts(id,request_id,actor,scope,verified,created_at)
  VALUES (?,?,?,?,CASE WHEN (${snapshot})=? THEN 1 ELSE 0 END,?)`).bind(receipt,id,actor,scope,id,raw,now)];
 const step=(sql:string)=>batch.push(db.prepare(sql).bind(id));
 if(scope==='hide')batch.push(db.prepare('INSERT INTO request_withdrawals VALUES (?,?,?)').bind(id,actor,now));
 else if(scope==='restore')step('DELETE FROM request_withdrawals WHERE request_id=?');
 else{
  batch.push(db.prepare('INSERT INTO request_asset_cleanup SELECT ?,r2_key FROM request_images WHERE request_id=? UNION SELECT ?,r2_key FROM request_documents WHERE request_id=?').bind(receipt,id,receipt,id));
  if(scope==='cascade'){
   step('DELETE FROM slot_locks WHERE appointment_id IN (SELECT id FROM appointments WHERE request_id=?)');
   step('DELETE FROM appointments_notes WHERE appointment_id IN (SELECT id FROM appointments WHERE request_id=?)');
   step('DELETE FROM appointments WHERE request_id=?');
   step('DELETE FROM request_documents WHERE request_id=?');
   step('DELETE FROM request_activities WHERE request_id=?');
  }
  step('DELETE FROM request_images WHERE request_id=?');
  step('DELETE FROM request_intake WHERE request_id=?');
  step('DELETE FROM requests WHERE id=?');
 }
 batch.push(db.prepare("INSERT INTO audit_logs (id,admin_user_id,action,entity_type,entity_id,details,created_at) VALUES (?,?,?,'request',?,?,?)")
  .bind(receipt,actor,'request_'+scope,id,JSON.stringify(plan.related),now));
 try{await db.batch(batch)}catch{return c.json({error:'No se aplicó la operación. Revisa los vínculos y vuelve a confirmar.'},409)}
 const pending=scope==='remove'||scope==='cascade'?await cleanRequestAssets(c.env,receipt).catch(()=>true):false;
 return c.json({id,scope,pending});
});
export async function retryRequestAssets(env:Env){
 const item=await env.DB.prepare('SELECT receipt_id FROM request_asset_cleanup LIMIT 1').first<{receipt_id:string}>();
 if(item)await cleanRequestAssets(env,item.receipt_id);
}
