const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/studio-commercial-proof.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {verifyStudioCommercialProject,verifyStudioCommercialDraft,verifyStudioQuoteRevisionBinding}=m.exports;
(async()=>{
 const proof={purpose:'studio-commercial-v2',actor:'a',scope:'@company',dossier:'c',generation:'g',revision:'r',registered:true,project:{id:'p',name:'QA'}};
 const calls=[];let reply=proof,status=200;
 const env={STUDIO_COMMERCIAL_V2_ENABLED:'true',STUDIO_API:{fetch:async r=>{calls.push(r);return Response.json(reply,{status})}}};
 const request=(q='?dossier=c&generation=g&revision=r')=>new Request('https://qa.invalid/project/p/direct'+q,{headers:{Authorization:'Bearer QA'}});
 const check=(req=request(),options=env,requireV2=false)=>verifyStudioCommercialProject(options,req,'p','a',requireV2);
 assert.deepEqual(await check(),{ok:true,mode:'v2',registered:true,projectId:'p',dossier:'c',generation:'g',revision:'r'});assert.equal(new URL(calls[0].url).searchParams.get('view'),'commercial-proof');assert.equal(calls[0].headers.get('Authorization'),'Bearer QA');
 const reserve=()=>verifyStudioCommercialProject(env,request(),'p','a',true,true);
 assert.equal((await reserve()).status,503);assert.equal(calls.at(-1).method,'POST');assert.equal(new URL(calls.at(-1).url).searchParams.get('view'),'commercial-reserve');
 reply={...proof,purpose:'studio-commercial-reservation-v2'};assert.deepEqual(await reserve(),{ok:true,mode:'v2',registered:true,projectId:'p',dossier:'c',generation:'g',revision:'r'});reply={...proof,purpose:'studio-commercial-reservation-v2',registered:false};assert.equal((await reserve()).status,503);assert.equal((await check()).status,503);reply=proof;
 for(const q of ['?dossier=c&generation=g','?dossier=c&generation=g&revision=r&revision=x','?dossier=c&generation=g&revision=%2F','?foo=bar'])assert.equal((await check(request(q))).status,400);
 let before=calls.length;assert.equal((await check(request(),{...env,STUDIO_COMMERCIAL_V2_ENABLED:'false'})).status,403);assert.equal(calls.length,before);
 for(const wrong of [{actor:'b'},{scope:'private'},{dossier:'other'},{generation:'old'},{revision:'old'},{project:{id:'other',name:'QA'}},{purpose:'warehouse-link-v1'}]){reply={...proof,...wrong};assert.equal((await check()).status,503)}
 reply=proof;for(const code of [401,403,404,409,503]){status=code;assert.equal((await check()).status,[401,403,404].includes(code)?403:code)}
 status=200;reply={purpose:'warehouse-link-v1',actor:'a',project:{id:'p'}};before=calls.length;assert.equal((await check(request(''))).status,409);assert.equal(calls.length,before);assert.deepEqual(await check(request(''),{...env,STUDIO_COMMERCIAL_V2_ENABLED:'false'}),{ok:true,mode:'legacy'});assert.equal((await check(request(''),env,true)).status,400);
 reply=proof;status=200;let admin=true,linked=true,revisionBound=false,revokeOnProof=false,revokeOnLink=false,dbFailure='';const dbCalls=[];
 const draftEnv={...env,STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'true',STUDIO_API:{fetch:async req=>{const response=await env.STUDIO_API.fetch(req);if(revokeOnProof)admin=false;return response}},DB:{prepare(sql){return {bind(...args){dbCalls.push({sql,args});return {first:async()=>{
  if(sql.includes('admin_users')){if(dbFailure==='admin')throw Error('DB unavailable');return admin?{id:'a'}:null}
  if(sql.includes('studio_quote_revision_bindings'))return revisionBound?{quote_id:'q'}:null;
  if(dbFailure==='link')throw Error('DB unavailable');
  if(revokeOnLink)admin=false;
  return linked?{request_id:'req'}:null;
 }}}}}}};
 const scopedRequest=request('?project=p&dossier=c&generation=g&revision=r');
 const draft=(target={requestId:'req'},allowed=true,req=scopedRequest,e=draftEnv)=>verifyStudioCommercialDraft(e,req,'a',target,allowed);
 assert.deepEqual(await draft(),{ok:true,mode:'v2',registered:true,projectId:'p',dossier:'c',generation:'g',revision:'r'});assert.deepEqual(dbCalls.at(-2).args,['p','req']);assert.match(dbCalls.at(-1).sql,/admin_users/);
 assert.deepEqual(await draft({quoteId:'q'}),{ok:true,mode:'v2',registered:true,projectId:'p',dossier:'c',generation:'g',revision:'r'});assert.deepEqual(dbCalls.at(-2).args,['p','q']);assert.match(dbCalls.at(-2).sql,/commercial_quote_versions/);assert.match(dbCalls.at(-1).sql,/admin_users/);
 assert.equal((await draft({quoteId:'q'},false)).status,403);
 const deliveryEnv={...draftEnv,STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED:'true'};
 assert.deepEqual(await draft({quoteId:'q'},false,scopedRequest,deliveryEnv),{ok:true,mode:'v2',registered:true,projectId:'p',dossier:'c',generation:'g',revision:'r'});
 assert.equal((await draft({quoteId:'q'},false,scopedRequest,{...deliveryEnv,STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'false'})).status,403);
 assert.equal((await draft({quoteId:'q'},false,scopedRequest,{...deliveryEnv,STUDIO_COMMERCIAL_V2_ENABLED:'false'})).status,403);
 linked=false;assert.equal((await draft({quoteId:'foreign'},false,scopedRequest,deliveryEnv)).status,409);linked=true;
 assert.equal((await draft({quoteId:'q'},true,scopedRequest,{...draftEnv,STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'false'})).status,403);
 assert.equal((await draft({quoteId:'q'},true,request('?project=p'))).status,400);
 admin=false;assert.equal((await draft()).status,403);admin=true;
 for(const target of [{quoteId:'q'},{requestId:'req'}]){
  revokeOnProof=true;assert.equal((await draft(target)).status,403);revokeOnProof=false;admin=true;
  revokeOnLink=true;assert.equal((await draft(target)).status,403);revokeOnLink=false;admin=true;
  for(const failure of ['admin','link']){dbFailure=failure;assert.equal((await draft(target)).status,503)}dbFailure='';
 }
 reply={...proof,registered:false};assert.equal((await draft()).status,409);reply=proof;
 linked=false;assert.equal((await draft()).status,409);linked=true;
 reply={...proof,revision:'old'};assert.equal((await draft()).status,503);reply=proof;
 assert.equal((await draft({quoteId:'q'},false,request(''))).status,409);
 assert.equal((await draft({requestId:'req'},true,request(''))).status,409);
 linked=false;assert.deepEqual(await draft({quoteId:'unlinked'},false,request('')),{ok:true,mode:'legacy'});linked=true;
 const disabledEnv={...draftEnv,STUDIO_COMMERCIAL_V2_ENABLED:'false',STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'false',STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED:'false'};
 assert.deepEqual(await draft({quoteId:'q'},false,request(''),disabledEnv),{ok:true,mode:'legacy'});
 for(const target of [{quoteId:'q'},{requestId:'req'}]){
  revisionBound=true;assert.equal((await draft(target,false,request(''),disabledEnv)).status,409);
  linked=false;assert.equal((await draft(target,true,request(''),draftEnv)).status,409);
  revisionBound=false;assert.deepEqual(await draft(target,false,request(''),disabledEnv),{ok:true,mode:'legacy'});
  assert.equal((await draft(target,false,request(''),{...disabledEnv,DB:{prepare(){throw Error('DB unavailable')}}})).status,503);
  linked=true;
 }
 assert.equal((await draft({quoteId:'q'},false,request(''),{...draftEnv,STUDIO_COMMERCIAL_V2_ENABLED:'false',STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'false',STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED:'true'})).status,409);
 assert.equal((await draft({quoteId:'q'},false,request(''),{...draftEnv,DB:{prepare(){throw Error('DB unavailable')}}})).status,503);

 let bound={project_id:'p',dossier_id:'c',generation:'g',revision:'r'};
 const bindingEnv={DB:{prepare(sql){assert.match(sql,/studio_quote_revision_bindings/);return {bind(id){assert.equal(id,'q');return {first:async()=>bound}}}}}};
 const current={ok:true,mode:'v2',registered:true,projectId:'p',dossier:'c',generation:'g',revision:'r'};
 assert.equal(await verifyStudioQuoteRevisionBinding(bindingEnv,'q',current),null);
 for(const change of [{project_id:'other'},{dossier_id:'other'},{generation:'old'},{revision:'old'},null]){bound=change;const result=await verifyStudioQuoteRevisionBinding(bindingEnv,'q',current);assert.equal(result.status,409)}
 assert.equal(await verifyStudioQuoteRevisionBinding(bindingEnv,'q',{ok:true,mode:'legacy'}),null);
 bound={project_id:'p',dossier_id:'c',generation:'g',revision:'r'};
 assert.equal((await verifyStudioQuoteRevisionBinding(bindingEnv,'q',{ok:true,mode:'legacy'})).status,409);
 assert.equal((await verifyStudioQuoteRevisionBinding({DB:{prepare(){throw Error('DB unavailable')}}},'q',{ok:true,mode:'legacy'})).status,503);
 assert.equal((await verifyStudioQuoteRevisionBinding(bindingEnv,'bad id',current)).status,503);

 // Test the actual warehouse scope adapter with real URL/Request, simulated D1 and proof.
 const warehouse=fs.readFileSync(path.join(__dirname,'../src/routes/warehouse.ts'),'utf8');
 const start=warehouse.indexOf('async function materialProjectProof('),end=warehouse.indexOf('// The public catalog',start);
 assert.ok(start>=0&&end>start);
 const helper=ts.transpileModule(warehouse.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const cases=[
  ['exact scoped','?project=p&dossier=c&generation=g&revision=r',{},200],
  ['page cursor','?project=p&dossier=c&generation=g&revision=r&after=last',{paged:true},200],
  ['wrong project','?project=other&dossier=c&generation=g&revision=r',{},409],
  ['missing project','?dossier=c&generation=g&revision=r',{},409],
  ['missing link','?project=p',{missing:true},409],
  ['database error','?project=p',{dbError:true},503],
  ['revoked proof','?project=p',{proof:{ok:false,status:403}},403],
  ['stale proof','?project=p',{proof:{ok:false,status:409}},409],
  ['wrong proof','?project=p',{proof:{ok:true,mode:'v2',projectId:'x'}},409],
  ['legacy downgrade','?project=p',{proof:{ok:true,mode:'legacy'}},409],
  ['legacy enabled','',{proof:{ok:true,mode:'legacy'}},200],
  ['legacy blocked','',{proof:{ok:false,status:409}},409]
 ];
 for(const [name,q,cfg,expected] of cases){
  let received=null;
  const local={DB:{prepare(sql){if(cfg.dbError)throw Error('db');return {bind(p,actor){assert.equal(p,'p');assert.equal(actor,'a');return {first:async()=>cfg.missing?null:{request_id:'req'}}}}}}};
  const verify=async(_,req,actor,target,internal)=>{received=req.url;assert.equal(target.requestId,'req');assert.equal(actor,'a');assert.equal(internal,true);return cfg.proof??{ok:true,mode:'v2',projectId:'p'}};
  const material=new Function('actorGuard','verifyStudioCommercialDraft',helper+';return materialProjectProof;')('admin guard',verify);
  const result=await material(local,new Request('https://qa.invalid'+q),'p','a',!!cfg.paged);
  assert.equal(result.ok?200:result.status,expected,name);
  if(cfg.paged)assert.equal(new URL(received).searchParams.has('after'),false);
 }
 console.log('PASS 12/12 warehouse scope adapter cases (mock D1/proof)');
 console.log('PASS commercial draft proof: active administrator, project/request/quote ownership, separate draft gate, independent delivery gate and exact ownership');
 console.log('PASS studio commercial proof: flags, scoped service, no fallback, exact identity, revision and legacy');
})().catch(e=>{console.error(e);process.exitCode=1});
