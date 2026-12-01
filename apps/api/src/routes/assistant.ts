import { Hono } from 'hono';
import type { Env } from '../types';
import { businessProposalReply, businessServiceReply, detectIntent, generateResponse, loadAssistantContext, catalogSearchQuery, isOutOfScopeMessage, OUT_OF_SCOPE_REPLY } from '../assistant-engine';
import { advanceCommercialIntake, commercialDraftActions, commercialQuestionReply, resumeCommercialIntake, type CommercialStep, type CommercialDraft } from '../commercial-intake';
import { parseRequestIntake } from '../request-intake';
import { callAI } from '../assistant-ai';
import { getUser, requireCustomerAuth } from '../middleware';
import { issuedCustomerQuotes } from '../customer-quotes';
import {followupIntent,customerFollowup} from '../customer-followup';
import { humanWhatsAppReply } from '../telegram-human-contact';
import { classifyTelegramMessage } from '../telegram-conversation';
import { rateLimited } from '../rate-limit';
import {advanceDiagnostic,diagnosticStart,diagnosticSummary,electricalSafetyReply,type DiagnosticDraft} from '../service-diagnostics';
import { advanceSolarGuidance, solarTechnicalReply, resumeSolarGuidance, type SolarState } from '../solar-guidance';
import {advanceAppointmentDraft,appointmentDraftReply,appointmentAvailability,APPOINTMENT_APPROVAL_NOTICE,ownAppointmentRequest,requestCustomerAppointment,type AppointmentDraft} from '../telegram-customer-appointments';
import { getElToqueRates, formatExchangeReply } from '../exchange-rates';

export const assistantRoutes = new Hono<{ Bindings: Env; Variables: { user?: any } }>();
assistantRoutes.use('*', requireCustomerAuth);

assistantRoutes.get('/config', async c => {
  const { results } = await c.env.DB.prepare('SELECT key, value FROM assistant_config').all<{ key: string; value: string }>();
  return c.json({ config: Object.fromEntries((results || []).map(r => [r.key, r.value])) });
});


/** Historial privado: nunca devuelve chats de otro usuario ni sesiones de Telegram. */
assistantRoutes.get('/sessions', async c => {
  const userId = getUser(c)!.user_id;
  const page = Math.min(10000, Math.max(1, parseInt(c.req.query('page') || '1', 10) || 1));
  const pageSize = 50;
  const {results} = await c.env.DB.prepare(`
    SELECT s.id, s.created_at, s.updated_at, s.title,
      (SELECT substr(m.content,1,90) FROM assistant_messages m
        WHERE m.session_id=s.id AND m.role='user'
        ORDER BY m.created_at ASC, m.rowid ASC LIMIT 1) AS first_message,
      (SELECT count(*) FROM assistant_messages m WHERE m.session_id=s.id) AS message_count
    FROM assistant_sessions s
    WHERE s.customer_id=? AND s.channel='web'
    ORDER BY s.updated_at DESC, s.id DESC LIMIT ? OFFSET ?
  `).bind(userId,pageSize+1,(page-1)*pageSize).all();
  const list=results||[];
  return c.json({
    sessions:list.slice(0,pageSize).map((item:any)=>({
      ...item, title:item.title || item.first_message || 'Nueva conversación'
    })),
    page,has_more:list.length>pageSize
  });
});

assistantRoutes.post('/sessions', async c => {
  const userId=getUser(c)!.user_id,id=crypto.randomUUID(),now=new Date().toISOString();
  await c.env.DB.prepare(`INSERT INTO assistant_sessions
    (id,customer_id,channel,telegram_chat_id,context,status,created_at,updated_at,title)
    VALUES (?,?,'web',NULL,'{}','active',?,?,NULL)`).bind(id,userId,now,now).run();
  return c.json({session:{id,title:'Nueva conversación',created_at:now,updated_at:now,message_count:0}},201);
});

assistantRoutes.patch('/session/:id', async c => {
  const id=c.req.param('id'),userId=getUser(c)!.user_id;
  const body=await c.req.json<any>().catch(()=>null);
  if(!body || typeof body.title!=='string' || body.title.trim().length<2 || body.title.trim().length>90)
    return c.json({error:'El nombre debe tener entre 2 y 90 caracteres.'},400);
  const result=await c.env.DB.prepare(`UPDATE assistant_sessions SET title=?,updated_at=?
    WHERE id=? AND customer_id=? AND channel='web'`)
    .bind(body.title.trim(),new Date().toISOString(),id,userId).run();
  return result.meta?.changes?c.json({message:'Conversación renombrada.'}):c.notFound();
});

assistantRoutes.delete('/session/:id', async c => {
  const id=c.req.param('id'),userId=getUser(c)!.user_id;
  const result=await c.env.DB.prepare(`DELETE FROM assistant_sessions
    WHERE id=? AND customer_id=? AND channel='web'`).bind(id,userId).run();
  return result.meta?.changes?c.json({message:'Conversación eliminada.'}):c.notFound();
});

assistantRoutes.post('/message', async c => {
  if (await rateLimited(c.env, c.req.raw, 'assistant', 30, 600)) return c.json({ error: 'Se alcanzó el límite temporal de mensajes' }, 429);
  const user = getUser(c)!;
  const body = await c.req.json<any>().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 4000) return c.json({ error: 'El mensaje debe tener entre 1 y 4000 caracteres' }, 400);
  const sessionId = typeof body?.session_id === 'string' && /^[\w-]{8,80}$/.test(body.session_id) ? body.session_id : crypto.randomUUID();
  const now = new Date().toISOString();
  const messageId = crypto.randomUUID();
  const intent = detectIntent(message);
  const { DB } = c.env;
  try {
    const batch = await DB.batch([
      DB.prepare(`INSERT INTO assistant_sessions (id, customer_id, channel, telegram_chat_id, context, status, created_at, updated_at)
        VALUES (?, ?, 'web', NULL, '{}', 'active', ?, ?)
        ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at
        WHERE assistant_sessions.customer_id = excluded.customer_id AND assistant_sessions.channel = 'web'`)
        .bind(sessionId, user.user_id, now, now),
      DB.prepare(`INSERT INTO assistant_messages (id, session_id, role, content, intent, created_at)
        SELECT ?, id, 'user', ?, ?, ? FROM assistant_sessions WHERE id = ? AND customer_id = ? AND channel = 'web'`)
        .bind(messageId, message, intent, now, sessionId, user.user_id),
    ]);
    if (!batch[1].meta?.changes) return c.json({ error: 'Esta conversación pertenece a otra cuenta' }, 403);

    // Borrador comercial privado, con compare-and-swap para impedir confirmaciones paralelas.
    const stored = await DB.prepare("SELECT context FROM assistant_sessions WHERE id=? AND customer_id=? AND channel='web'")
      .bind(sessionId,user.user_id).first<{context:string}>();
    if(!stored)return c.json({error:'Conversación no disponible'},409);
    let privateContext:Record<string,any>={};
    try{const parsed=JSON.parse(stored.context||'{}');if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))privateContext=parsed;}catch{}
    const draft=(privateContext.commercial as CommercialDraft|undefined)||null;
    const solarState=(privateContext.solar as SolarState|undefined)||null;
    const diagnostic=(privateContext.diagnostic as DiagnosticDraft|undefined)||null;
    let diagnosticSeed:CommercialDraft|null=null;
    const appointment=(privateContext.appointment as AppointmentDraft|undefined)||null;
    const action=classifyTelegramMessage(message);
    const normalized=message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    let accountReply:string|null=null;
    const labels:Record<string,string>={pending:'Pendiente',quoted:'Presupuestada',approved:'Aprobada',scheduled:'Programada',completed:'Completada',cancelled:'Cancelada',confirmed:'Confirmada',in_progress:'En proceso'};
    const followup=followupIntent(message);
    if(followup&&!electricalSafetyReply(message))accountReply=await customerFollowup(c.env,user.user_id,followup.reference);
    else if(action==='customer-requests'||action==='customer-appointments'){
      const isRequests=action==='customer-requests';
      const {results}=await DB.prepare(isRequests
        ?"SELECT r.id,r.title,r.status,r.created_at AS date FROM requests r JOIN customers c ON c.id=r.customer_id WHERE c.id=? AND c.is_active=1 ORDER BY r.created_at DESC LIMIT 10"
        :"SELECT a.id,a.title,a.status,a.starts_at AS date FROM appointments a JOIN customers c ON c.id=a.customer_id WHERE c.id=? AND c.is_active=1 ORDER BY a.starts_at DESC LIMIT 10")
        .bind(user.user_id).all<{id:string;title:string;status:string;date:string}>();
      accountReply=results?.length?(isRequests?'Tus últimas solicitudes:':'Tus últimas citas:')+'\n\n'+results.map(x=>x.title+' · '+(labels[x.status]||x.status)+'\nReferencia: '+x.id).join('\n\n'):'Todavía no tienes registros en esta sección.';
    }else if(/^(?:mis cotizaciones|mis presupuestos|ver cotizaciones)$/.test(normalized)){
      const quotes=await issuedCustomerQuotes(c.env,user.user_id);
      accountReply=quotes.length?'Tus cotizaciones emitidas:\n\n'+quotes.slice(0,8).map(q=>q.title+'\nUSD '+(q.total_cents/100).toFixed(2)+' · Vigencia: '+q.valid_until+'\nReferencia: '+q.id).join('\n\n'):'Todavía no tienes cotizaciones emitidas.';
    }else if(action==='human'){
      const contact=await humanWhatsAppReply(DB);
      accountReply=contact.reply+(contact.buttons.length?'\n\n'+contact.buttons.map(b=>b.text+': '+b.url).join('\n'):'');
    }else if(action==='customer-account'){
      accountReply='Puedes gestionar tus datos y vincular Telegram en tu perfil: https://bnergiv.com/perfil';
    }
    const technical=intent==='currency_exchange'||isOutOfScopeMessage(message)?null:solarTechnicalReply(message);
    const safety=electricalSafetyReply(message);
    if(technical&&accountReply===null)accountReply=technical+(solarState?'\n\nTu estudio solar sigue guardado. '+resumeSolarGuidance(solarState):'');
    if(safety)accountReply=safety;
    const availability=/^(?:horarios disponibles|disponibilidad de citas|disponibilidad de brigadas)(?:\s+(?:el|para))?\s+(\d{4}-\d{2}-\d{2})$/.exec(normalized);
    if(availability&&!safety)accountReply=await appointmentAvailability(c.env,availability[1]);
    if(accountReply!==null){
      const replyId=crypto.randomUUID(),reply=accountReply+(draft&&draft.stage!=='submitted'?'\n\nTu borrador sigue guardado. Escribe «continuar solicitud» para retomarlo.':'');
      await DB.prepare("INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at) SELECT ?,id,'assistant',?,'service_request',?,? FROM assistant_sessions WHERE id=? AND customer_id=? AND channel='web'")
        .bind(replyId,reply,JSON.stringify({source:'account'}),now,sessionId,user.user_id).run();
      return c.json({session_id:sessionId,response:reply,source:'account',intent:'service_request',message_id:replyId,actions:solarState?[]:commercialDraftActions(draft)});
    }
    // Explicit association or date/time confirmation in the same chat.
    const association=/^(?:solicitar cita para solicitud|vincular cita a solicitud)\s+([A-Za-z0-9_-]{1,128})$/i.exec(message.trim());
    const appointmentCommand=/^enviar solicitud de cita\b|^(?:solicitar|pedir|reservar|agendar|confirmar|cancelar|continuar|retomar) cita\b|^vincular cita a solicitud\b|^cita sin vincular$|^sin vincular solicitud$|^(?:quiero|quisiera|necesito) (?:una cita|(?:reservar|pedir|solicitar|agendar|programar|hacer) (?:una )?cita)\b|^(?:quiero una|solicitar) visita tecnica$/.test(normalized);
    const appointmentInput=normalized==='solicitar visita tecnica'?'solicitar cita':message;
    const visit=action==='products'||action==='services'||action==='solar'||action==='request-service'||action==='business-services'||action==='business-partner'||action==='resume-request'||intent==='currency_exchange'||isOutOfScopeMessage(message)?null:
      (appointmentCommand||appointment&&!solarState&&action===null)?advanceAppointmentDraft(appointmentInput,appointment):null;
    if(!appointment&&['confirmar cita','enviar solicitud de cita'].includes(normalized)&&typeof privateContext.lastAppointmentReply==='string'&&visit){
      const replyId=crypto.randomUUID(),reply=privateContext.lastAppointmentReply+' Consulta «Mis citas» para conocer el estado actualizado. '+APPOINTMENT_APPROVAL_NOTICE;
      await DB.prepare("INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at) VALUES (?,?,'assistant',?,'appointment',?,?)").bind(replyId,sessionId,reply,JSON.stringify({source:'appointment'}),now).run();
      return c.json({session_id:sessionId,response:reply,source:'appointment',intent:'appointment',message_id:replyId,actions:[]});
    }
    if(visit||association){
      let reply=visit?.reply||'Indica el horario de tu visita.',next=visit?.draft??null;
      if(association&&!await ownAppointmentRequest(c.env,user.user_id,association[1])){
        next=appointment;reply='No encontré una solicitud activa con esa referencia en tu cuenta. Consulta «Mis solicitudes».';
      }else if(next){
        next={...next,id:appointment?.id||'web-cita-'+crypto.randomUUID()};
        if(visit?.submit){
          // Persist a stable identifier before the external write, so retries cannot duplicate it.
          if(!appointment?.id){
            privateContext.appointment=next;
            const reserved=await DB.prepare("UPDATE assistant_sessions SET context=?,updated_at=? WHERE id=? AND customer_id=? AND channel='web' AND context=?").bind(JSON.stringify(privateContext),now,sessionId,user.user_id,stored.context).run();
            if(!reserved.meta?.changes)return c.json({error:'La conversación cambió. Actualiza antes de confirmar.'},409);
            stored.context=JSON.stringify(privateContext);
          }
          reply=await requestCustomerAppointment(c.env,user.user_id,next.id!, 'confirmar cita '+visit.submit,next.requestId);
          if(/^(?:Cita solicitada|Esta cita ya se solicitó)/.test(reply)){privateContext.lastAppointmentReply=reply;next=null;}
        }else if(next.date&&!next.time)reply+='\n\n'+await appointmentAvailability(c.env,next.date);
      }
      if(next)privateContext.appointment=next;else delete privateContext.appointment;
      const result=await DB.prepare("UPDATE assistant_sessions SET context=?,updated_at=? WHERE id=? AND customer_id=? AND channel='web' AND context=?").bind(JSON.stringify(privateContext),now,sessionId,user.user_id,stored.context).run();
      if(!result.meta?.changes)return c.json({error:'La conversación cambió. Actualiza antes de continuar.'},409);
      const replyId=crypto.randomUUID();
      await DB.prepare("INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at) SELECT ?,id,'assistant',?,'appointment',?,? FROM assistant_sessions WHERE id=? AND customer_id=? AND channel='web'").bind(replyId,reply,JSON.stringify({source:'appointment'}),now,sessionId,user.user_id).run();
      return c.json({session_id:sessionId,response:reply,source:'appointment',intent:'appointment',message_id:replyId,actions:next?(next.date&&next.time?['Enviar solicitud de cita','Cancelar cita']:['Cancelar cita']):commercialDraftActions(draft)});
    }
    const diagnosticCommand=diagnosticStart(message)||/^(?:continuar|retomar|cancelar) diagnostico$/.test(normalized);
    const diagnosticHandoff=normalized==='registrar diagnostico';
    if(diagnosticHandoff){
      if(diagnostic?.stage==='review'&&(!draft||draft.stage==='submitted')&&!solarState)diagnosticSeed={id:crypto.randomUUID(),natural:true,stage:'location',need:diagnosticSummary(diagnostic)};
      else accountReply='Completa el diagnóstico y termina o cancela cualquier otro trámite activo antes de registrarlo.';
    }
    if(diagnosticCommand&&(solarState||draft&&draft.stage!=='submitted')&&normalized!=='cancelar diagnostico')accountReply='Hay otro trámite activo. Puedes terminarlo, cancelarlo o iniciar otro chat para el diagnóstico.';
    const diagnosticStep=accountReply===null&&!diagnosticHandoff&&intent!=='currency_exchange'&&!isOutOfScopeMessage(message)&&(diagnosticCommand||diagnostic&&action===null&&(!draft||draft.stage==='submitted')&&!solarState&&!/^(?:registrar solicitud comercial|solicitar cita|solicitar visita|confirmar solicitud|cancelar borrador|continuar solicitud)\b/.test(normalized))?advanceDiagnostic(message,diagnostic):null;
    if(accountReply!==null||diagnosticStep){
      const replyId=crypto.randomUUID(),reply=accountReply||diagnosticStep!.reply;
      if(diagnosticStep){
        if(diagnosticStep.draft)privateContext.diagnostic=diagnosticStep.draft;else delete privateContext.diagnostic;
        const result=await DB.prepare("UPDATE assistant_sessions SET context=?,updated_at=? WHERE id=? AND customer_id=? AND channel='web' AND context=?").bind(JSON.stringify(privateContext),now,sessionId,user.user_id,stored.context).run();
        if(!result.meta?.changes)return c.json({error:'La conversación cambió. Actualiza antes de continuar.'},409);
      }
      await DB.prepare("INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at) SELECT ?,id,'assistant',?,'service_request',?,? FROM assistant_sessions WHERE id=? AND customer_id=? AND channel='web'").bind(replyId,reply,JSON.stringify({source:'diagnostic'}),now,sessionId,user.user_id).run();
      const pending=diagnosticStep?diagnosticStep.draft:diagnostic;
      return c.json({session_id:sessionId,response:reply,source:'diagnostic',intent:'service_request',message_id:replyId,actions:pending?(pending.stage==='review'?['Registrar diagnóstico','Cancelar diagnóstico']:['Cancelar diagnóstico']):[]});
    }
    // Questions about currency or unrelated topics must not be stored as customer details.
    const policyAnswer=intent==='currency_exchange'||isOutOfScopeMessage(message)?null:commercialQuestionReply(message);
    const commercialSwitch=action==='request-service'||action==='business-services'||action==='business-partner'||action==='resume-request'||/^(?:registrar solicitud comercial|confirmar solicitud(?: comercial)?|enviar solicitud|cancelar borrador|corregir\b)/i.test(message);
    const resumeSolar=/^(?:continuar|retomar) (?:la )?asesoria solar$/.test(normalized);
    const step:CommercialStep|null=diagnosticSeed?advanceCommercialIntake('solicitar servicio',diagnosticSeed,diagnosticSeed.id):(solarState&&!commercialSwitch)||resumeSolar||intent==='currency_exchange'||isOutOfScopeMessage(message)||action==='products'||action==='services'||action==='solar'?null:
      policyAnswer?{draft,reply:policyAnswer+(draft&&draft.stage!=='submitted'?'\n\n'+resumeCommercialIntake(draft):'')}:
      advanceCommercialIntake(message,draft,crypto.randomUUID());
    if(step){
      let reply=step.reply;
      const writes:D1PreparedStatement[]=[];
      if(step.submit && step.draft){
        const d=step.draft;
        const intake=parseRequestIntake({customer_type:d.kind,available_budget_usd:d.budget,payment_method:d.payment,payment_currency:d.currency});
        if(intake.error||!intake.value)return c.json({error:'Revisa los datos del borrador'},400);
        const description='[Origen: asistente web]\nEntidad: '+d.company+'\nNecesidad: '+d.need+(d.contact?'\nPersona de contacto: '+d.contact:'');
        // INSERT condicional: solo el dueño con el borrador exacto puede registrar.
        writes.push(DB.prepare(`INSERT INTO requests
          (id,customer_id,type,request_category_id,title,description,status,priority,location,preferred_date,created_at,updated_at)
          SELECT ?,?,'consultation',NULL,?,?,'pending','medium',?,NULL,?,?
          WHERE EXISTS(SELECT 1 FROM assistant_sessions WHERE id=? AND customer_id=? AND channel='web' AND context=?)
          ON CONFLICT(id) DO NOTHING`)
          .bind(d.id,user.user_id,('Solicitud comercial: '+d.company).slice(0,180),description,d.location||'',now,now,sessionId,user.user_id,stored.context));
        writes.push(DB.prepare(`INSERT INTO request_intake
          (request_id,available_budget_usd_cents,payment_method,payment_currency,customer_type,created_at,updated_at)
          SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM requests WHERE id=? AND customer_id=?)
          ON CONFLICT(request_id) DO NOTHING`)
          .bind(d.id,intake.value.available_budget_usd_cents,intake.value.payment_method,intake.value.payment_currency,intake.value.customer_type,now,now,d.id,user.user_id));
        step.draft={...d,stage:'submitted'};
        reply='Solicitud comercial registrada. Referencia: '+d.id+'. Estado inicial: pendiente de revisión. Puedes consultarla en Mis solicitudes. No implica aceptación ni aprobación.';
      }
      if(commercialSwitch)delete privateContext.solar;
      if(diagnosticSeed)delete privateContext.diagnostic;
      if(step.draft)privateContext.commercial=step.draft;
      else delete privateContext.commercial;
      writes.push(DB.prepare("UPDATE assistant_sessions SET context=?,updated_at=? WHERE id=? AND customer_id=? AND channel='web' AND context=?")
        .bind(JSON.stringify(privateContext),now,sessionId,user.user_id,stored.context));
      const results=await DB.batch(writes);
      if(!results[results.length-1].meta?.changes)return c.json({error:'El borrador cambió. Actualiza la conversación y vuelve a intentarlo.'},409);
      const replyId=crypto.randomUUID();
      await DB.prepare(`INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at)
        SELECT ?,id,'assistant',?,'service_request',?,? FROM assistant_sessions WHERE id=? AND customer_id=? AND channel='web'`)
        .bind(replyId,reply,JSON.stringify({source:'commercial_intake'}),now,sessionId,user.user_id).run();
      return c.json({session_id:sessionId,response:reply,source:'commercial_intake',intent:'service_request',message_id:replyId,actions:commercialDraftActions(step.draft)});
    }

    // Propuestas comerciales antes del asesor solar/FAQ/IA, con historial privado del dueño.
    const { results: recentMessages } = await DB.prepare(`SELECT role, content FROM assistant_messages
      WHERE session_id = ? AND id != ? ORDER BY created_at DESC, rowid DESC LIMIT 10`)
      .bind(sessionId, messageId).all<{role:string;content:string}>();
    const history = (recentMessages || []).reverse();
    const commercial = solarState||resumeSolar||intent==='currency_exchange'||isOutOfScopeMessage(message)||action==='products'||action==='services'||action==='solar'?null:businessProposalReply(message, history);
    if (commercial) {
      const replyId = crypto.randomUUID();
      await DB.prepare(`INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at)
        VALUES (?,?,'assistant',?,'business_proposal',?,?)`)
        .bind(replyId,sessionId,commercial,JSON.stringify({source:'commercial'}),new Date().toISOString()).run();
      return c.json({session_id:sessionId,response:commercial,source:'commercial',intent:'business_proposal',message_id:replyId});
    }

    const enterprise = solarState||resumeSolar||intent==='currency_exchange'||isOutOfScopeMessage(message)||action==='products'||action==='services'||action==='solar'?null:businessServiceReply(message,history);
    if(enterprise){
      const replyId=crypto.randomUUID();
      await DB.prepare(`INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at)
        VALUES (?,?,'assistant',?,'service_request',?,?)`)
        .bind(replyId,sessionId,enterprise,JSON.stringify({source:'commercial_guidance'}),new Date().toISOString()).run();
      return c.json({session_id:sessionId,response:enterprise,source:'commercial_guidance',intent:'service_request',message_id:replyId});
    }

    // Respetar el alcance de Bonaire antes de IA y antes de una asesoría solar activa.
    // Nunca perder ni reiniciar el estado de una asesoría por una pregunta externa.
    if (isOutOfScopeMessage(message)) {
      const replyId=crypto.randomUUID();
      await DB.prepare(`INSERT INTO assistant_messages (id,session_id,role,content,intent,metadata,created_at)
        VALUES (?,?,'assistant',?,'general',?,?)`)
        .bind(replyId,sessionId,OUT_OF_SCOPE_REPLY,JSON.stringify({source:'scope'}),new Date().toISOString()).run();
      return c.json({session_id:sessionId,response:OUT_OF_SCOPE_REPLY,source:'scope',intent:'general',message_id:replyId});
    }

    // Responder consultas de moneda con elTOQUE en vivo (si existe token autorizado).
    // Nunca permitir que la IA invente tasas ni que el catálogo reemplace la pregunta.
    if (intent === 'currency_exchange') {
      const rates = await getElToqueRates(c.env.ELTOQUE_API_TOKEN);
      const reply = formatExchangeReply(rates)+(draft&&draft.stage!=='submitted'?'\n\n'+resumeCommercialIntake(draft):'');
      const replyId = crypto.randomUUID();
      const source = rates ? 'eltoque' : 'eltoque_unavailable';
      await DB.prepare(`INSERT INTO assistant_messages (id, session_id, role, content, intent, metadata, created_at)
        VALUES (?, ?, 'assistant', ?, 'currency_exchange', ?, ?)`)
        .bind(replyId, sessionId, reply, JSON.stringify({ source }), new Date().toISOString()).run();
      return c.json({session_id:sessionId,response:reply,source,intent,message_id:replyId});
    }

    // El asesoramiento guiado conserva el avance en D1 para esta conversación
    // y no depende de una respuesta probabilística del modelo de IA.
    const row = await DB.prepare('SELECT context FROM assistant_sessions WHERE id = ? AND customer_id = ?')
      .bind(sessionId, user.user_id).first<{ context: string }>();
    let sessionContext: Record<string, any> = {};
    try {
      const parsed = JSON.parse(row?.context || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) sessionContext = parsed;
    } catch { /* contexto anterior malformado; iniciar limpio */ }
    const guided = action==='products'||action==='services'?{handled:false}:advanceSolarGuidance(action==='solar'&&solarState?'continuar asesoría solar':message, sessionContext.solar as SolarState | undefined);
    if (guided.handled && 'reply' in guided) {
      if (guided.state) sessionContext.solar = guided.state;
      else delete sessionContext.solar;
      const replyId = crypto.randomUUID();
      await DB.batch([
        DB.prepare('UPDATE assistant_sessions SET context = ?, updated_at = ? WHERE id = ? AND customer_id = ?')
          .bind(JSON.stringify(sessionContext), new Date().toISOString(), sessionId, user.user_id),
        DB.prepare(`INSERT INTO assistant_messages (id, session_id, role, content, intent, metadata, created_at)
          VALUES (?, ?, 'assistant', ?, 'solar_advice', ?, ?)`)
          .bind(replyId, sessionId, guided.reply, JSON.stringify({ source: 'guided' }), new Date().toISOString()),
      ]);
      return c.json({ session_id: sessionId, response: guided.reply, source: 'guided', intent: 'solar_advice', message_id: replyId,actions:guided.state?[]:commercialDraftActions(draft) });
    }

    let context;
    try { context = await loadAssistantContext(DB,catalogSearchQuery(message,history)); }
    catch { context = { config: {}, faq: [], categories: [], products: [], services: [] }; }
    const fallback = generateResponse(message, context, history);
    // La IA no responde preguntas generales fuera de los servicios Bonaire,
    // incluso cuando se habilite un proveedor externo.
    const ai = ['general','product_inquiry','price_inquiry','service_request','repair','maintenance','appointment','complaint'].includes(fallback.intent)||fallback.source==='faq'
      ? {text:'',provider:'none' as const}
      : await callAI(c.env, context, history, message);
    const reply = ai.text || fallback.text;
    const source = ai.text ? 'ai' : fallback.source;
    const replyId = crypto.randomUUID();
    await DB.prepare(`INSERT INTO assistant_messages (id, session_id, role, content, intent, metadata, created_at)
      VALUES (?, ?, 'assistant', ?, ?, ?, ?)`)
      .bind(replyId, sessionId, reply, fallback.intent, JSON.stringify({ source }), new Date().toISOString()).run();
    return c.json({ session_id: sessionId, response: reply, source, intent: fallback.intent, message_id: replyId,actions:solarState?[]:commercialDraftActions(draft) });
  } catch (error) {
    console.error('Fallo del asistente', error);
    return c.json({ error: 'No se pudo procesar el mensaje' }, 500);
  }
});

assistantRoutes.get('/session/:id/messages', async c => {
  const user = getUser(c)!;
  const session = c.req.param('id');
  const existing = await c.env.DB.prepare("SELECT id,context FROM assistant_sessions WHERE id = ? AND customer_id = ? AND channel = 'web'")
    .bind(session, user.user_id).first<{id:string;context:string}>();
  if (!existing) return c.json({ error: 'Conversación no encontrada' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, role, content, intent, created_at FROM assistant_messages WHERE session_id = ? ORDER BY created_at')
    .bind(session).all();
  let actions:string[]=[];try{const parsed=JSON.parse(existing.context||'{}');actions=parsed.appointment?(parsed.appointment.date&&parsed.appointment.time?['Enviar solicitud de cita','Cancelar cita']:['Cancelar cita']):parsed.solar?[]:parsed.commercial&&parsed.commercial.stage!=='submitted'?commercialDraftActions(parsed.commercial):parsed.diagnostic?(parsed.diagnostic.stage==='review'?['Registrar diagnóstico','Cancelar diagnóstico']:['Cancelar diagnóstico']):[]}catch{}
  return c.json({ session_id: session, messages: results ?? [],actions });
});
