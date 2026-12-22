import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activity,loadYear,totals,cents,fileCosts,restoreCosts,workbook} from '../src/lib/studio-annual.js';
const year='2026',generation='g';
const link={project_id:'p',request_id:'s'};
const quotes={request_id:'s',truncated:false,versions:[1,2,3].map(v=>({request_id:'s',currency:'USD',total_cents:v*100000,version_no:v,status:v===3?'draft':'approved_internal',created_at:'2026-04-08T01:00:00Z',reviewed_at:'2026-04-08T03:01:00Z'}))};
const finance={request_id:'s',summary:{report_count:5},truncated:{reports:false},reports:['verified_manual','verified_manual','rejected','reported','verified_manual'].map((t,i)=>({request_id:'s',id:'id'+i,verification_status:t,amount_usd_cents:50000,reported_on:i===4?'2025-11-09':'2026-01-01'}))};
const p={client:'=PI()',project:'Prueba',id:'p',dossier:'d',request:'s',status:'En curso',...activity(year,link,quotes,finance)};
test('Una revisión por solicitud, no confundir cobros con aprobaciones, pendientes o rechazados',()=>{
 assert.deepEqual(activity(year,link,quotes,finance),{budget:300000,approved:200000,received:100000,pending:50000});
 const q=structuredClone(quotes);q.versions[1].reviewed_at='2026-01-01T02:00:00Z';
 assert.equal(activity(year,link,q,finance).approved,100000);
 assert.equal(activity('2025',link,q,finance).approved,200000);
 assert.throws(()=>activity(year,link,{...quotes,truncated:true},finance));
 assert.throws(()=>activity(year,link,quotes,{...finance,truncated:{reports:true}}));
});
test('Costos incompletos, resultado negativo, decimales, edición privada y exportación sin fórmulas',()=>{
 const costs={p:['500','250','50,01','100','150'].map(cents)};
 assert.equal(totals([p],{}).balance,null);assert.equal(totals([p],costs).balance,-5001);
 for(const value of ['','-2','2.333','3e2'])assert.throws(()=>cents(value));
 const f=JSON.parse(fileCosts([p],costs,year,generation));
 assert.deepEqual(restoreCosts(f,[p],year,generation).p,costs.p);
 assert.throws(()=>restoreCosts(f,[p],'2027',generation));
 assert.throws(()=>restoreCosts(f,[{...p,request:'new'}],year,generation));
 const bytes=Buffer.from(workbook([p],costs,year));
 assert.ok(bytes.includes('Cierre USD'));assert.ok(bytes.includes('<v>-50.01</v>'));assert.ok(!bytes.includes('<f>'));
});
test('Directorio de dos páginas, sin adjuntos ni escrituras, con control de doble cómputo',async()=>{
 let repeat=false;
 const get=async (path,method)=>{
  assert.equal(method,'GET');
  const u=new URL(path,'https://example.invalid'),kind=u.pathname.split('/').at(-1);
  if(kind==='dossiers'){const last=u.searchParams.has('after');return {generation,indexRevision:1,next:last?null:'d',items:[{id:last?'e':'d',name:'Empresa',projectCount:1,type:'Empresa',archived:+last}]}}
  if(kind==='projects')return {generation,indexRevision:1,next:null,items:[{name:'Proyecto',id:path.includes('/d/')?'p':'q',status:'Obra'}]};
  if(kind==='p')return link;
  if(kind==='q'){if(repeat)return {...link,project_id:'q'};throw Object.assign(Error('Proyecto sin solicitud comercial vinculada.'),{status:404})}
  if(kind==='s')return path.includes('/quotes/')?quotes:finance;
  throw Error(path);
 };
 const load=()=>loadYear(get,year,generation,new AbortController().signal,()=>{});
 const all=await load();assert.equal(all.length,2);assert.equal(totals(all,{}).unlinked,1);
 repeat=true;await assert.rejects(load(),/repetido/);
});
test('Montaje aprobado separado de piezas, jornada pagada, cobros parciales y sesión',async()=>{
 const {readSnapshot,installation,classified,classification}=await import('../src/lib/studio-annual.js');
 const q=structuredClone(quotes);
 q.versions[1].items=[{description:'Montaje (hour)',line_total_usd_cents:85000},{description:'Kit de montaje',line_total_usd_cents:65000},{description:'Trabajo especial',line_total_usd_cents:50000}];
 const row={...p,...activity(year,link,q,finance)};
 assert.equal(installation(row),85000);
 const first=structuredClone(row);
 first.lines[2].selected=true;
 const restored=classified([row],classification([first]));
 assert.equal(totals(restored,{}).assembly,135000);
 assert.equal(totals(restored,{}).received,100000);
 assert.equal(installation(classified([{...row,version:3}],classification([first]))[0]),85000);
 const file=JSON.parse(fileCosts(restored,{p:[0,32000,0,0,0]},year,generation));
 const saved={owner:'admin',year,generation,schema:2,privateFile:file,date:new Date().toISOString(),rows:restored};
 const copy=readSnapshot(saved,'admin',generation,year);
 assert.equal(totals(copy.rows,copy.costs).balance,68000);
 assert.throws(()=>readSnapshot(saved,'other',generation,year));
 assert.throws(()=>readSnapshot(saved,'admin','x',year));
 assert.throws(()=>readSnapshot({...saved,rows:[row,row]},'admin',generation,year));
 assert.ok(Buffer.from(workbook(copy.rows,copy.costs,year)).includes('<v>1350</v>'));
});

import {fillDefaults,estimate,priceIndex,pages} from '../src/lib/studio-economy.js';
test('Internal estimates honor units and quantities, ignore unpriced and ambiguous matches and never book cash',()=>{
 const items=[{label:'Montaje (hour)',quantity:2.5,sale:2000,amount:5000},{label:'Panel (unit)',quantity:3,sale:9000,amount:27000},{label:'Flete (trip)',quantity:1,sale:4000,amount:4000},{label:'Otro',amount:50}];
 const tariffs=[{name:'Montaje',category:'labor',unit:'hour',active:1,sale_cents:2000,cost_cents:705},{name:'Flete',category:'transport',unit:'trip',active:1,sale_cents:4000,cost_cents:2200}];
 const refs=priceIndex(tariffs,[{id:'product',name:'Panel',currency:'USD',price:90}],[{entity:'product',payload:{cost:6000}}]);
 assert.deepEqual(estimate(items,refs).amounts,[18000,1763,2200,null,null]);
 assert.equal(estimate(items,refs).missing,1);
 assert.equal(estimate(items,priceIndex([...tariffs,...tariffs],[],[])).missing,4);
 assert.equal(totals([{...p,lines:items}],{}).balance,null);
 assert.deepEqual(fillDefaults({supplier:'',payment:'Ya pactado'},{supplier:'EV',payment:'Base',customer:'Ajeno'}),{supplier:'EV',payment:'Ya pactado'});
});
test('Private lookup reads every page and rejects a repeated cursor',async()=>{
 const rows=await pages(async url=>url.includes('after=')?{items:[2],next:null}:{items:[1],next:'a'},'/test?year=2026');
 assert.deepEqual(rows,[1,2]);
 await assert.rejects(pages(async()=>({items:[],next:'a'}),'/test'))
});
test('A linked quote uses its frozen cost, even after a new price or a matching name',async()=>{
 const {priceIndex,estimate}=await import('../src/lib/studio-economy.js');
 const book=priceIndex([{active:true,name:'Panel',unit:'ud',sale_cents:15000,cost_cents:12000,category:'material'}],[],[],[{quote_id:'q',line_index:0,product_id:'p',cost:9500,cost_revision:1}]);
 const line={productId:'p',quoteId:'q',lineIndex:0,label:'Panel (ud)',quantity:2,sale:15000,amount:30000};
 assert.equal(estimate([line],book).amounts[0],19000);
 assert.equal(estimate([{...line,quoteId:'unknown'}],book).missing,1);
});

import {inventory,closing,budget,fileBytes} from '../src/lib/economic-downloads.js';
test('Descargas Bonaire · PDF paginado, valoración parcial, Excel sin fórmulas y ZIP',()=>{
 const products=Array.from({length:34},(_,i)=>({id:String(i),name:i?'Batería (litio)':'=PI()',price:150,currency:'USD',stock_quantity:2,category_id:'c'}));
 const cards=new Map([['0',{revision:2,payload:{cost:9500}}]]);
 const report=inventory(products,[{id:'c',name:'Energía'}],cards);
 const pdf=Buffer.from(report.pdf()).toString('latin1');
 assert.match(pdf,/^%PDF-1.4/);assert.ok(pdf.includes('Valor parcial 190.00 USD'));assert.ok(pdf.includes('Pág. 3'));
 const offset=Number(pdf.split('startxref\n')[1].split('\n')[0]);assert.equal(pdf.slice(offset,offset+4),'xref');
 const indexes=pdf.slice(offset).split('\n').slice(3);
 for(let n=0;n<indexes.length&&indexes[n]!=='trailer';n++)assert.ok(pdf.slice(Number(indexes[n].slice(0,10))).startsWith((n+1)+' 0 obj'));
 const excel=Buffer.from(report.excel());assert.ok(excel.includes('=PI()')&&!excel.includes('<f>'));assert.ok(excel.includes('<v>55</v>'));
 const zip=Buffer.from(fileBytes('zip','Inventario',report));assert.ok(zip.includes('Inventario.xlsx')&&zip.includes('Inventario.pdf'));
 assert.throws(()=>inventory([],[],cards));assert.throws(()=>fileBytes('csv','a',report));
 assert.ok(Buffer.from(closing([p],{},year).pdf()).includes('Resultado Pendiente'));
});
test('El presupuesto exportado solo incluye los importes comerciales',()=>{
 const b=budget({version_no:2,title:'Prueba',subtotal_cents:20000,total_cents:20000,discount_cents:0,taxes_cents:0,freight_cents:0,
  items:[{description:'Panel',quantity:2,unit_price_usd_cents:10000,line_total_usd_cents:20000,product_id:'PRIVADO',cost:987654}]});
 for(const f of [b.excel(),b.pdf()]){
  const buf=Buffer.from(f);assert.ok(buf.includes('Panel')&&buf.includes('200'));assert.ok(!buf.includes('PRIVADO')&&!buf.includes('987654'))
 }
});
