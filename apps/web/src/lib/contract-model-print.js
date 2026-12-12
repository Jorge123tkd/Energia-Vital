// All text and commercial data are escaped; only the existing trusted brand/CSS are HTML.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=v=>Number.isSafeInteger(Number(v))?(Number(v)/100).toFixed(2)+' USD':'—';
const para=v=>'<p class="terms">'+esc(v)+'</p>';
const field=(name,value)=>'<h3>'+esc(name)+'</h3>'+para(value);
const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const signatures=()=>'<div class="signatures"><div>EL PRESTADOR<br>Nombre: __________________<br>Cargo: __________________<br>Firma: __________________</div><div>EL CLIENTE<br>Nombre: __________________<br>Cargo: __________________<br>Firma: __________________</div></div>';
export function renderModelContract(model,draft,quote,approved,brand,css){
 const t=draft.terms;
 if(!model||model.id!==t.template_id||model.digest!==t.template_sha256||!Array.isArray(model.sections))throw Error('Versión contractual no confirmada.');
 const enterprise=model.id==='marco-empresarial-v1';
 if(!enterprise&&model.id!=='simplificado-v1')throw Error('Modelo desconocido.');
 const items=Array.isArray(quote.items)?quote.items:[];
 const heading=(n,title)=>'<h2>'+esc(n)+' · '+esc(title)+'</h2>';
 const detail=()=>table(['Concepto','Cantidad','Precio unitario','Importe'],items.map(i=>[i.description,i.quantity,usd(i.unit_price_usd_cents),usd(i.line_total_usd_cents)]))+table(['Concepto','Importe'],[['Subtotal',usd(quote.subtotal_cents)],['Impuestos',usd(quote.taxes_cents)],['Transporte',usd(quote.freight_cents)],['Descuento',usd(quote.discount_cents)],['TOTAL',usd(quote.total_cents)]]);
 const fill=x=>String(x).replace(/\{\{(coordinator_supplier|coordinator_customer|notices_supplier|notices_customer)\}\}/g,(_,k)=>String(t[k]||''));
 let content=model.sections.map(s=>{
  let body=s.paragraphs.map(x=>para(fill(x))).join('');
  if(enterprise){
   if(s.number===1)body+=field('Objeto y alcance particular',t.scope)+field('Equipos aportados por el cliente',t.equipment_customer);
   if(s.number===3)body+=field('Lugar y condiciones de ejecución',t.site)+field('Planificación acordada',t.schedule);
   if(s.number===4)body+=field('Condiciones particulares de pago (revisar coherencia con la cláusula 4)',t.payment);
   if(s.number===5)body+=field('Garantías de los equipos',t.guarantee_equipment)+field('Condiciones particulares de garantía',t.warranty);
   if(s.number===6)body+=field('Responsabilidades y seguridad acordadas',t.obligations)+field('Condiciones técnicas especiales',t.technical_conditions);
   if(s.number===13)body+=field('Condiciones particulares de cambios',t.changes);
   if(s.number===7)body+=field('Pruebas y entrega acordadas',t.delivery);
  }else{
   if(s.number===2)body+=field('Alcance y exclusiones',t.scope)+field('Equipos aportados por el cliente',t.equipment_customer)+detail();
   if(s.number===3)body+=field('Pago, anticipo y saldo según corresponda',t.payment)+field('Vigencia del presupuesto',quote.valid_until);
   if(s.number===4)body+=field('Inicio, duración y condiciones previas',t.schedule);
   if(s.number===5)body+=field('Obligaciones particulares',t.obligations)+field('Condiciones técnicas especiales',t.technical_conditions);
   if(s.number===6)body+=table(['Cobertura','Plazo y condiciones'],[['Instalación y montaje',t.guarantee_installation],['Revisión o reparación eléctrica',t.guarantee_service],['Equipos suministrados',t.guarantee_equipment],['Otras condiciones',t.warranty]]);
   if(s.number===7)body+=field('Condiciones acordadas',t.changes);
   if(s.number===8)body+=field('Pruebas y entrega',t.delivery);
   if(s.number===9)body+=field('Avisos al prestador',t.notices_supplier)+field('Avisos al cliente',t.notices_customer);
  }
  return heading(s.number,s.title)+body;
 }).join('');
 const annex=(n,name,body)=>'<section class="annex">'+heading('Anexo '+n,name)+para('Contrato n.º '+draft.reference)+body+signatures()+'</section>';
 const blank='________________________';
 const checks=labels=>table(['Comprobación','Sí','No','N/A'],labels.map(x=>[x,'□','□','□']));
 if(enterprise){
  content+=para('Y para que así conste, se suscribe este contrato en dos ejemplares a un solo tenor y a un mismo efecto legal. Lugar y fecha de firma: '+blank)+signatures();
  content+=annex(1,model.annexes[0],para('Este contrato ampara los servicios a los tipos de equipos relacionados, adquiridos o no a través de EL PRESTADOR.')+table(['N.º','Cantidad','Equipo o trabajo'],items.map((i,n)=>[n+1,i.quantity,i.description]))+field('Equipos aportados por el cliente',t.equipment_customer));
  content+=annex(2,model.annexes[1],table(['Ítem','Equipo(s) o sistema(s)','Ubicación','Planificación'],[[1,t.subject||quote.title,t.site,t.schedule]]));
  content+=annex(3,model.annexes[2],table(['Dato','Información'],[['Prestador y dirección legal',t.supplier],['MIPYME prestadora',t.supplier],['Cliente y domicilio legal',t.customer],['Dirección del cliente / instalación',t.site],['Objeto del contrato',t.subject],['Servicio solicitado',t.scope],['Tiempo de ejecución',t.schedule]])+para('Elaborada por (nombre, cargo y firma): '+blank));
  content+=annex(4,model.annexes[3],table(['N.º','Concepto','Importe'],[[1,'Materiales',usd(t.cost_materials)],[2,'Mano de obra',usd(t.cost_labor)],[3,'Combustible',usd(t.cost_fuel)],[4,'Otros gastos',usd(t.cost_other)],[5,'TOTAL',usd(quote.total_cents)]])+para('Desglose comercial de las partidas como soporte del presupuesto.')+detail());
  content+=annex(5,model.annexes[4],para('FORMULARIO SIN DILIGENCIAR. Completar únicamente al finalizar el servicio.')+table(['Dato','Información'],[['Emisor',''],['Número de contrato',draft.reference],['Descripción del servicio',''],['Información adicional',''],['Recomendaciones','']])+checks(['Se cumplió con los plazos establecidos','Se cumplió con el alcance previsto','Se cumplió con los requisitos establecidos en el contrato','Se cumplió con las especificaciones de calidad'])+para('Mediante el presente documento, se deja constancia que se ha recibido a satisfacción del servicio de '+blank+' brindados por el prestador el cual se corresponden al 100% del monto total de la orden de servicio suscrita y se cumple con las especificaciones técnicas requeridas al amparo del mencionado Contrato. Lugar y fecha: '+blank));
 }else{
  content+=para('Lugar y fecha de firma: '+blank)+signatures()+annex(1,model.annexes[0],para('FORMULARIO SIN DILIGENCIAR. Completar al finalizar la instalación.')+table(['Dato','Información'],[['Proyecto / instalación',t.subject],['Fecha de entrega',''],['Trabajos ejecutados',''],['Equipos entregados / números de serie',''],['Observaciones y pendientes',''],['Recomendaciones de uso','']])+checks(['Alcance y equipos conformes','Pruebas de funcionamiento realizadas','Protecciones y verificaciones acordadas','Instrucción al cliente realizada','Documentación y garantía entregadas'])+para('Resultado: conforme / conforme con observaciones / pendiente. Las observaciones no se consideran resueltas hasta documentar su atención.'));
 }
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>'+esc(model.title)+'</title><style>@page{size:A4;margin:15mm}*{box-sizing:border-box}body{font:10.5pt/1.45 system-ui,Arial,sans-serif;color:#172b29}h1{font-size:20pt;color:#124e48}h2{font-size:13pt;background:#124e48;color:white;padding:7px 10px;break-after:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}h3{font-size:11pt;color:#124e48;break-after:avoid}.terms{white-space:pre-wrap;overflow-wrap:anywhere}p{margin:5pt 0}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8pt 0}th,td{border:1px solid #cbdad6;padding:6px;overflow-wrap:anywhere;text-align:left}th{background:#e4efeb;print-color-adjust:exact}thead{display:table-header-group}tr{break-inside:avoid}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:30px 0;break-inside:avoid}.annex{break-before:page}.status{color:#124e48;font-weight:bold;font-size:11pt}'+css+'</style></head><body><header class="ev-doc-header">'+brand+'</header><h1>'+esc(model.title)+'</h1><p class="status">'+(approved?'VERSIÓN APROBADA PARA FIRMA':'BORRADOR PARA REVISIÓN')+'</p>'+para('Referencia '+draft.reference+' · R'+draft.revision+' · '+model.id)+para('Fecha: '+t.document_date)+field('DE UNA PARTE · EL PRESTADOR',t.supplier)+field('DE OTRA PARTE · EL CLIENTE',t.customer)+field('Proyecto / objeto',t.subject||quote.title)+field('Lugar de ejecución',t.site)+para('Ambas partes acuerdan suscribir el presente contrato conforme a los términos y condiciones siguientes.')+content+'</body></html>';
}
