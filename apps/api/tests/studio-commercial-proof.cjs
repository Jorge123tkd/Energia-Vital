const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/studio-commercial-proof.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {verifyStudioCommercialProject}=m.exports;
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
 console.log('PASS studio commercial proof: flags, scoped service, no fallback, exact identity, revision and legacy');
})().catch(e=>{console.error(e);process.exitCode=1});
