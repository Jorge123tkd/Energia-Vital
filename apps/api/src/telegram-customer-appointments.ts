/** Customer appointment requests in Cuba's local time. No automatic confirmation. */
import type {Env} from './types';
const cubaClock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Havana',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function localKey(date:Date):string{
 const p=Object.fromEntries(cubaClock.formatToParts(date).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute;
}
/** Exact boundaries of a local civil day, including DST changes at midnight. */
export function cubanDayBounds(date:string):{start:string;end:string}|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const base=Date.parse(date+'T00:00:00Z');if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,10)!==date)return null;
 const boundary=(utc:number,local:string)=>{
  let low=utc,high=utc+10*3600000;
  if(localKey(new Date(low)).slice(0,10)>=local||localKey(new Date(high)).slice(0,10)<local)throw Error('Fecha local fuera de rango');
  while(high-low>1){const mid=Math.floor((low+high)/2);if(localKey(new Date(mid)).slice(0,10)<local)low=mid;else high=mid;}
  return new Date(high).toISOString();
 };
 try{const next=base+86400000;return {start:boundary(base,date),end:boundary(next,new Date(next).toISOString().slice(0,10))};}catch{return null;}
}
export function cubanAppointmentTime(input:string):Date|null{
 if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(input))return null;
 const base=Date.parse(input.replace(' ','T')+':00Z');
 if(!Number.isFinite(base))return null;
 // Cuba uses UTC−4 and UTC−5. Reject ambiguous or nonexistent transition times.
 const matches=[4,5].map(h=>new Date(base+h*3600000)).filter(d=>localKey(d)===input);
 return matches.length===1?matches[0]:null;
}
/** Only aggregate day capacity and public candidate times, never other customers' details. */
export const APPOINTMENT_APPROVAL_NOTICE="La cita quedará pendiente de confirmación de los administradores de Bonaire. El calendario no refleja necesariamente reuniones u otros compromisos internos; no des por confirmada la visita hasta recibir su aprobación.";
export async function appointmentAvailability(env:Env,date:string,at=new Date()):Promise<string>{
 const bounds=cubanDayBounds(date);
 if(!bounds||Date.parse(bounds.end)<=at.getTime()||Date.parse(bounds.start)>at.getTime()+366*86400000)return 'Indica una fecha futura válida en hora de Cuba.';
 const [capacity,booked]=await Promise.all([
  env.DB.prepare("SELECT COUNT(*) AS active, COALESCE(SUM(CASE WHEN NOT EXISTS(SELECT 1 FROM brigade_work w WHERE w.brigade_id=b.id AND w.work_date=? AND w.status IN ('scheduled','pending_approval','completed')) THEN 1 ELSE 0 END),0) AS free FROM brigades b WHERE b.is_active=1").bind(date).first<{active:number;free:number}>(),
  env.DB.prepare("SELECT starts_at,ends_at FROM appointments WHERE status!='cancelled' AND starts_at<? AND ends_at>?").bind(bounds.end,bounds.start).all<{starts_at:string;ends_at:string}>()
 ]);
 if(!capacity||capacity.active===0)return 'No puedo confirmar capacidad de brigadas para ese día. El equipo deberá revisar la solicitud.';
 if(capacity.free===0)return 'La planificación de brigadas está ocupada ese día. Puedes consultar otra fecha; cualquier excepción requiere revisión del equipo.';
 const candidates:string[]=[];
 for(let minute=480;minute+60<=1080;minute+=30){
  const h=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  const start=cubanAppointmentTime(date+' '+h);if(!start||start<=at)continue;
  const end=start.getTime()+3600000;
  if(!(booked.results||[]).some(x=>start.getTime()<Date.parse(x.ends_at)&&end>Date.parse(x.starts_at)))candidates.push(h);
 }
 return candidates.length?'Horarios orientativos para '+date+' (Cuba): '+candidates.slice(0,6).join(', ')+'. Hay capacidad de brigadas según la planificación consultada. No es una reserva ni una asignación. '+APPOINTMENT_APPROVAL_NOTICE:'No encontré horarios libres de una hora entre las 08:00 y las 18:00. Consulta otra fecha.';
}
export async function ownAppointmentRequest(env:Env,customerId:string,requestId:string,chatId?:string|null){
 return env.DB.prepare("SELECT r.id,r.title FROM requests r JOIN customers c ON c.id=r.customer_id WHERE r.id=? AND c.id=? AND c.is_active=1 AND r.status NOT IN ('cancelled','completed')"+(chatId?" AND c.telegram_customer_chat_id=?":"")).bind(requestId,customerId,...(chatId?[chatId]:[])).first<{id:string;title:string}>();
}
/** Common write path. A stable ID is supplied by the confirmed conversation. */
export async function requestCustomerAppointment(env:Env,customerId:string,id:string,input:string,requestId?:string|null,chatId?:string|null):Promise<string>{
 const match=/^confirmar cita (\d{4}-\d{2}-\d{2} \d{2}:\d{2})$/i.exec(input.trim());
 if(!match)return 'Para solicitar una visita de una hora, escribe «confirmar cita AAAA-MM-DD HH:mm» con la fecha y hora de Cuba. '+APPOINTMENT_APPROVAL_NOTICE;
 const starts=cubanAppointmentTime(match[1]);
 const owner="c.id=? AND c.is_active=1"+(chatId?" AND c.telegram_customer_chat_id=?":"");
 const actorArgs=chatId?[customerId,chatId]:[customerId];
 const prior=await env.DB.prepare("SELECT a.id FROM appointments a JOIN customers c ON c.id=a.customer_id WHERE a.id=? AND "+owner).bind(id,...actorArgs).first();
 if(prior)return 'Esta cita ya se solicitó. Referencia: '+id+'. Consulta «mis citas» para conocer el estado actualizado; la confirmación corresponde al personal autorizado desde el panel de administración.';
 const now=new Date();
 if(!starts||starts<=now||starts.getTime()>now.getTime()+366*86400000)return 'Introduce una fecha futura válida en hora de Cuba, dentro de los próximos 12 meses. Evita horas ambiguas del cambio de horario.';
 const ends=new Date(starts.getTime()+3600000);
 const link=requestId?await ownAppointmentRequest(env,customerId,requestId,chatId):null;
 if(requestId&&!link)return 'No encontré una solicitud activa con esa referencia en tu cuenta. Comprueba la referencia o solicita una cita sin vincular.';
 const result=await env.DB.prepare("INSERT INTO appointments(id,customer_id,service_id,request_id,title,starts_at,ends_at,status,notes,created_at,updated_at) "+
 "SELECT ?,c.id,NULL,"+(link?"r.id":"NULL")+","+(chatId?"'Visita solicitada por Telegram'":"'Visita solicitada por asistente web'")+",?,?,'pending',NULL,?,? FROM customers c "+(link?"JOIN requests r ON r.customer_id=c.id AND r.id=? AND r.status NOT IN ('cancelled','completed') ":"")+"WHERE "+owner+
 " AND NOT EXISTS(SELECT 1 FROM appointments WHERE status!='cancelled' AND starts_at<? AND ends_at>?) ON CONFLICT(id) DO NOTHING")
 .bind(id,starts.toISOString(),ends.toISOString(),now.toISOString(),now.toISOString(),...(link?[requestId]:[]),...actorArgs,ends.toISOString(),starts.toISOString()).run();
 if(!result.meta?.changes){
  const saved=await env.DB.prepare("SELECT a.id FROM appointments a JOIN customers c ON c.id=a.customer_id WHERE a.id=? AND "+owner).bind(id,...actorArgs).first();
  return saved?'Esta cita ya se solicitó. Referencia: '+id+'. Consulta «mis citas» para conocer el estado actualizado; la confirmación corresponde al personal autorizado desde el panel de administración.':'No se pudo registrar la solicitud para ese horario. Una cita pendiente o confirmada bloquea ese intervalo hasta que se cancele. Comprueba tu cuenta o elige otro horario.';
 }
 return 'Cita solicitada para '+match[1]+' (hora de Cuba). Pendiente de aprobación; no es una visita confirmada. Referencia: '+id+'. '+APPOINTMENT_APPROVAL_NOTICE+(link?' Solicitud asociada: '+link.id+'.':'');
}
export async function requestTelegramAppointment(env:Env,customerId:string,chatId:string,updateId:string,input:string,requestId?:string|null):Promise<string>{
 return requestCustomerAppointment(env,customerId,'tg-cita-'+updateId,input,requestId,chatId);
}
export type AppointmentDraft={date?:string;time?:string;requestId?:string;id?:string};
export function appointmentDraftReply(d:AppointmentDraft):string{
 if(!d.date)return '¿Qué día quieres la visita? Puedes decir mañana o escribir la fecha (día/mes/año). '+APPOINTMENT_APPROVAL_NOTICE;
 if(!d.time)return '¿A qué hora de Cuba prefieres la visita? Por ejemplo, 10:00. '+APPOINTMENT_APPROVAL_NOTICE;
 return 'Horario propuesto para visita de una hora: '+d.date+' a las '+d.time+' (hora de Cuba).'+(d.requestId?' Solicitud asociada: '+d.requestId+'.':'')+' Escribe «enviar solicitud de cita» para solicitarla. Puedes indicar otra fecha u hora. '+APPOINTMENT_APPROVAL_NOTICE;
}
export function advanceAppointmentDraft(input:string,prior:AppointmentDraft|null,at=new Date()):{draft:AppointmentDraft|null;reply:string;submit?:string}|null{
 const text=input.trim().replace(/^enviar solicitud de cita(?=\s|$)/i,'confirmar cita'),m=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const start=/^(?:solicitar cita|pedir cita|reservar cita|agendar cita|confirmar cita|quiero (?:una )?cita|(?:quiero|quisiera|necesito) (?:reservar|pedir|solicitar|agendar|programar|hacer) (?:una )?cita|quiero una visita tecnica)(?:\s|$)/.test(m);
 const association=/^(?:solicitar cita para solicitud|vincular cita a solicitud)\s+([A-Za-z0-9_-]{1,128})$/i.exec(text);
 if(association){const d={...prior,requestId:association[1]};return {draft:d,reply:appointmentDraftReply(d)};}
 if(prior&&/^(?:cita sin vincular|sin vincular solicitud)$/.test(m)){const d={...prior};delete d.requestId;return {draft:d,reply:appointmentDraftReply(d)};}
 if(prior&&/^(?:continuar|retomar) cita$/.test(m))return {draft:prior,reply:appointmentDraftReply(prior)};
 if(!prior&&!start)return null;
 if(/^(?:cancelar cita|cancelar borrador de cita)$/.test(m))return {draft:null,reply:'Borrador de cita cancelado. No se registró ninguna visita.'};
 if(/[¿?]/.test(text))return null;
 if(prior&&!start&&!/^(?:hoy|manana|pasado manana|(?:el )?\d|a las|cambiar (?:fecha|hora))/.test(m))return null;
 const d={...prior};
 const iso=/\b(\d{4}-\d{2}-\d{2})\b/.exec(m),slash=/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(m);
 const relative=/\b(pasado manana|manana|hoy)\b/.exec(m);
 if(iso)d.date=iso[1];
 else if(slash)d.date=slash[3]+'-'+slash[2].padStart(2,'0')+'-'+slash[1].padStart(2,'0');
 else if(relative){const offset=relative[1]==='hoy'?0:relative[1]==='manana'?1:2;d.date=new Date(Date.parse(localKey(at).slice(0,10)+'T12:00:00Z')+offset*86400000).toISOString().slice(0,10);}
 const withoutDate=m.replace(iso?.[0]||slash?.[0]||'__no_date__','');
 const hour=/(?:\ba las\s+|\b)(\d{1,2}):(\d{2})(?:\s*(am|pm))?\b/.exec(withoutDate)||/\ba las\s+(\d{1,2})(?:\s*(am|pm))?\b/.exec(withoutDate)||/^\s*(\d{1,2})(?:\s*(am|pm))?\s*$/.exec(withoutDate);
 if(hour){let h=Number(hour[1]);const colon=hour[0].includes(':'),minute=colon?Number(hour[2]):0,meridiem=colon?hour[3]:hour[2];if(meridiem){if(h<1||h>12)return {draft:d,reply:'Indica una hora válida.'};h=h%12+(meridiem==='pm'?12:0);}
 if(h>23||minute>59)return {draft:d,reply:'Indica una hora válida.'};d.time=String(h).padStart(2,'0')+':'+String(minute).padStart(2,'0');}
 if(d.date&&d.time){const stamp=cubanAppointmentTime(d.date+' '+d.time);if(!stamp||stamp<=at||stamp.getTime()>at.getTime()+366*86400000){delete d.date;delete d.time;return {draft:d,reply:'La fecha u hora no es válida o no está en el futuro. Indica otro horario (hora de Cuba).'};}}
 if(/^confirmar cita(?:\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})?$/.test(m)&&d.date&&d.time)return {draft:d,reply:'',submit:d.date+' '+d.time};
 return {draft:d,reply:appointmentDraftReply(d)};
}
