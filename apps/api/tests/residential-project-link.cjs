// Exercise the actual shared handler with an isolated fake DB and service proof.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const src=fs.readFileSync(path.join(__dirname,'../src/routes/warehouse.ts'),'utf8');
const m={exports:{}};
const survey={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/residential-survey.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(survey,survey.exports);
const proof={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/studio-commercial-proof.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(proof,proof.exports);
const fakeRequire=name=>name==='../studio-commercial-proof'?proof.exports:name==='../residential-survey'?survey.exports:name==='hono'?{Hono:class{use(){}get(){}post(){}route(){}}}:name==='../middleware'?{requireAdminAuth(){}}:require(name);
new Function('require','module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(fakeRequire,m,m.exports);
const {linkStudioProject}=m.exports;
function fixture({kind='persona',proofActor='admin',proofStatus=200,existing=null,status='pending',binding=true,scoped=false,scopeEnabled=scoped,proofRevision='r1',reserveStatus=200}={}){
 let row=existing,writes=0,reservations=0;
 const env={...(scopeEnabled?{STUDIO_COMMERCIAL_V2_ENABLED:'true'}:{}),DB:{prepare(sql){return {bind(...args){return {
  async first(){
   if(sql.startsWith('SELECT id FROM requests WHERE'))return ['cancelled','completed'].includes(status)?null:{id:'r'};
   if(sql.startsWith('SELECT request_id FROM request_intake'))return kind==='persona'?{request_id:'r'}:null;
   if(sql.startsWith('SELECT project_id,request_id,linked_by'))return row;
   throw Error('Unexpected query: '+sql);
  },
  async run(){
   assert.match(sql,/customer_type='persona'/);assert.match(sql,/r.status<>'completed'/);
   assert.deepEqual(args,['p','admin','r','admin']);
   if(status==='completed'||status==='cancelled'||kind!=='persona')return {meta:{changes:0}};
   writes++;row={project_id:'p',request_id:'r',linked_by:'admin'};return {meta:{changes:1}};
  }
 }}}}},...(binding?{STUDIO_API:{async fetch(req){
  assert.equal(req.headers.get('Authorization'),'Bearer test');
  const u=new URL(req.url);assert.equal(u.pathname,scoped?'/v2/engineering/dossiers/c/projects/p':'/v1/projects/p/warehouse-link-proof');
  if(scoped){const reserve=req.method==='POST';assert.deepEqual(Object.fromEntries(u.searchParams),{generation:'g1',view:reserve?'commercial-reserve':'commercial-proof',revision:'r1'});if(reserve)reservations++;return Response.json({actor:proofActor,purpose:reserve?'studio-commercial-reservation-v2':'studio-commercial-v2',scope:'@company',dossier:'c',generation:'g1',revision:proofRevision,registered:reserve||!!row,project:{id:'p',name:'QA'}},{status:reserve?reserveStatus:proofStatus})}
  return Response.json({actor:proofActor,purpose:'warehouse-link-v1',project:{id:'p'}},{status:proofStatus});
 }}}:{})};
 const call=(body={requestId:'r'})=>linkStudioProject({env,var:{user:{user_id:'admin'}},req:{param:()=> 'p',header:()=> 'Bearer test',raw:new Request('https://test.invalid'+(scoped?'?dossier=c&generation=g1&revision=r1':''),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer test'},body:JSON.stringify(body)})},json:(data,code=200)=>({data,code})},true);
 return {call,writes:()=>writes,reservations:()=>reservations};
}
(async()=>{
 const valid=fixture();assert.equal((await valid.call()).code,201);assert.equal((await valid.call()).data.replayed,true);assert.equal(valid.writes(),1);
 for(const [options,code] of [[{kind:'estatal'},409],[{proofActor:'other'},503],[{proofStatus:403},403],[{binding:false},503],[{status:'completed'},409],[{existing:{request_id:'other'}},409]]){
  const f=fixture(options);assert.equal((await f.call()).code,code);assert.equal(f.writes(),0);
 }
 const legacyBlocked=fixture({scopeEnabled:true});assert.equal((await legacyBlocked.call()).code,409);assert.equal(legacyBlocked.writes(),0);
 const scoped=fixture({scoped:true});assert.equal((await scoped.call()).code,201);assert.equal((await scoped.call()).data.replayed,true);assert.equal(scoped.writes(),1);assert.equal(scoped.reservations(),2);
 const denied=fixture({scoped:true,reserveStatus:409});assert.equal((await denied.call()).code,409);assert.equal(denied.writes(),0);assert.equal(denied.reservations(),1);
 const closed=fixture({scoped:true,status:'completed'});assert.equal((await closed.call()).code,409);assert.equal(closed.reservations(),0);
 for(const [options,code] of [[{scopeEnabled:false},403],[{proofRevision:'old'},503],[{proofStatus:409},409],[{proofActor:'other'},503]]){const f=fixture({scoped:true,...options});assert.equal((await f.call()).code,code);assert.equal(f.writes(),0)}
 const invalid=fixture();assert.equal((await invalid.call({requestId:'r',extra:true})).code,400);assert.equal(invalid.writes(),0);
 console.log('PASS residential project link: trusted service proof, residential type, idempotency, closed requests and conflicting links');
})().catch(e=>{console.error(e);process.exitCode=1});
