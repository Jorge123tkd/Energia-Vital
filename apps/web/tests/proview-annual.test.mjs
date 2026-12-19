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
