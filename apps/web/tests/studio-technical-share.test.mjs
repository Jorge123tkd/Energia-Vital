import test from 'node:test';
import assert from 'node:assert/strict';
import {savedProjects,previewTechnicalRows,reviewTeamChanges,applyTeamChanges,v2ShareSource,scopedTeamEdits} from '../src/lib/studio-technical-share.js';
const manifest={projects:[{id:'p1',name:'Proyecto original',budget:{cost:9999},sites:[{id:'site1',name:'Sede',tasks:[{name:'Colocar soportes',end:'2026-12-01',status:'Pendiente',owner:'private-person',note:'private-note'}],materials:[{id:'m1',name:'Panel',unit:'ud',qty:12,cost:9321,supplier:'secret-supplier',catalogId:'legacy-id',data:'private-photo'}],privateFinance:{profit:100}}]}]};
test('engineering share exposes only typed technical fields, preserves source project id',async()=>{
 assert.deepEqual(savedProjects(manifest),[{id:'p1',name:'Proyecto original'}]);
 const a=await previewTechnicalRows(manifest,'p1');
 assert.equal(a.rows.length,2);
 assert.deepEqual(a.rows[0].body,{title:'Colocar soportes',status:'pending',dueDate:'2026-12-01'});
 assert.deepEqual(a.rows[1].body,{name:'Panel',productId:null,quantity:12,unit:'unit'});
 assert.match(a.rows[0].id,/^task-[a-f0-9]{64}$/);
 assert.match(a.rows[1].id,/^material-[a-f0-9]{64}$/);
 assert.doesNotMatch(JSON.stringify(a),/9321|9999|private-person|private-note|secret-supplier|private-photo|legacy-id/);
 assert.deepEqual(a,await previewTechnicalRows(manifest,'p1'));
});
test('unrecognized units, invalid dates and missing IDs are not silently coerced',async()=>{
 const raw=structuredClone(manifest);raw.projects[0].sites[0].tasks[0].end='2026-02-30';raw.projects[0].sites[0].materials[0].unit='unknown';
 const result=await previewTechnicalRows(raw,'p1');assert.equal(result.rows.length,0);assert.equal(result.skipped.length,2);
 await assert.rejects(previewTechnicalRows(raw,'different'));
 assert.throws(()=>savedProjects({projects:[manifest.projects[0],manifest.projects[0]]}));
});

test('reviewed team edits preserve private costs and unrelated engineering fields',async()=>{
 const original=structuredClone(manifest);
 original.projects[0].sites[0].tasks[0].id='task-original';
 const rows=(await previewTechnicalRows(original,'p1')).rows;
 const records=rows.map(r=>({section_id:r.id,revision:2,body:r.kind==='task'?{title:'Soportes instalados',status:'done',dueDate:'2026-12-03'}:{name:'Panel',productId:'other',quantity:18,unit:'unit'}}));
 const pending=await reviewTeamChanges(original,'p1',records);
 assert.equal(pending.changes.length,2);
 const result=await applyTeamChanges(original,'p1',pending.changes);
 const site=result.snapshot.projects[0].sites[0];
 assert.equal(site.tasks[0].name,'Soportes instalados');assert.equal(site.tasks[0].progress,100);
 assert.equal(site.tasks[0].owner,'private-person');assert.equal(site.materials[0].qty,18);
 assert.equal(site.materials[0].cost,9321);assert.equal(site.materials[0].catalogId,'legacy-id');
 assert.deepEqual(site.privateFinance,{profit:100});
 assert.equal(original.projects[0].sites[0].materials[0].qty,12);
 assert.equal((await reviewTeamChanges(result.snapshot,'p1',records)).changes.length,0);
});
test('legacy task rename requires explicit manual identity migration',async()=>{
 const row=(await previewTechnicalRows(manifest,'p1')).rows[0];
 const changes=(await reviewTeamChanges(manifest,'p1',[{section_id:row.id,revision:2,body:{...row.body,title:'Otro nombre'}}])).changes;
 await assert.rejects(applyTeamChanges(manifest,'p1',changes),/heredada/);
});

test('V2 collaboration only exports stable tasks and unpriced manual materials',async()=>{
 const project={id:'p1',name:'QA',sites:[{id:'s',name:'Sede',tasks:[{id:'t',name:'Instalar',status:'Pendiente',owner:'private-owner'},{name:'legacy'},{id:'dup',name:'duplicate'},{id:'dup',name:'duplicate'}],materials:[
 {id:'manual',name:'Cable',qty:10,unit:'m'},{id:'civil',name:'Perfil',qty:20,unit:'m',civilTakeoffKey:'profiles'},
 {id:'auto',name:'Panel',qty:4,unit:'ud',suggestionKey:'pv'},{id:'catalog',name:'Inversor',qty:1,unit:'ud',catalogId:'sku'},
 {id:'priced',name:'Batería',qty:2,unit:'ud',cost:42},{id:'zero',name:'Caja',qty:1,unit:'ud',unitPrice:0},
 {id:'stale',name:'Soporte',qty:2,unit:'ud',dataStatus:'Desactualizado'},
 {id:'dup',name:'A',qty:1,unit:'ud'},{id:'dup',name:'B',qty:1,unit:'ud'}],
 privateFinance:{confirmed:true,markup:20},files:[{data:{__evAsset:'a'.repeat(64)}}]}]};
 const source=v2ShareSource(project),rows=(await previewTechnicalRows(source,'p1')).rows;
 assert.equal(rows.length,2);
 assert.deepEqual(rows.map(x=>x.kind),['task','material']);
 assert.deepEqual(rows[1].body,{name:'Cable',productId:null,quantity:10,unit:'m'});
 assert.doesNotMatch(JSON.stringify(rows),/private-owner|civil|sku|priced|markup|__evAsset/);
 const records=rows.map(row=>({section_id:row.id,revision:2,body:row.kind==='task'?{...row.body,status:'done'}:{...row.body,quantity:12}}));
 const changes=(await reviewTeamChanges(source,'p1',records)).changes;
 const edits=await scopedTeamEdits(project,records,changes);
 assert.deepEqual(edits.map(x=>x.key),['tasks','materials','privateFinance']);
 const next=structuredClone(project);for(const e of edits)next.sites.find(s=>s.id===e.site)[e.key]=e.value;
 assert.equal(next.sites[0].tasks[0].progress,100);assert.equal(next.sites[0].tasks[0].owner,'private-owner');
 assert.deepEqual(next.sites[0].tasks.slice(1),project.sites[0].tasks.slice(1));
 assert.equal(next.sites[0].materials[0].qty,12);
 assert.deepEqual(next.sites[0].materials.slice(1),project.sites[0].materials.slice(1));
 assert.deepEqual(next.sites[0].files,project.sites[0].files);
 assert.deepEqual(next.sites[0].privateFinance,{confirmed:false,markup:20});
 assert.equal(project.sites[0].materials[0].qty,10);
 assert.equal(project.sites[0].privateFinance.confirmed,true);
 await assert.rejects(scopedTeamEdits(project,[...records,records[0]],changes),/duplicadas/);
 await assert.rejects(scopedTeamEdits(project,records,[changes[0],changes[0]]),/inválida/);
 await assert.rejects(scopedTeamEdits(project,records.map(x=>({...x,revision:3})),changes),/coinciden/);
 const revised=structuredClone(project);revised.sites[0].materials[0].qty=99;
 await assert.rejects(scopedTeamEdits(revised,records,changes),/coinciden/);
 const linked=structuredClone(project);linked.sites[0].materials[0].catalogId='new';
 await assert.rejects(scopedTeamEdits(linked,records,changes),/coinciden/);
 for(const option of [{autoMaterials:true},{materialCosts:{unknown:{cost:2}}}]){
  const p=structuredClone(project);Object.assign(p.sites[0],option);
  assert.equal((await previewTechnicalRows(v2ShareSource(p),'p1')).rows.length,1);
 }
 assert.throws(()=>v2ShareSource({...project,sites:[project.sites[0],project.sites[0]]}),/inválido/);
});
