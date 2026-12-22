// Cents throughout. Estimates never become evidence of disbursement.
export const defaultTerms=[
 ['supplier','Identificación legal de la empresa'],['notices_supplier','Contacto para notificaciones'],
 ['payment','Condiciones de pago'],['schedule','Plazo habitual'],['warranty','Garantías y limitaciones'],
 ['obligations','Obligaciones de las partes'],['changes','Cambios y cancelaciones'],['delivery','Entrega y conformidad']
];
export function fillDefaults(current,defaults){
 const terms={...current};
 for(const [key] of defaultTerms){
  if(!String(terms[key]??'').trim()&&typeof defaults?.[key]==='string'&&defaults[key].trim())terms[key]=defaults[key].trim()
 }
 return terms
}
export async function pages(request,path,field='items',signal){
 let after='',result=[];const seen=new Set();
 do{
  const data=await request(path+(after?(path.includes('?')?'&':'?')+'after='+encodeURIComponent(after):''),'GET',undefined,signal);
  if(!Array.isArray(data?.[field])||data.next!==null&&(typeof data.next!=='string'||!data.next||seen.has(data.next)))throw Error('Listado de economía incompleto. Reintenta.');
  result.push(...data[field]);after=data.next;seen.add(after)
 }while(after);
 return result
}
export function priceIndex(tariffs,products,cards,approved=[]){
 const result=new Map(),costs=new Map(cards.map(e=>[e.entity,e]));
 function add(label,price,cost,group,source,revision){
  if(!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(cost)||cost<0||!Number.isInteger(group))return;
  const key=JSON.stringify([label.trim(),price]);
  result.set(key,result.has(key)?null:{cost,group,source,revision})
 }
 for(const row of approved){
  const key=JSON.stringify([row.quote_id,row.line_index,row.product_id]);
  if(Number.isSafeInteger(row.cost)&&row.cost>=0&&Number.isSafeInteger(row.cost_revision))
    result.set(key,{cost:row.cost,group:0,source:'Ficha al aprobar',revision:row.cost_revision});
 }
 const groups=new Map([['material',0],['labor',1],['transport',2],['handling',2],['other',3]]);
 for(const t of tariffs)if(t.active)add(t.name+' ('+t.unit+')',t.sale_cents,t.cost_cents,groups.get(t.category),'Tarifa '+t.code,t.revision);
 for(const p of products){
  const card=costs.get(p.id);
  if(!card||p.price==null||p.currency!=='USD')continue;
  const label=[p.name,p.brand,p.model].filter(Boolean).join(' · ').slice(0,160);
  add(label+' (unit)',Math.round(p.price*100),card.payload.cost,0,'Producto '+p.name,card.revision)
 }
 return result
}
export function estimate(lines,index){
 const amounts=[null,null,null,null,null],items=[];let missing=0;
 for(const line of lines||[]){
  const match=index.get(JSON.stringify(line.productId?[line.quoteId,line.lineIndex,line.productId]:[line.label,line.sale]));
  const milli=Math.round(line.quantity*1000);
  if(!match||!Number.isSafeInteger(milli)||milli<=0||milli>100000000||!Number.isSafeInteger(line.sale)||Math.round(line.sale*milli/1000)!==line.amount){
   missing++;items.push({label:line.label,amount:null});continue
  }
  const amount=Number((BigInt(milli)*BigInt(match.cost)+500n)/1000n),next=(amounts[match.group]??0)+amount;
  if(!Number.isSafeInteger(next))throw Error('Costo fuera de rango.');
  amounts[match.group]=next;
  items.push({label:line.label,amount,source:match.source,revision:match.revision,group:match.group})
 }
 return {amounts,missing,items}
}
