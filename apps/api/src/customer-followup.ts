/** Read-only, customer-scoped operational progress shared by web and Telegram. */
import type {Env} from './types';
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function followupIntent(text:string):{reference:string|null}|null{
 const match=/^(?:seguimiento solicitud|seguimiento de solicitud|estado de mi instalaci[oó]n|estado de instalaci[oó]n|ver contrato|ver garant[ií]a|ver entrega|seguimiento|consultar seguimiento)\s+([A-Za-z0-9_-]{1,128})[?.!]?$/i.exec(text.trim());
 if(match)return {reference:match[1]};
 const m=normalize(text).replace(/[¿?¡!]/g,'').trim();
 if(/^(?:seguimiento|seguimiento de proyectos|seguimiento de mis proyectos|mis garantias|mi garantia|mis contratos|mi contrato|mis instalaciones|mi instalacion|mis entregas|estado de mi instalacion|como va mi instalacion|cuando me instalan|cuando vence mi garantia|como va mi proyecto|como va mi solicitud|estado de mi proyecto|estado de mi solicitud|cuando comienza mi instalacion|esta listo mi contrato|esta listo mi presupuesto)$/.test(m))return {reference:null};
 return null;
}
const requestLabels:Record<string,string>={pending:'Pendiente de revisión',quoted:'Presupuestada',approved:'Aprobada',scheduled:'Programada',in_progress:'En proceso',completed:'Completada',cancelled:'Cancelada',rejected:'Rechazada'};
export async function customerFollowup(env:Env,customerId:string,reference:string|null,chatId?:string|null):Promise<string>{
 const owner="c.id=? AND c.is_active=1"+(chatId?" AND c.telegram_customer_chat_id=?":"");
 const args=chatId?[customerId,chatId]:[customerId];
 if(!reference){
  const {results}=await env.DB.prepare("SELECT r.id,r.title,r.status FROM requests r JOIN customers c ON c.id=r.customer_id WHERE "+owner+" ORDER BY r.updated_at DESC,r.id LIMIT 8").bind(...args).all<{id:string;title:string;status:string}>();
  return results?.length?'Tus solicitudes recientes:\n\n'+results.map(r=>r.title.slice(0,180)+' · '+(requestLabels[r.status]||'Consultar con el equipo')+'\nReferencia: '+r.id).join('\n\n')+'\n\nEscribe «seguimiento solicitud REFERENCIA» para consultar presupuesto, contrato, planificación, entrega y garantía de una de ellas.':'Todavía no tienes solicitudes registradas en tu cuenta.';
 }
 const request=await env.DB.prepare("SELECT r.id,r.title,r.status FROM requests r JOIN customers c ON c.id=r.customer_id WHERE r.id=? AND "+owner).bind(reference,...args).first<{id:string;title:string;status:string}>();
 if(!request)return 'No encontré esa solicitud en tu cuenta. Escribe «seguimiento» para consultar tus referencias.';
 // Only issued quotes are visible. Prefer an accepted quote over a later unaccepted offer.
 // Never select internal notes, evidence, staff identities, costs or storage keys.
 const quote=await env.DB.prepare(
  "SELECT q.id,q.version_no,q.valid_until,d.decision,s.signed_on,o.reference AS work_reference,dl.delivered_on,dl.warranty_end,dl.warranty_terms "+
  "FROM commercial_quote_versions q JOIN requests r ON r.id=q.request_id JOIN customers c ON c.id=r.customer_id "+
  "JOIN notifications n ON n.id='quote-issued-'||q.id AND n.user_id=c.id AND n.user_type='customer' "+
  "LEFT JOIN commercial_quote_decisions d ON d.quote_id=q.id LEFT JOIN service_contract_signatures s ON s.quote_id=q.id "+
  "LEFT JOIN service_work_orders o ON o.quote_id=q.id LEFT JOIN service_deliveries dl ON dl.quote_id=q.id "+
  "WHERE r.id=? AND "+owner+" AND q.status='approved_internal' ORDER BY CASE WHEN d.decision='accept' THEN 0 ELSE 1 END,q.version_no DESC LIMIT 1"
 ).bind(reference,...args).first<{id:string;version_no:number;valid_until:string|null;decision:string|null;signed_on:string|null;work_reference:string|null;delivered_on:string|null;warranty_end:string|null;warranty_terms:string|null}>();
 const lines=[request.title.slice(0,180),'Referencia: '+request.id,'Estado: '+(requestLabels[request.status]||'Consultar con el equipo')];
 const {results:replies}=await env.DB.prepare("SELECT n.message,n.created_at FROM notifications n JOIN customers c ON c.id=n.user_id WHERE n.user_type='customer' AND n.type='request_reply' AND "+owner+" AND json_extract(CASE WHEN json_valid(n.data) THEN n.data ELSE '{}' END,'$.request_id')=? ORDER BY n.created_at DESC,n.id DESC LIMIT 2").bind(...args,reference).all<{message:string;created_at:string}>();
 if(replies?.length)lines.push('Últimas respuestas del equipo:',...replies.map(n=>n.created_at.slice(0,10)+' · '+n.message.slice(0,450)));
 if(request.status==='cancelled'){lines.push('La solicitud figura cancelada. Para cualquier revisión o reapertura, habla con un gestor.');return lines.join('\n');}
 if(!quote){lines.push('Presupuesto: no consta una cotización emitida a tu cuenta.');return lines.join('\n');}
 lines.push('Presupuesto: versión '+quote.version_no+' emitida'+(quote.decision==='accept'?' y aceptada.':quote.decision==='reject'?' y rechazada.':'. Sin aceptación registrada.')+(quote.valid_until?' Vigencia indicada: '+quote.valid_until+'.':''));
 if(quote.decision!=='accept'){lines.push('Consulta «Mis cotizaciones» para revisar la oferta. No implica contrato ni instalación confirmados.');return lines.join('\n');}
 lines.push('Contrato: '+(quote.signed_on?'firma registrada y revisada, fecha '+quote.signed_on+'.':'no consta evidencia firmada y revisada.'));
 if(quote.work_reference){
  lines.push('Orden de trabajo: autorizada.');
  const {results}=await env.DB.prepare("SELECT w.work_date,w.status FROM service_work_assignments a JOIN brigade_work w ON w.id=a.work_id JOIN commercial_quote_versions q ON q.id=a.quote_id JOIN requests r ON r.id=q.request_id JOIN customers c ON c.id=r.customer_id WHERE a.quote_id=? AND r.id=? AND "+owner+" AND w.status IN ('scheduled','pending_approval','completed') ORDER BY w.work_date DESC LIMIT 5").bind(quote.id,reference,...args).all<{work_date:string;status:string}>();
  const labels:Record<string,string>={scheduled:'programada por el equipo',pending_approval:'pendiente de aprobación',completed:'trabajo registrado como completado'};
  lines.push(...(results?.length?results.map(w=>'Planificación: '+w.work_date+' · '+labels[w.status]+'.'):['Planificación: aún no consta una asignación registrada.']));
 }else lines.push('Orden de trabajo: aún no consta una autorización registrada.');
 if(quote.delivered_on){
  lines.push('Entrega: registrada el '+quote.delivered_on+'.','Garantía: '+(quote.warranty_end?'fecha de fin registrada '+quote.warranty_end+'.':'sin fecha de fin registrada; consulta las condiciones.'));
  if(quote.warranty_terms)lines.push('Condiciones registradas: '+quote.warranty_terms.slice(0,650));
  lines.push('La cobertura de una incidencia requiere revisión de las condiciones aplicables por el equipo.');
 }else lines.push('Entrega: todavía no consta un acta registrada.','Garantía: pendiente de verificar en la documentación de entrega.');
 return lines.join('\n');
}
