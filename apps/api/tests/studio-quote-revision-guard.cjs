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
