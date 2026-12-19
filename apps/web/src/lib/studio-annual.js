import {indexPath,validatePage,annualWorkbook} from './studio-v2-editor.js';
export const fields=['Materiales','Mano de obra','Transporte y logística','Otros gastos','Impuestos'];
const ok=v=>Number.isSafeInteger(v)&&v>=0;
function requireThat(v,message='Datos financieros incompletos. No se calcularon totales parciales.'){if(!v)throw Error(message)}
const add=(a,b)=>{requireThat(ok(a)&&ok(b)&&ok(a+b));return a+b};
export function cents(value){
 const s=String(value??'').trim().replace(',','.');
 requireThat(/^\d{1,10}(\.\d{1,2})?$/.test(s),'Indica cada costo en USD con hasta dos decimales. Escribe 0 si no corresponde.');
 const [d,f='']=s.split('.');return Number(d)*100+Number(f.padEnd(2,'0'));
}
const localYear=new Intl.DateTimeFormat('en',{timeZone:'America/Havana',year:'numeric'});
function yearOf(t){
 if(typeof t!=='string'||!t)return '';
 if(/^\d{4}-\d\d-\d\d$/.test(t))return t.slice(0,4);
 requireThat(Number.isFinite(Date.parse(t)));return localYear.format(new Date(t));
}
export function activity(year,link,quotes,finance){
 const rid=link.request_id;
 requireThat(quotes.request_id===rid&&finance.request_id===rid&&Array.isArray(quotes.versions)&&Array.isArray(finance.reports));
 requireThat(quotes.truncated===false&&finance.truncated?.reports===false&&Number(finance.summary?.report_count)===finance.reports.length,'Hay un historial incompleto. Se necesita el listado completo para cerrar el año.');
 const revisions=new Set(),receipts=new Set();let latest=null,approved=null,received=0,pending=0;
 for(const q of quotes.versions){
  requireThat(q.request_id===rid&&q.currency==='USD'&&ok(q.total_cents)&&ok(q.version_no)&&!revisions.has(q.version_no)&&q.created_at);
  revisions.add(q.version_no);
  if(yearOf(q.created_at)===year&&q.status!=='rejected'&&(!latest||q.version_no>latest.version_no))latest=q;
  if(q.status==='approved_internal'){
   requireThat(q.reviewed_at);
   if(yearOf(q.reviewed_at)===year&&(!approved||q.version_no>approved.version_no))approved=q;
  }
 }
 for(const r of finance.reports){
  requireThat(r.request_id===rid&&r.id&&!receipts.has(r.id)&&ok(r.amount_usd_cents)&&/^\d{4}-\d\d-\d\d$/.test(r.reported_on)&&['verified_manual','reported','rejected'].includes(r.verification_status));
  receipts.add(r.id);if(yearOf(r.reported_on)!==year)continue;
  if(r.verification_status==='verified_manual')received=add(received,r.amount_usd_cents);
  if(r.verification_status==='reported')pending=add(pending,r.amount_usd_cents);
 }
 return {budget:latest?.total_cents??null,approved:approved?.total_cents??null,received,pending};
}
// No files, global manifests, or repository of client contacts. At most two requests in flight.
export async function loadYear(request,year,generation,signal,progress){
 requireThat(/^20[0-9]{2}$/.test(year)&&generation);
 async function read(path){
  signal.throwIfAborted();return request(path,'GET',undefined,AbortSignal.any([signal,AbortSignal.timeout(30000)]));
 }
 async function list(dossier=''){
  const items=[],seen=new Set();let after='',rev=null;
  do{
   const r=validatePage(await read(indexPath({generation,dossier,after,indexRevision:rev})),{generation,projects:!!dossier});
   requireThat(rev===null||rev===r.indexRevision,'Cambió el directorio. Actualiza el resumen.');
   rev=r.indexRevision??null;
   for(const item of r.items){requireThat(!seen.has(item.id));seen.add(item.id);items.push(item)}
   after=r.next||'';if(after)requireThat(r.items.length&&r.items.some(i=>i.id===after)&&rev!==null,'Página de directorio no verificable.');
  }while(after);
  return {items,rev};
 }
 const {items,rev}=await list(),rows=[],projects=new Set(),requests=new Set();
 let done=0;
 for(const d of items){
  progress('Expediente '+(++done)+' de '+items.length+' · '+rows.length+' proyectos revisados');
  if(!d.projectCount)continue;
  const index=await list(d.id);
  requireThat(index.items.length===d.projectCount,'Varió la cantidad de proyectos. Actualiza el resumen.');
  for(const p of index.items){
   requireThat(!projects.has(p.id),'Proyecto duplicado. Comprueba los identificadores antes de sumar.');projects.add(p.id);
   const common={id:p.id,dossier:d.id,client:d.name,project:p.name,status:p.status};
   let link;
   try{link=await read('/api/quotes/contracts/project/'+encodeURIComponent(p.id))}
   catch(e){if(e.status===404&&/sin solicitud comercial vinculada/i.test(e.message)){rows.push({...common,request:'',received:0,pending:0,budget:null,approved:null});continue}throw e}
   const rid=link?.request_id;
   requireThat(link?.project_id===p.id&&typeof rid==='string'&&rid.length&&!requests.has(rid),'Vínculo comercial repetido o incorrecto. No se sumó dos veces.');requests.add(rid);
   const [quotes,finance]=await Promise.all(['/api/quotes/requests/','/api/finance/requests/'].map(path=>read(path+encodeURIComponent(rid))));
   rows.push({...common,request:rid,...activity(year,link,quotes,finance)});
  }
 }
 const check=validatePage(await read(indexPath({generation,indexRevision:rev})),{generation});
 requireThat((check.indexRevision??null)===rev,'Cambió el directorio. Vuelve a consultar el año.');
 return rows;
}
export function totals(rows,costs){
 const t={budget:0,approved:0,received:0,pending:0,expenses:fields.map(()=>0),missing:0,unlinked:0,count:0,incomplete:0,balance:null};
 for(const r of rows){
  if(!r.request)t.unlinked++;
  if(!r.request&&!Object.hasOwn(costs,r.id))continue;
  for(const k of ['budget','approved','received','pending'])t[k]=add(t[k],r[k]??0);
  const costsRow=Object.hasOwn(costs,r.id)?costs[r.id]:null;
  if(r.received||costsRow)t.count++;
  if(costsRow){
   requireThat(costsRow.length===fields.length);
   t.expenses=t.expenses.map((v,i)=>add(v,costsRow[i]));
  }else if(r.received)t.missing++;
  if(r.approved!==null&&!r.received&&!costsRow)t.incomplete++;
 }
 if(t.count&&!t.missing&&!t.incomplete)t.balance=t.received-t.expenses.reduce(add,0);
 return t;
}
export function restoreCosts(file,rows,year,generation){
 requireThat(file?.kind==='studio-costs-v1'&&file.year===year&&file.generation===generation&&Array.isArray(file.entries),'Archivo de costos de otro año o generación.');
 const byId=new Map(rows.map(r=>[r.id,r])),result=Object.create(null);
 for(const item of file.entries){
  const p=byId.get(item?.id);
  requireThat(p&&p.dossier===item.dossier&&p.request===item.request&&!Object.hasOwn(result,p.id)&&Array.isArray(item.values)&&item.values.length===fields.length&&item.values.every(n=>ok(n)&&n<=999999999999),'Proyecto o importe de costos incompatible. Revisa los vínculos.');
  result[p.id]=[...item.values];
 }
 totals(rows,result);return result;
}
export function fileCosts(rows,costs,year,generation){
 return JSON.stringify({kind:'studio-costs-v1',year,generation,entries:rows.filter(r=>Object.hasOwn(costs,r.id)).map(r=>({id:r.id,dossier:r.dossier,request:r.request,values:costs[r.id]}))});
}
export function workbook(rows,costs,year){
 const amount=n=>n==null?'':n/100;
 const t=totals(rows,costs),a=[['Año','Expediente','Proyecto','Estado','Presupuesto USD','Aprobado USD','Cobrado USD','Por verificar USD',...fields.map(x=>x+' USD'),'Resultado USD','Revisión']];
 for(const r of rows){
  const values=Object.hasOwn(costs,r.id)?costs[r.id]:null;
  a.push([year,r.client,r.project,r.status,...[r.budget,r.approved,r.received,r.pending,...(values||fields.map(()=>null)),values?r.received-values.reduce(add,0):null].map(amount),!r.request?'Sin vínculo':values?'Costos informados':r.received||r.approved!==null?'Revisar costos':'Sin cierre']);
 }
 a.push([year,'TOTAL','Todos los proyectos','',...[t.budget,t.approved,t.received,t.pending,...t.expenses,t.balance].map(amount),t.balance==null?'Cierre pendiente':'Resultado de caja']);
 return annualWorkbook(a);
}
