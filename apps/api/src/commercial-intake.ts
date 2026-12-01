/** Explicit commercial intake. One draft per conversation; no side effects here.
 * The caller persists the draft and performs authenticated registration atomically. */
import {parseRequestIntake} from './request-intake';
export type CommercialDraft = {
 id:string; stage:'kind'|'company'|'need'|'location'|'payment'|'budget'|'review'|'submitted';
 kind?:string; company?:string; need?:string; location?:string; payment?:string; budget?:string; contact?:string; currency?:string; natural?:boolean; contactMode?:'choice'|'account'|'name'|'phone'; guestSubmitted?:boolean;
};
export type CommercialStep = {draft:CommercialDraft|null; reply:string; submit?:true};
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const kinds:Record<string,string>={'privada':'empresa_privada','privado':'empresa_privada','mipyme':'mipyme','empresa estatal':'estatal','estatal':'estatal','negocio privado':'empresa_privada','empresa privada':'empresa_privada','tcp':'tcp','cooperativa':'cooperativa','residencial':'persona','vivienda':'persona','proveedor':'otro','alianza':'otro','otro':'otro'};
const labels:Record<string,string>={mipyme:'Privado',estatal:'Estatal',empresa_privada:'Privado',tcp:'Privado',cooperativa:'Privado',persona:'Residencial',otro:'Proveedor / alianza comercial'};
export const startCommercialIntake=(s:string)=>/^(?:registrar (?:una )?solicitud comercial|crear (?:un )?expediente comercial|iniciar solicitud empresarial|registrar proyecto empresarial)[.!]*$/.test(norm(s));
const optional=(s:string)=>/^(?:no se|por definir|pendiente|omitir|no disponible|aun no|todavia no|no lo se|no lo tengo definido|aun no lo sabemos|todavia no sabemos|no tengo presupuesto definido)$/.test(norm(s));
export function commercialSummary(d:CommercialDraft):string{
 return ['Tipo: '+labels[d.kind||'otro'],'Entidad o titular: '+d.company,...(d.contact?['Persona de contacto: '+d.contact]:[]),'Necesidad: '+d.need,'Ubicación: '+d.location,'Forma de pago: '+(d.payment||'Por definir'),...(d.currency?['Moneda de pago: '+d.currency]:[]),'Presupuesto disponible USD: '+(d.budget||'Por definir')].join('\n');
}

// Natural enterprise intake: explicit menu or a clear commercial intention,
// never a generic question. Use existing DB categories for compatibility.
const naturalMenu=/^(?:atencion residencial|atencion estatal|atencion privada|empresas? y negocios|empresas?|negocios?|atencion a empresas|proyecto empresarial|servicios para empresas|proveedores y alianzas|proveedores?|alianzas|alianza comercial|ser proveedor|quiero ser proveedor|distribuidor|distribucion en cuba|colaboracion comercial|solicitar servicio|quiero solicitar servicio|pedir servicio|registrar solicitud)$/;
export function naturalCommercialStart(text:string):boolean{
 const m=norm(text).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
 if(naturalMenu.test(m)||m==='necesito una reparacion'||/^(?:somos|soy) (?:una? )?(?:empresa(?: estatal| privada)?|mipyme|negocio privado|cooperativa)$/.test(m))return true;
 if(/[¿?]/.test(text)||/\b(?:saber|informacion|conocer|que venden|que ofrecen)\b/.test(m))return false;
 return (/\b(?:empresa|mipyme|negocio|tcp|cooperativa|entidad|fabricante|proveedor)\b/.test(m)&&/\b(?:necesit\w*|queremos|solicitar|cotiz\w*|respaldo|proyecto|mantenimiento|reparacion|suministro|alianza)\b/.test(m))||(/\b(?:vivienda|casa|apartamento)\b/.test(m)&&/\b(?:contratar|solicitar|cotiz\w*|presupuesto)\b/.test(m));
}
const prompt:Record<string,string>={
 kind:'¿Es para una vivienda, una empresa estatal o un negocio privado? También atendemos proveedores y alianzas.',
 company:'¿Cómo se llama la entidad o titular? Puedes indicar también la persona de contacto.',
 need:'¿Qué necesitas resolver? Podemos ayudarte con respaldo solar, suministro de equipos, instalación, mantenimiento o reparación. Cuéntame qué necesitas y en qué municipio sería el trabajo.',
 location:'¿En qué municipio, provincia o país sería el trabajo?',
 payment:'¿Cómo prevén pagar? Transferencia, efectivo u otra forma. Si aún no lo saben, escribe «por definir».',
 budget:'¿Qué presupuesto aproximado tienen disponible en USD? Puedes escribir «por definir». No pedimos anticipo.'
};
export function commercialDraftActions(d:CommercialDraft|null|undefined):string[]{
 if(!d||d.stage==='submitted')return [];
 if(d.stage==='review')return ['Confirmar solicitud comercial','Cancelar borrador'];
 if(d.stage==='kind')return ['Residencial','Estatal','Privado','Proveedor'];
 if(d.stage==='payment')return ['Transferencia','Efectivo','Por definir'];
 if(d.stage==='budget')return ['Por definir'];
 return [];
}
/** Shared factual answers: no prices, dates, payments or contract terms invented. */
export function commercialQuestionReply(text:string):string|null{
 const m=norm(text).replace(/[¿?¡!]/g,'').trim();
 const question=/[¿?]/.test(text)||/^(?:como|cuando|cuanto|cuanta|cual|cuales|que|donde|por que|para que|puedo|pueden|hay que|tengo que|es necesario|aceptan|hace falta|necesito pagar)\b/.test(m);
 if(!question)return null;
 if(/\b(?:anticipo|adelanto|deposito|pagar ahora|pagar por adelantado)\b/.test(m))return 'Para registrar y evaluar tu solicitud no necesitas pagar un anticipo. Las condiciones de pago se acuerdan posteriormente con el equipo, según la oferta y el contrato.';
 if(/\b(?:forma de pago|formas de pago|metodo de pago|efectivo|transferencia|cheque)\b/.test(m)&&!/\b(?:precio|cuesta|cambio|tasa)\b/.test(m))return 'Puedes indicar la forma de pago que tienes prevista, como efectivo o transferencia, y la moneda si la conoces. El equipo confirmará las condiciones aplicables. Si todavía no sabes, responde «por definir».';
 if(/\b(?:presupuesto)\b/.test(m)&&/\b(?:por que|para que|sin|no tengo|obligatorio|necesario|definir|hace falta|tengo que)\b/.test(m))return 'El presupuesto disponible en USD nos permite orientar la propuesta a tus posibilidades. Si aún no tienes un importe, indica «por definir». No es un compromiso de pago.';
 if(/\b(?:cita|visita)\b/.test(m)&&/\b(?:confirmada|confirmar|solicitar|agendar|cuando|aprobada|automatica)\b/.test(m))return 'Una solicitud comercial no confirma una visita. Puedes solicitar una cita por separado; el equipo debe revisar y aprobar el horario.';
 if(/\b(?:garantia|garantias)\b/.test(m))return 'La garantía depende del equipo, proveedor y servicio contratado. Debe quedar indicada en la oferta y documentación de entrega; no puedo confirmar un plazo sin esos datos.';
 if(/\b(?:cuenta|registrarme|registro)\b/.test(m)&&/\b(?:obligatorio|necesario|hace falta|tengo que|sin|puedo)\b/.test(m))return 'Puedes recibir orientación sin comprometerte a comprar. Una cuenta vinculada permite consultar tus solicitudes y documentos privados. En Telegram también puedes elegir dejar un contacto de WhatsApp al confirmar la solicitud.';
 return null;
}
function naturalNext(d:CommercialDraft):CommercialStep{
 for(const k of ['need','location','kind','company','payment','budget'] as const){
  if(d[k]===undefined){d.stage=k;return {draft:d,reply:prompt[k]};}
 }
 d.stage='review';return {draft:d,reply:'Estos son los datos que recogí:\n\n'+commercialSummary(d)+'\n\nEscribe «confirmar solicitud comercial» para enviarla al equipo o «corregir nombre: ...», «corregir ubicación: ...» o «cancelar borrador». No implica una cita ni un compromiso de pago.'};
}
function naturalKind(text:string):string|undefined{
 const m=norm(text);
 if(/\b(?:estatal|organismo estatal|institucion publica)\b/.test(m))return 'estatal';
 if(/\b(?:residencial|vivienda|casa particular|mi casa|mi apartamento|apartamento)\b/.test(m)||m==='casa')return 'persona';
 if(/\b(?:privad[ao]|mipyme|mi pyme|tcp|cooperativa)\b/.test(m))return 'empresa_privada';
 if(/\b(?:proveedor|fabricante|alianza)\b/.test(m))return 'otro';
 return undefined;
}
function labelled(text:string,key:string):string|undefined{
 const re=new RegExp('(?:^|[;,\\n]|\\.\\s+|\\b(?:y|la|el)\\s+)\\s*(?:'+key+')\\s*(?:es\\s+|:|=)\\s*([^;\\n]+)','i');
 const m=re.exec(text);
 return m?.[1].split(/(?:,\s*|\.\s+)(?:(?:la |el )?(?:persona|contacto|ubicaci[oó]n|municipio|necesidad|presupuesto|forma de pago|moneda|tipo de cliente|entidad|empresa|pagamos|pago|tenemos|disponemos|somos|necesitamos|necesito|queremos|requerimos)\b)/i)[0].trim().replace(/\.$/,'');
}
export function resumeCommercialIntake(d:CommercialDraft):string{
 if(d.stage==='submitted')return 'Solicitud registrada. Referencia: '+d.id+(d.guestSubmitted?'. El equipo te contactará por WhatsApp.':'. Consulta «mis solicitudes».');
 if(d.natural)return naturalNext({...d}).reply;
 return d.stage==='review'?'Tu borrador sigue guardado:\n\n'+commercialSummary(d)+'\n\nEscribe «confirmar solicitud comercial» para enviarlo.':prompt[d.stage]||'Continúa con tu solicitud comercial.';
}
function advanceNatural(text:string,prior:CommercialDraft|null,id:string):CommercialStep{
 const m=norm(text),d:CommercialDraft=prior?{...prior}:{id,stage:'need',natural:true};
 if(/^(?:cancelar|cancelar borrador|cancelar solicitud comercial|no gracias)$/.test(m))return {draft:null,reply:'Borrador cancelado. No se registró ninguna solicitud.'};
 const question= commercialQuestionReply(text);
 if(question)return {draft:d,reply:question+'\n\nTu solicitud sigue guardada. '+resumeCommercialIntake(d)};
 if(/[¿?]/.test(text)||/^(?:como|cuando|cuanto|cual|que|donde|por que|para que|puedo|pueden|aceptan)\b/.test(m))return {draft:d,reply:'No tengo suficiente información confirmada para responder esa duda. Puedes consultarla con un gestor.\n\nTu solicitud sigue guardada. '+resumeCommercialIntake(d)};
 if(d.stage==='review'&&/^(?:confirmar solicitud comercial|confirmar solicitud|enviar solicitud)$/.test(m))return {draft:d,reply:'',submit:true};
 const menu=naturalMenu.test(m.replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim())||/^(?:somos|soy) (?:una? )?(?:empresa(?: estatal| privada)?|mipyme|negocio privado|cooperativa)$/.test(m);
 if(menu){const kind=naturalKind(text);if(kind&&d.kind&&kind!==d.kind)return {draft:d,reply:'Ya tienes una solicitud de tipo '+labels[d.kind]+'. Para cambiar de tipo escribe «corregir tipo: residencial/estatal/privado» o cancela el borrador.\n\n'+resumeCommercialIntake(d)};if(kind&&!d.kind)d.kind=kind;return naturalNext(d);}
 let value:string|undefined,matched=false;
 const assign=(k:'company'|'contact'|'need'|'location'|'payment',v:string|undefined,max:number,min=2)=>{
  if(v&&v.length>=min&&v.length<=max){d[k]=v;matched=true;}
 };
 const correction=/^corregir tipo\s*:\s*(.+)$/i.exec(text);
 if(correction){const kind=naturalKind(correction[1]);if(!kind)return {draft:d,reply:'Indica residencial, estatal, privado o proveedor.'};if(d.kind!==kind){d.kind=kind;delete d.company;delete d.contact;delete d.contactMode;}return naturalNext(d);}
 const explicitKind=naturalKind(text);
 if(explicitKind&&(d.kind===undefined||d.stage==='kind')){d.kind=explicitKind;matched=true;}
 assign('company',labelled(text,'(?:corregir\\s+)?(?:nombre(?: de la entidad)?|entidad|empresa)'),120,3);
 if(!d.company&&d.kind==='persona'){const named=/\b(?:me llamo|mi nombre es)\s+([^;,\n]+?)(?=\.\s|\s+y\s+(?:vivo|estoy|tengo|necesito|pago)|[;,\n]|$)/i.exec(text);if(named)assign('company',named[1].trim(),120,3);}
 if(!d.company){const named=/(?:empresa|mipyme|mi pyme|negocio|cooperativa|entidad|fabricante)\s+(?:llamad[ao]|denominad[ao])\s+([^;,\n]+?)(?=\.\s|[;,\n]|$)/i.exec(text);if(named)assign('company',named[1].trim(),120,3);}
 assign('contact',labelled(text,'(?:persona de contacto|contacto|representante)'),120);
 assign('location',labelled(text,'(?:corregir\\s+)?(?:ubicaci[oó]n|municipio|provincia|direcci[oó]n)'),250);
 assign('need',labelled(text,'(?:corregir\\s+)?(?:necesidad|servicio|proyecto)'),1800,3);
 assign('payment',labelled(text,'(?:corregir\\s+)?(?:forma de pago|pago)'),160);
 const currency=labelled(text,'(?:corregir\\s+)?moneda(?: de pago)?')||(/\b(?:transferencia|efectivo|cheque)\s+(?:en\s+)?(USD|CUP|MLC|EUR)\b/i.exec(text)?.[1]);
 if(currency&&/^(USD|CUP|MLC|EUR)$/i.test(currency)){d.currency=currency.toUpperCase();matched=true;}
 const place=/(?:somos|estamos|trabajamos|radicamos|vivo|vivimos|estoy|resido)\s+(?:de|en)\s+([^,;\n]+?)(?=\s+y\s+(?:necesit|querem|pag|teng|dispong)|\.\s|[,;\n]|$)/i.exec(text);
 if(place&&!d.location)assign('location',place[1].trim(),250);
 const need=/(?:necesitamos|necesito|queremos|requerimos|quiero contratar|quiero instalar)\s+(.+?)(?=\s+y\s+(?:somos|estamos|trabajamos|vivo|vivimos|pago|pagamos|tengo|tenemos)|\.\s+|[;\n]|$)/i.exec(text);
 if(need){const candidate=need[1].trim();if(!d.need||candidate.length>d.need.length)assign('need',candidate,1800,3);}
 if(!d.need&&place){const prefix=text.slice(0,place.index).replace(/\s+y\s*$/i,'').trim();assign('need',prefix,1800,3);}
 if(d.payment===undefined&&/\b(?:transferencia|efectivo|cheque)\b/.test(m)){
  const pay=m.match(/\b(?:transferencia|efectivo|cheque)\b/);if(pay)assign('payment',pay[0],160);
 }
 value=labelled(text,'(?:corregir\\s+)?presupuesto(?: disponible)?');
 if(value){const amount=value.replace(/\s*USD$/i,'').trim(),parsed=parseRequestIntake({available_budget_usd:optional(amount)?'':amount,customer_type:d.kind});if(!parsed.error){d.budget=optional(amount)?'':amount;matched=true;}}
 // Un importe explícitamente en USD se entiende aunque no lleve etiqueta.
 if(d.budget===undefined&&!value){
  const plain=/^(\d{1,9}(?:[.,]\d{1,2})?)\s*USD$/i.exec(text)||/\b(?:tengo|tenemos|dispongo de|disponemos de|cuento con|contamos con|mi presupuesto es|presupuesto de)\s+(\d{1,9}(?:[.,]\d{1,2})?)\s*USD\b/i.exec(text);
  if(plain){d.budget=plain[1];matched=true;}
 }
 // A standalone answer to the requested field must not be lost merely because it also contains a currency or classification.
 if(d.stage==='budget'&&d.budget===undefined&&optional(text)){d.budget='';matched=true;}
 if(d.stage==='payment'&&d.payment===undefined&&optional(text)){d.payment='';matched=true;}
 if(!matched&&d.stage!=='review'){
  switch(d.stage){
   case 'need':if(text.length>=3&&text.length<=1800)d.need=text;break;
   case 'location':if(text.length>=2&&text.length<=250)d.location=text;break;
   case 'kind':if(explicitKind)d.kind=explicitKind;break;
   case 'company':if(text.length>=3&&text.length<=120)d.company=text;break;
   case 'payment':if(optional(text)||text.length<=160)d.payment=optional(text)?'':text;break;
   case 'budget':{
    const amount=optional(text)?'':text.replace(/\s*USD$/i,'').trim(),parsed=parseRequestIntake({available_budget_usd:amount,customer_type:d.kind,payment_method:d.payment});
    if(parsed.error)return {draft:d,reply:parsed.error+' Puedes indicar «por definir».'};d.budget=amount;break;
   }
  }
 }
 if(d.stage==='review'&&!matched)return {draft:d,reply:resumeCommercialIntake(d)};
 if(matched&&d.contactMode)delete d.contactMode;
 return naturalNext(d);
}

export function advanceCommercialIntake(message:string, prior:CommercialDraft|null, id:string):CommercialStep|null{
 const text=message.trim(),m=norm(text);
 if(prior&&/^(?:continuar solicitud|retomar solicitud)$/.test(m))return {draft:prior,reply:resumeCommercialIntake(prior)};
 if(prior?.natural&&prior.stage!=='submitted')return startCommercialIntake(text)?{draft:prior,reply:resumeCommercialIntake(prior)}:advanceNatural(text,prior,id);
 if((!prior||prior.stage==='submitted')&&naturalCommercialStart(text)&&!startCommercialIntake(text))return advanceNatural(text,null,id);
 if(startCommercialIntake(text)){
   if(prior&&prior.stage!=='submitted')return {draft:prior,reply:'Ya tienes un borrador en esta conversación. Continúa respondiendo la última pregunta o escribe «cancelar borrador» para comenzar nuevamente.'};
   return {draft:{id,stage:'kind'},reply:'Vamos a preparar una solicitud comercial. ¿Es para una vivienda, una empresa estatal o un negocio privado? Si representas a un proveedor o buscas una alianza, también puedes indicarlo. Todavía no se enviará nada.'};
 }
 if(!prior)return null;
 if(/^(?:continuar solicitud|retomar solicitud)$/.test(m))return {draft:prior,reply:resumeCommercialIntake(prior)};
 if(/^(?:cancelar borrador|cancelar solicitud comercial)$/.test(m)&&prior.stage!=='submitted')
   return {draft:null,reply:'Borrador cancelado. No se ha registrado ninguna solicitud.'};
 if(prior.stage==='submitted'){
   if(/^(?:confirmar solicitud comercial|confirmar solicitud|enviar solicitud)$/.test(m))return {draft:prior,reply:'Esta solicitud ya está registrada. Referencia: '+prior.id};
   return null;
 }
 // A question is not consent or a field value.
 const question=commercialQuestionReply(text);
 if(question)return {draft:prior,reply:question+'\n\n'+resumeCommercialIntake(prior)};
 if(/[¿?]/.test(text))return {draft:prior,reply:'Tu borrador sigue pendiente. Responde el dato solicitado o escribe «cancelar borrador». Puedes iniciar otro chat para una consulta diferente.'};
 const d={...prior};
 const invalid=(reply:string):CommercialStep=>({draft:prior,reply});
 switch(d.stage){
 case 'kind':{
  const kind=Object.prototype.hasOwnProperty.call(kinds,m)?kinds[m]:undefined;if(!kind)return invalid('Indica residencial, estatal, privado (mipyme, TCP o cooperativa), o proveedor/alianza.');
  d.kind=kind;d.stage='company';return {draft:d,reply:'¿Cuál es el nombre de la entidad o titular? Usaremos el contacto de tu cuenta registrada.'};
 }
 case 'company':
  if(text.length<3||text.length>120)return invalid('Escribe el nombre de la entidad o titular (3 a 120 caracteres).');
  d.company=text;d.stage='need';return {draft:d,reply:'Cuéntame qué necesitas: servicio, proyecto, suministro, distribución o asociación. Describe el alcance que conoces.'};
 case 'need':
  if(text.length<6||text.length>1800)return invalid('Describe la necesidad en 6 a 1800 caracteres.');
  d.need=text;d.stage='location';return {draft:d,reply:'¿En qué municipio, provincia o país se realizará el proyecto o colaboración?'};
 case 'location':
  if(text.length<2||text.length>250)return invalid('Indica la ubicación (máximo 250 caracteres).');
  d.location=text;d.stage='payment';return {draft:d,reply:'¿Cómo prevén pagar: transferencia, efectivo u otra modalidad? Si aún no lo saben, escribe «por definir».'};
 case 'payment':
  if(!optional(text)&&(!text||text.length>160))return invalid('Indica la forma de pago en un máximo de 160 caracteres, o «por definir».');
  d.payment=optional(text)?'':text;d.stage='budget';return {draft:d,reply:'¿Qué presupuesto tienen disponible aproximadamente en USD? Indica solo el importe (ej. 2500.50) o «por definir». No se necesita anticipo.'};
 case 'budget':{
  const amount=optional(text)?'':text;
  const parsed=parseRequestIntake({available_budget_usd:amount,customer_type:d.kind,payment_method:d.payment});
  if(parsed.error)return invalid(parsed.error+' Escribe un importe en USD o «por definir».');
  d.budget=amount;d.stage='review';return {draft:d,reply:'Revisa tu solicitud:\n\n'+commercialSummary(d)+'\n\nPara enviarla al equipo escribe exactamente «confirmar solicitud comercial». Para descartarla escribe «cancelar borrador». No implica aprobación, contrato, cita ni compromiso de pago.'};
 }
 case 'review':
  if(!/^(?:confirmar solicitud comercial|confirmar solicitud|enviar solicitud)$/.test(m))return invalid('Para enviar el resumen escribe «confirmar solicitud comercial». Para modificar los datos, cancela el borrador y vuelve a iniciarlo.');
  return {draft:d,reply:'',submit:true};
 }
 return null;
}

/** Recover old template-only threads, not arbitrary history. Never replay consent. */
export function recoverLegacyCommercialIntake(history:{role:string;content:string}[],message:string,id:string):CommercialStep|null{
 const last=history.at(-1);
 if(last?.role!=='assistant'||!(/^(?:Atención empresarial|Propuesta comercial) · Bonaire/.test(last.content)))return null;
 let anchor=-1;
 for(let i=0;i<history.length;i++)if(history[i].role==='user'&&naturalCommercialStart(history[i].content))anchor=i;
 if(anchor<0)return null;
 let draft:CommercialDraft|null=null;
 for(const item of [...history.slice(anchor),{role:'user',content:message}]){
  if(item.role!=='user')continue;
  const m=norm(item.content);
  if(/^(?:confirmar|enviar|cancelar|nuevo chat|borrar historial|mi cuenta|mis solicitudes|mis citas)\b/.test(m))continue;
  const step:CommercialStep|null=advanceCommercialIntake(item.content,draft,id);
  if(step&&!step.submit)draft=step.draft;
 }
 return draft?{draft,reply:resumeCommercialIntake(draft)}:null;
}
