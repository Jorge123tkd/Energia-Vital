/** Shared preliminary service interview. No electrical work or external actions. */
export type DiagnosticDraft={kind:'repair'|'maintenance';equipment?:string;model?:string;detail?:string;stage:'equipment'|'model'|'detail'|'review'};
export type DiagnosticStep={draft:DiagnosticDraft|null;reply:string};
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const clean=(s:string)=>s.trim().replace(/\s+/g,' ').slice(0,300);
export function electricalSafetyReply(text:string):string|null{
 const m=norm(text);
 if(/\b(?:humo|olor a quemado|chispas|incendio|fuego|descarga electrica|bateria hinchada|bateria inflada|cables derretidos)\b/.test(m)&&!/\b(?:sin humo|no hay humo|sin chispas|no hay chispas)\b/.test(m))
 return 'Por seguridad, no manipules el equipo ni abras sus cubiertas. Aléjate de humo, chispas o partes calientes. Si existe fuego, riesgo inmediato o una persona lesionada, llama a los servicios de emergencia. Solo desconecta desde un punto seguro si puedes hacerlo sin exponerte; los paneles pueden seguir energizados. Necesitamos revisión de un técnico antes de volver a utilizar el sistema.';
 return null;
}
export function diagnosticStart(text:string):DiagnosticDraft['kind']|null{
 const m=norm(text);
 if(/^(?:diagnosticar averia|diagnostico de averia|diagnosticar falla|diagnostico tecnico)$/.test(m))return 'repair';
 if(/^(?:planificar mantenimiento|diagnostico de mantenimiento|evaluar mantenimiento)$/.test(m))return 'maintenance';
 return null;
}
export function diagnosticSummary(d:DiagnosticDraft):string{
 return (d.kind==='repair'?'Evaluación de avería':'Mantenimiento preventivo')+
 '\nEquipo o sistema: '+(d.equipment||'Por definir')+'\nMarca y modelo: '+(d.model||'Por definir')+
 '\n'+(d.kind==='repair'?'Síntoma observado: ':'Última revisión y necesidad: ')+(d.detail||'Por definir');
}
function next(d:DiagnosticDraft):DiagnosticStep{
 if(!d.equipment)return {draft:{...d,stage:'equipment'},reply:'¿Qué equipo necesita atención? Por ejemplo: inversor, batería, paneles o sistema fotovoltaico completo.'};
 if(!d.model)return {draft:{...d,stage:'model'},reply:'¿Cuál es la marca y modelo? Si no los conoces, escribe «no sé». No hace falta abrir el equipo.'};
 if(!d.detail)return {draft:{...d,stage:'detail'},reply:d.kind==='repair'?'¿Qué síntoma presenta o qué código de error muestra la pantalla? Describe lo que observas sin desmontar el equipo.':'¿Cuándo fue la última revisión y qué mantenimiento necesitas? Si no sabes la fecha, puedes indicarlo.'};
 return {draft:{...d,stage:'review'},reply:'Resumen de orientación técnica:\n\n'+diagnosticSummary(d)+'\n\nNo es un diagnóstico definitivo ni una orden de trabajo. Para enviar estos datos al equipo comercial escribe «registrar diagnóstico». Para corregir, escribe «corregir equipo: ...», «corregir modelo: ...» o «corregir detalle: ...». Puedes cancelar con «cancelar diagnóstico».'};
}
export function advanceDiagnostic(text:string,prior:DiagnosticDraft|null):DiagnosticStep|null{
 const m=norm(text),start=diagnosticStart(text);
 if(start)return next(prior&&prior.kind===start?prior:{kind:start,stage:'equipment'});
 if(!prior)return null;
 if(/^(?:cancelar diagnostico|salir del diagnostico)$/.test(m))return {draft:null,reply:'Diagnóstico cancelado. No se ha registrado ninguna solicitud.'};
 if(/^(?:continuar diagnostico|retomar diagnostico)$/.test(m))return next(prior);
 if(/[¿?]/.test(text)||/^(?:como|que|cual|cuanto|puedo|pueden|cuando|donde)\b/.test(m))return {draft:prior,reply:'Para evitar una recomendación incorrecta necesito verificar los datos del equipo. '+next(prior).reply};
 const d={...prior};
 const correction=/^corregir (equipo|modelo|detalle)\s*:\s*(.+)$/i.exec(text);
 if(correction){
  const field=correction[1].toLowerCase()==='equipo'?'equipment':correction[1].toLowerCase()==='modelo'?'model':'detail';
  d[field]=clean(correction[2]);if(field==='equipment')delete d.model;
  return next(d);
 }
 if(d.stage==='review')return next(d);
 if(!text.trim()||text.length>300)return {draft:prior,reply:'Indica el dato en un máximo de 300 caracteres. '+next(prior).reply};
 const field=d.stage;
 d[field]=/^(?:no se|desconozco|por definir|no lo se)$/.test(m)&&field==='model'?'No identificado':clean(text);
 return next(d);
}
