import {economyWorkbook,privateOutputZip} from './studio-v2-editor.js';
import {workbook,totals,fields} from './studio-annual.js';

const decimal=n=>n==null?'Pendiente':(n/100).toFixed(2);
const today=()=>new Intl.DateTimeFormat('es-ES',{timeZone:'America/Havana',dateStyle:'medium'}).format(new Date());
const clean=v=>String(v??'').normalize('NFC').replace(/[\r\n\t]+/g,' ').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[^\x20-\x7e\xa0-\xff]/gu,'?');
const escape=v=>clean(v).replace(/[()\\]/g,'\\$&');
const latin=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const ink='0.06 0.18 0.23',jade='0.02 0.39 0.36';
function lines(value,width,size){
 const out=[];let s=clean(value);
 while(s.length){
  let span=0,i=0;
  while(i<s.length){
   span+=size*(/[il .,:!|]/.test(s[i])?.33:/[MW@%]/.test(s[i])?.99:/[A-ZÀ-Þ]/.test(s[i])?.8:.60);
   if(span>width)break;
   i++;
  }
  const space=s.lastIndexOf(' ',i);
  const n=i===s.length?i:space>i*.6?space:Math.max(1,i);
  out.push(s.slice(0,n));s=s.slice(n).trimStart();
 }
 return out
}
// Text-only PDF 1.4. WinAnsi byte offsets, no remote assets or active content.
function report({title,subtitle,columns,rows,footer='Uso interno · Costos privados',notes=[]}){
 const streams=[];let page='',y=0;
 const rect=(x,top,w,h,color)=>{page+=color+' rg '+x+' '+(595-top-h)+' '+w+' '+h+' re f\n'};
 const text=(x,top,message,size=9,bold=false,color=ink)=>{page+='BT /'+(bold?'B':'R')+' '+size+' Tf '+color+' rg '+x+' '+(595-top)+' Td ('+escape(message)+') Tj ET\n'};
 function start(){
  rect(0,0,842,7,jade);text(34,37,'BONAIRE    /    ENERGÍA VITAL',11,true,jade);
  text(689,37,today(),10);text(34,68,title,21,true);
  text(34,88,subtitle,10,false,jade);
  rect(34,105,774,25,ink);let x=43;
  for(const [label,width] of columns){text(x,121,label,9,true,'1 1 1');x+=width}
  y=130;
 }
 function end(){
  rect(34,553,774,1,'0.79 0.85 0.86');text(34,572,footer,9,false,jade);text(736,572,'Pág. '+(streams.length+1),9,true);streams.push(page);page=''
 }
 start();
 for(const [n,row] of rows.entries()){
  const cells=columns.map(([,w],i)=>lines(row[i],w-16,9));
  const h=16+12*Math.max(1,...cells.map(c=>c.length));
  if(h>398)throw Error('Hay un texto demasiado largo para PDF. Descarga Excel para verlo completo.');
  if(y+h>538){end();start()}
  if(n%2===0)rect(34,y,774,h,'0.94 0.97 0.97');
  let x=43;
  for(const [i,col] of cells.entries()){
   col.forEach((line,k)=>text(x,y+17+k*12,line,9,i===0));x+=columns[i][1]
  }
  y+=h;
 }
 y+=14;
 for(const note of notes)for(const line of lines(note,738,10)){
  if(y+22>544){end();start();y+=10}text(42,y+12,line,10,false,jade);y+=16
 }
 end();
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count '+streams.length+' /Kids ['+streams.map((_,i)=>(5+2*i)+' 0 R').join(' ')+'] >>',
  ...['Helvetica','Helvetica-Bold'].map(f=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+f+' /Encoding /WinAnsiEncoding >>')];
 streams.forEach((s,i)=>objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>','<< /Length '+s.length+' >>\nstream\n'+s+'endstream'));
 let pdf='%PDF-1.4\n%âãÏÓ\n',xref='0000000000 65535 f \n';
 for(const [i,o] of objects.entries()){xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'}
 const at=pdf.length;
 return latin(pdf+'xref\n0 '+(objects.length+1)+'\n'+xref+'trailer\n<< /Root 1 0 R /Size '+(objects.length+1)+' >>\nstartxref\n'+at+'\n%%EOF\n')
}
export function inventory(products,categories,cards){
 if(!cards||!products.length)throw Error('Consulta el catálogo y las fichas antes de descargar.');
 const cat=new Map(categories.map(c=>[c.id,c.name]));
 let missing=0,value=0;
 const data=products.map(p=>{
  const card=cards.get(p.id),cost=card?.payload.cost,qty=p.stock_quantity,price=p.price;
  const total=cost==null||qty==null?null:cost*qty;
  if(total===null)missing++;
  else if(!Number.isSafeInteger(total)||!Number.isSafeInteger(value+=total))throw Error('Revisa los importes de inventario.');
  const margin=cost!=null&&price!=null&&p.currency==='USD'?Math.round(price*100)-cost:null;
  return [p.sku||p.id,p.name,cat.get(p.category_id)||'Sin categoría',p.brand,p.model,p.warehouse,p.inventory_unit||'ud',qty,
   cost==null?null:cost/100,price,p.currency,margin==null?null:margin/100,total==null?null:total/100,card?.revision,p.is_active?'Publicado':'Oculto',p.id];
 });
 const titles=['Código','Producto','Categoría','Marca','Modelo','Almacén','Unidad','Existencias','Costo unitario USD','Venta unitaria','Moneda','Margen unitario USD','Valor a costo USD','Revisión costo','Publicación','ID Bonaire'];
 return {
  excel:()=>economyWorkbook([titles,...data.map(r=>r.map(x=>x??''))],'Inventario'),
  pdf:()=>report({title:products.length===1?'Ficha de costo':'Inventario y valoración',subtitle:products.length+' referencias · Valor '+(missing?'parcial ':'')+decimal(value)+' USD · '+missing+' sin costo o cantidad',
   columns:[['Código',103],['Producto / modelo',184],['Categoría / almacén',130],['Existencia',82],['Costo USD',84],['Venta',99],['Valor USD',92]],
   rows:data.map(r=>[r[0],[r[1],r[3],r[4]].filter(Boolean).join(' · '),[r[2],r[5]].filter(Boolean).join(' · '),r[7]==null?'Pendiente':r[7]+' '+r[6],r[8]?.toFixed(2)??'Pendiente',r[9]==null?'Consultar':Number(r[9]).toFixed(2)+' '+r[10],r[12]?.toFixed(2)??'Pendiente']),
   notes:products.length===1?['Margen unitario en USD · '+(data[0][11]?.toFixed(2)??'Pendiente de precios en USD'),'Referencia de compra · '+(cards.get(products[0].id)?.payload.note||'Sin referencia')]:['El valor usa el costo unitario registrado. Se excluyen del total los productos con cantidad o costo pendientes.']})
 }
}
export function closing(rows,costs,year){
 if(!rows.length)throw Error('No hay proyectos para descargar.');
 const t=totals(rows,costs);
 return {excel:()=>workbook(rows,costs,year),pdf:()=>report({title:'Resultados de caja · '+year,subtitle:'USD · '+rows.length+' proyectos · Cobrado '+decimal(t.received)+' · Resultado '+decimal(t.balance)+' · '+(t.incomplete+t.missing)+' por revisar',
  columns:[['Expediente',164],['Proyecto',194],['Aprobado',105],['Cobrado',103],['Pagado',104],['Resultado',104]],
  rows:rows.map(r=>{
   const spent=Object.hasOwn(costs,r.id)?costs[r.id].reduce((a,b)=>a+b,0):null;
   return [r.client,r.project,decimal(r.approved),decimal(r.received),decimal(spent),decimal(spent==null?null:r.received-spent)]
  }),notes:[fields.map((label,i)=>label+' '+decimal(t.expenses[i])).join('   /   '),'Consulta de trabajo. Incluye ajustes de la sesión. El informe definitivo requiere conciliar los comprobantes.']})}
}
export function budget(q){
 const header=['Partida','Cantidad','Precio USD','Importe USD'];
 const rows=q.items.map(i=>[i.description,i.quantity,i.unit_price_usd_cents/100,i.line_total_usd_cents/100]);
 const summary=[['Subtotal',q.subtotal_cents],['Transporte',q.freight_cents],['Impuestos',q.taxes_cents],['Descuento',-q.discount_cents],['Total',q.total_cents]];
 return {excel:()=>economyWorkbook([header,...rows,...summary.map(([s,n])=>[s,'','',n/100])],'Presupuesto'),
  pdf:()=>report({title:'Presupuesto · Revisión '+q.version_no,subtitle:'Detalle de partidas en USD · Total '+decimal(q.total_cents)+' USD',
   columns:[['Partida',424],['Cantidad',110],['Precio USD',120],['Importe USD',120]],
   rows:rows.map(([s,n,p,t])=>[s,n,p.toFixed(2),t.toFixed(2)]),footer:'Copia de consulta · Sin emisión ni firma',
   notes:[q.title,summary.map(([s,n])=>s+' '+decimal(n)).join('    /    '),...['payment_terms','delivery_terms','warranty_terms'].map(k=>q[k]).filter(Boolean)]})}
}
export function fileBytes(kind,name,report){
 if(kind==='pdf')return report.pdf();
 if(kind==='xlsx')return report.excel();
 if(kind!=='zip')throw Error('Formato desconocido');
 return privateOutputZip([[name+'.pdf',report.pdf()],[name+'.xlsx',report.excel()]])
}
export function saveReport(kind,name,report){
 const filename='Bonaire-'+name.replace(/[^A-Za-z0-9_-]/g,'-');
 const bytes=fileBytes(kind,filename,report);
 const blob=new Blob([bytes],{type:kind==='pdf'?'application/pdf':kind==='zip'?'application/zip':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename+'.'+kind;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
