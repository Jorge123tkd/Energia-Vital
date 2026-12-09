const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/studio-commercial-proof.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {verifyStudioCommercialProject,verifyStudioCommercialDraft}=m.exports;
(async()=>{
 const proof={purpose:'studio-commercial-v2',actor:'a',scope:'@company',dossier:'c',generation:'g',revision:'r',project:{id:'p',name:'QA'}};
 const calls=[];let reply=proof,status=200;
 const env={STUDIO_COMMERCIAL_V2_ENABLED:'true',STUDIO_API:{fetch:async r=>{calls.push(r);return Response.json(reply,{status})}}};
 const request=(q='?dossier=c&generation=g&revision=r')=>new Request('https://qa.invalid/project/p/direct'+q,{headers:{Authorization:'Bearer QA'}});
 const check=(req=request(),options=env,requireV2=false)=>verifyStudioCommercialProject(options,req,'p','a',requireV2);
 assert.deepEqual(await check(),{ok:true,mode:'v2'});assert.equal(new URL(calls[0].url).searchParams.get('view'),'commercial-proof');assert.equal(calls[0].headers.get('Authorization'),'Bearer QA');
 for(const q of ['?dossier=c&generation=g','?dossier=c&generation=g&revision=r&revision=x','?dossier=c&generation=g&revision=%2F','?foo=bar'])assert.equal((await check(request(q))).status,400);
 let before=calls.length;assert.equal((await check(request(),{...env,STUDIO_COMMERCIAL_V2_ENABLED:'false'})).status,403);assert.equal(calls.length,before);
 for(const wrong of [{actor:'b'},{scope:'private'},{dossier:'other'},{generation:'old'},{revision:'old'},{project:{id:'other',name:'QA'}},{purpose:'warehouse-link-v1'}]){reply={...proof,...wrong};assert.equal((await check()).status,503)}
 reply=proof;for(const code of [401,403,404,409,503]){status=code;assert.equal((await check()).status,[401,403,404].includes(code)?403:code)}
 status=200;reply={purpose:'warehouse-link-v1',actor:'a',project:{id:'p'}};assert.deepEqual(await check(request('')),{ok:true,mode:'legacy'});assert.equal((await check(request(''),env,true)).status,400);
 reply=proof;status=200;let admin=true,linked=true;const dbCalls=[];
 const draftEnv={...env,STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'true',DB:{prepare(sql){return {bind(...args){dbCalls.push({sql,args});return {first:async()=>sql.includes('admin_users')?(admin?{id:'a'}:null):(linked?{request_id:'req'}:null)}}}}}};
 const scopedRequest=request('?project=p&dossier=c&generation=g&revision=r');
 const draft=(target={requestId:'req'},allowed=true,req=scopedRequest,e=draftEnv)=>verifyStudioCommercialDraft(e,req,'a',target,allowed);
 assert.deepEqual(await draft(),{ok:true,mode:'v2'});assert.deepEqual(dbCalls.at(-1).args,['p','req']);
 assert.deepEqual(await draft({quoteId:'q'}),{ok:true,mode:'v2'});assert.deepEqual(dbCalls.at(-1).args,['p','q']);assert.match(dbCalls.at(-1).sql,/commercial_quote_versions/);
 assert.equal((await draft({quoteId:'q'},false)).status,403);
 const deliveryEnv={...draftEnv,STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED:'true'};
 assert.deepEqual(await draft({quoteId:'q'},false,scopedRequest,deliveryEnv),{ok:true,mode:'v2'});
 assert.equal((await draft({quoteId:'q'},false,scopedRequest,{...deliveryEnv,STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'false'})).status,403);
 assert.equal((await draft({quoteId:'q'},false,scopedRequest,{...deliveryEnv,STUDIO_COMMERCIAL_V2_ENABLED:'false'})).status,403);
 linked=false;assert.equal((await draft({quoteId:'foreign'},false,scopedRequest,deliveryEnv)).status,409);linked=true;
 assert.equal((await draft({quoteId:'q'},true,scopedRequest,{...draftEnv,STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED:'false'})).status,403);
 assert.equal((await draft({quoteId:'q'},true,request('?project=p'))).status,400);
 admin=false;assert.equal((await draft()).status,403);admin=true;
 linked=false;assert.equal((await draft()).status,409);linked=true;
 reply={...proof,revision:'old'};assert.equal((await draft()).status,503);reply=proof;
 assert.deepEqual(await draft({quoteId:'q'},false,request('')),{ok:true,mode:'legacy'});
 console.log('PASS commercial draft proof: active administrator, project/request/quote ownership, separate draft gate, independent delivery gate and exact ownership');
 console.log('PASS studio commercial proof: flags, scoped service, no fallback, exact identity, revision and legacy');
})().catch(e=>{console.error(e);process.exitCode=1});
