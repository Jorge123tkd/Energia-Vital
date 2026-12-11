const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const root=__dirname;
const quotes=readFileSync(path.join(root,'../src/routes/quotes.ts'),'utf8');
const contracts=readFileSync(path.join(root,'../src/routes/contracts.ts'),'utf8');
const proof=readFileSync(path.join(root,'../src/studio-commercial-proof.ts'),'utf8');
const migration=readFileSync(path.join(root,'../migrations/036_studio_quote_revision_bindings.sql'),'utf8');

function route(source,signature,nextPrefix){
 const start=source.indexOf(signature);
 assert.ok(start>=0,'Missing route '+signature);
 const next=source.indexOf(nextPrefix,start+signature.length);
 return source.slice(start,next<0?source.length:next);
}

test('quote creation and draft editing bind the exact verified V2 revision',()=>{
 const create=route(quotes,"quoteRoutes.post('/requests/:requestId/versions'","\nquoteRoutes.");
 const edit=route(quotes,"quoteRoutes.patch('/:id/draft'","\nquoteRoutes.");
 assert.match(create,/verifyStudioCommercialDraft/);
 assert.match(create,/scopeGuard\.mode==='v2'/);
 assert.match(create,/INSERT INTO studio_quote_revision_bindings/);
 assert.match(create,/scopeGuard\.projectId/);
 assert.match(create,/scopeGuard\.dossier/);
 assert.match(create,/scopeGuard\.generation/);
 assert.match(create,/scopeGuard\.revision/);
 assert.match(edit,/ON CONFLICT\(quote_id\) DO UPDATE/);
 assert.match(edit,/status='draft'/);
 assert.match(edit,/updated_at=\?/);
});

test('submission, review and issue fail closed when the bound Studio revision differs',()=>{
 for(const signature of ["quoteRoutes.patch('/:id/submit'","quoteRoutes.patch('/:id/review'","quoteRoutes.post('/:id/issue'"]){
  assert.match(route(quotes,signature,"\nquoteRoutes."),/verifyStudioQuoteRevisionBinding/);
 }
 assert.match(quotes,/sb\.revision AS studio_revision/);
});

test('contract drafting, approval, signature and delivery require the same bound revision',()=>{
 for(const signature of [
  "contractRoutes.get('/:id/delivery-capability'",
  "contractRoutes.post('/:id/classify'",
  "contractRoutes.post('/:id',async c=>",
  "contractRoutes.post('/:id/approve'",
  "contractRoutes.post('/:id/signed'",
  "contractRoutes.post('/:id/send'"
 ]){
  assert.match(route(contracts,signature,"\ncontractRoutes."),/verifyStudioQuoteRevisionBinding/);
 }
 assert.match(contracts,/sb\.revision AS studio_revision/);
});

test('revision proof compares project, dossier, generation and revision; reviewed binding is immutable',()=>{
 for(const field of ['project_id','dossier_id','generation','revision'])assert.ok(proof.includes('binding.'+field));
 assert.match(proof,/return fail\(409/);
 for(const trigger of ['studio_quote_revision_binding_insert_guard','studio_quote_revision_binding_update_guard','studio_quote_revision_binding_delete_guard','studio_quote_revision_binding_cleanup'])assert.ok(migration.includes(trigger));
 assert.match(migration,/q\.status='draft'/);
 assert.match(migration,/q\.status<>'draft'/);
});

const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const currentProof={ok:true,mode:'v2'},legacyProof={ok:true,mode:'legacy'};
const staleProof={ok:false,status:409,error:'stale'},revokedProof={ok:false,status:403,error:'revoked'};
test('staff decisions check exact revision before and after reading the response',async()=>{
 const start=quotes.indexOf("quoteRoutes.post('/:id/customer-decision'");
 assert.ok(start>=0);
 const body=quotes.slice(quotes.indexOf("async c=>{",start)+10,quotes.indexOf("\n});",start)).replaceAll('c.var.user!.user_id','c.var.user.user_id').replace('r.status as 200|400|404|409|503','r.status');
 const run=new AsyncFunction('c','verifyStudioCommercialDraft','verifyStudioQuoteRevisionBinding','validId','recordQuoteDecision',body);
 for(const [label,proofs,bindings,status,writes] of [
  ['valid V2',[currentProof,currentProof],[null,null],200,1],
  ['stale at entry',[currentProof],[staleProof],409,0],
  ['stale after body',[currentProof,currentProof],[null,staleProof],409,0],
  ['revoked after body',[currentProof,revokedProof],[null],403,0],
  ['legacy bound',[legacyProof],[staleProof],409,0],
  ['legacy unbound',[legacyProof],[null],200,1]
 ]){
  let i=0,j=0,n=0;
  const c={env:{},req:{raw:{},param:()=>'q',json:async()=>({decision:'accept'})},var:{user:{user_id:'a'}},json:(v,status)=>({v,status})};
  const result=await run(c,async()=>proofs[i++],async()=>bindings[j++],()=>true,async()=>{n++;return {status:200}});
  assert.equal(result.status,status,label);assert.equal(n,writes,label);
 }
});
test('signed upload rechecks scope and binding before publishing the signature row',async()=>{
 const signed=route(contracts,"contractRoutes.post('/:id/signed'","\ncontractRoutes.");
 const start=signed.indexOf(' const finalGuard=await verifyStudioCommercialDraft');
 const end=signed.indexOf("\n try{await c.env.DB.prepare('INSERT INTO service_contract_signatures",start);
 assert.ok(start>signed.indexOf('await c.env.BUCKET.put(key,bytes')&&end>start);
 const run=new AsyncFunction('c','actor','quoteId','key','verifyStudioCommercialDraft','verifyStudioQuoteRevisionBinding',signed.slice(start,end)+'\nreturn {status:201};');
 for(const [label,proof,binding,status,deletes] of [
  ['valid',currentProof,null,201,0],['revision changed',currentProof,staleProof,409,1],
  ['permission revoked',revokedProof,null,403,1],['legacy bound',legacyProof,staleProof,409,1],
  ['legacy unbound',legacyProof,null,201,0],['DB unavailable',{ok:false,status:503,error:'unavailable'},null,503,1]
 ]){
  const deleted=[];const c={env:{BUCKET:{delete:async key=>{deleted.push(key)}}},req:{raw:{}},json:(v,status)=>({v,status})};
  const result=await run(c,'a','q','private-test',async()=>proof,async()=>binding);
  assert.equal(result.status,status,label);assert.deepEqual(deleted,deletes?['private-test']:[],label);
 }
});
