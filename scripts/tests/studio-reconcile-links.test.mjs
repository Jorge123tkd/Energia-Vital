import assert from 'node:assert/strict';
import {reconcileLinks} from '../studio-reconcile-links.mjs';
const links={format:'bonaire-links-v1',capture:'qa1',complete:true,items:[{project_id:'p1',request_id:'r1',status:'approved'},{project_id:'p2',request_id:'r2',status:'completed'},{project_id:'p3',request_id:'r3',status:'pending'}]};
const index={format:'studio-index-v2',capture:'qa1',complete:true,scope:'@company',generation:'g1',items:[{project_id:'p1',dossier_id:'c1',revision:'r0',generation:'g1',archived:false,deleted:false},{project_id:'p3',dossier_id:'c2',revision:'r2',generation:'g1',archived:true,deleted:false}]};
const result=reconcileLinks(links,index);assert.equal(result.blocking,1);assert.equal(result.matched,1);assert.equal(result.active,2);assert.deepEqual(result.issues.map(v=>[v.reason,v.blocking]),[['missing-project',false],['archived-dossier',true]]);
assert.equal(reconcileLinks({...links,items:links.items.slice(0,2)},index).readyForReview,true);
assert.throws(()=>reconcileLinks(links,{...index,capture:'qa2'}));assert.throws(()=>reconcileLinks(links,{...index,complete:false}));assert.throws(()=>reconcileLinks(links,{...index,items:[...index.items,index.items[0]]}));assert.throws(()=>reconcileLinks({...links,items:[...links.items,{...links.items[0],project_id:'p4'}]},index));
assert.equal(reconcileLinks(links,{...index,items:[index.items[0],{...index.items[1],archived:false,deleted:true}]}).issues[1].reason,'retired-dossier');
console.log('PASS reconciliation: active and historical links, archived/retired/missing, duplicates and mismatched captures');
