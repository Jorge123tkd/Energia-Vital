import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMaterialLibrary,parsePackageJSON,MAX_PACKAGE_BYTES} from '../src/lib/proview/material-library.js';
const schema=JSON.parse(readFileSync(new URL('../../../docs/proview/material-package.schema.json',import.meta.url),'utf8'));
const starter=JSON.parse(readFileSync(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
const pack=(materials,extra={})=>JSON.stringify({...starter,materials,...extra});
const material=()=>structuredClone(starter.materials[0]);
test('starter package previews, selectively imports and reimports without duplicates',()=>{
 const lib=createMaterialLibrary(schema),raw=JSON.stringify(starter),preview=lib.preview(raw);
 assert.deepEqual(preview.rows.map(r=>r.status),['new','new','new','new']);
 assert.equal(lib.list().length,0);
 assert.deepEqual(lib.import(raw,[starter.materials[0].id]),{added:1,repeated:0});
 assert.deepEqual(lib.import(raw),{added:3,repeated:1});
 assert.deepEqual(lib.import(raw),{added:0,repeated:4});
 assert.equal(lib.list().length,4);
 const m=material(),reordered=Object.fromEntries(Object.entries(m).reverse());
 assert.equal(lib.preview(pack([reordered])).rows[0].status,'repeated');
 assert.throws(()=>lib.import(raw,['unknown']));
});
test('revisions pin original definitions, historical imports do not replace latest, returned copies are isolated',()=>{
 const lib=createMaterialLibrary(schema),m=material(),r3={...m,revision:3,dimensions:{...m.dimensions,lengthM:5}};
 lib.import(pack([r3]));
 assert.equal(lib.preview(pack([m])).rows[0].status,'historical');lib.import(pack([m]));
 const r4={...r3,revision:4,name:'Nueva variante de longitud'};
 assert.equal(lib.preview(pack([r4])).rows[0].status,'revision');lib.import(pack([r4]));
 assert.equal(lib.list()[0].material.revision,4);
 assert.equal(lib.get(m.id,1).material.dimensions.lengthM,3);
 const copy=lib.get(m.id,1);copy.material.dimensions.lengthM=999;assert.equal(lib.get(m.id,1).material.dimensions.lengthM,3);
 assert.deepEqual(lib.list({allRevisions:true}).map(r=>r.material.revision),[1,3,4]);
});
test('conflict and invalid package reject every change, even when only valid row is selected',()=>{
 const lib=createMaterialLibrary(schema),m=material();lib.import(pack([m]));
 const newM={...m,id:'ev.proview.demo.new'},conflict={...m,name:'Changed'};
 const raw=pack([newM,conflict]);
 assert.deepEqual(lib.preview(raw).rows.map(r=>r.status),['new','conflict']);
 assert.throws(()=>lib.import(raw,[newM.id]),/conflicto/);
 assert.equal(lib.list().length,1);
 assert.throws(()=>lib.import(pack([newM,{...m,revision:2,dimensions:{...m.dimensions,lengthM:0}}])));
 assert.equal(lib.list().length,1);
 assert.throws(()=>lib.import(pack([m,m])),/duplicado/);
 assert.throws(()=>lib.import(pack([m],{license:'Other'})),/conflicto/);
});
test('strict JSON rejects duplicated escaped keys, invalid UTF-8, excessive depth and nonfinite numbers',()=>{
 for(const raw of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"a":{"b":1,"b":2}}','[1,]','{"a":1,}','{"a":1}{}','{"n":1e400}','[01]','['.repeat(26)+'0'+']'.repeat(26)])assert.throws(()=>parsePackageJSON(raw),raw);
 assert.throws(()=>parsePackageJSON(new Uint8Array([0xff])));
 assert.throws(()=>parsePackageJSON(' '.repeat(MAX_PACKAGE_BYTES+1)));
 assert.deepEqual(parsePackageJSON(' {"a":"\\\"","b":[true,null,-1.2e2]} '),{a:'"',b:[true,null,-120]});
});
test('schema rejects missing, unknown, mismatched, out-of-range and inconsistent properties',()=>{
 const lib=createMaterialLibrary(schema),m=material(),pv=structuredClone(starter.materials[3]),steel=structuredClone(starter.materials[1]),roof=structuredClone(starter.materials[2]);
 for(const bad of [{...m,foo:'x'},{...m,geometry:'sphere'},{...m,source:' '},{...m,discipline:'invalid'},{...m,id:'other.material'},{...m,revision:0},{...m,pv:pv.pv},{...pv,unit:'m'},{...pv,pv:undefined},{...pv,pv:{...pv.pv,vocV:1}},{...pv,pv:{...pv.pv,iscA:1}},{...steel,dimensions:{...steel.dimensions,thicknessM:.03}},{...steel,dimensions:{lengthM:6,widthM:.1,heightM:.05}},{...roof,coverage:{usableWidthM:2,usableLengthM:2}}])assert.throws(()=>lib.preview(pack([bad])));
 const changed={...pv,pv:{...pv.pv,stcPowerW:600}};
 assert.ok(lib.preview(pack([changed])).rows[0].warnings.some(w=>w.includes('5%')));
 const unknown={...pv,pv:{...pv.pv,vmpV:null}};assert.ok(lib.preview(pack([unknown])).rows[0].warnings.some(w=>w.includes('incompletos')));
 assert.equal(lib.list().length,0);
 const incompatible=structuredClone(schema);incompatible.$defs.material.properties.name.minSomething=1;assert.throws(()=>createMaterialLibrary(incompatible),/no soportada/);
});
test('500-record import and export roundtrip preserve license and pinned references',()=>{
 const lib=createMaterialLibrary(schema),materials=Array.from({length:500},(_,i)=>({...material(),id:'ev.proview.demo.m'+i}));
 const raw=pack(materials);assert.equal(lib.import(raw).added,500);
 const refs=materials.map(m=>({id:m.id,revision:m.revision}));
 const exported=lib.export({packageId:'ev.proview.export.test',revision:1,title:'Test',refs});
 const other=createMaterialLibrary(schema);assert.equal(other.import(exported).added,500);
 assert.deepEqual(other.list().map(r=>r.material),lib.list().map(r=>r.material));
 assert.throws(()=>lib.preview(pack([...materials,{...material(),id:'ev.proview.demo.extra'}])));
 assert.throws(()=>lib.export({packageId:'ev.proview.export.test',revision:1,title:'Test',refs:[refs[0],refs[0]]}));
});

test('local drafts create immutable revisions and variants, downgrade status and reject stale edits',()=>{
 const lib=createMaterialLibrary(schema),m=material();lib.import(pack([m]));
 const options={id:m.id,baseRevision:m.revision,material:{...m,name:'Edited material',technicalStatus:'reviewed'},packageId:'ev.proview.local.edit',title:'Local edit'};
 const preview=lib.previewDraft(options);assert.equal(preview.rows[0].status,'revision');assert.equal(lib.list().length,1);
 const saved=lib.saveDraft(options);assert.equal(saved.material.revision,2);assert.equal(saved.material.technicalStatus,'preliminary');assert.equal(lib.get(m.id,1).material.name,m.name);
 assert.throws(()=>lib.saveDraft(options),/vigente/);
 const variant={...options,variantId:'ev.proview.local.variant'};
 assert.equal(lib.saveDraft(variant).material.revision,1);assert.throws(()=>lib.saveDraft(variant),/existe/);
 assert.equal(lib.list({allRevisions:true}).length,3);
 const invalid={...options,baseRevision:2,material:{...m,dimensions:{...m.dimensions,lengthM:0}}};
 assert.throws(()=>lib.saveDraft(invalid));assert.equal(lib.list({allRevisions:true}).length,3);
 const copy=lib.get(m.id,2);assert.equal(copy.license,lib.get(m.id,1).license);
});

test('new material and historical recovery preserve identity and every revision on export',()=>{
 const lib=createMaterialLibrary(schema),m={...material(),id:'ev.proview.local.new',name:'Ficha propia'},options={material:m,packageId:'ev.proview.local.new.pack',title:'Ficha propia',license:'CC0-1.0'};
 assert.equal(lib.previewNew(options).rows[0].status,'new');assert.equal(lib.list().length,0);
 const first=lib.saveNew(options);assert.equal(first.material.revision,1);assert.equal(first.material.technicalStatus,'preliminary');
 assert.throws(()=>lib.saveNew(options),/existe/);
 const draft={id:m.id,baseRevision:1,material:{...m,dimensions:{...m.dimensions,lengthM:7}},packageId:'ev.proview.local.changed',title:'Cambio'};
 lib.saveDraft(draft);lib.saveDraft({...draft,baseRevision:2,material:first.material});
 assert.deepEqual(lib.history(m.id).map(r=>r.material.revision),[3,2,1]);assert.equal(lib.history(m.id)[0].material.dimensions.lengthM,m.dimensions.lengthM);
 const other=createMaterialLibrary(schema),packages=lib.exportHistory(m.id,{packageId:'ev.proview.history.test',title:'Historial'});
 for(const raw of packages.reverse())other.import(raw);
 assert.deepEqual(other.history(m.id).map(r=>r.material),lib.history(m.id).map(r=>r.material));
 assert.throws(()=>lib.exportHistory('unknown',{packageId:'ev.proview.history.test',title:'Historial'}));
 const detached=lib.history(m.id);detached[0].material.name='altered';assert.equal(lib.history(m.id)[0].material.name,m.name);
});

test('scene inventory pins revisions, excludes overrides and reports missing definitions',async()=>{
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const {createScene,objectFromMaterial,addObject,editObject}=await import('../src/lib/proview/geometry.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const pv=starter.materials[3],wood=starter.materials[0],position={x:1,y:1,z:1};
 let scene=createScene('inventory-test',20,12);
 scene=addObject(scene,objectFromMaterial(pv,'pv-a',position));
 scene=addObject(scene,objectFromMaterial(pv,'pv-b',position));
 scene=addObject(scene,objectFromMaterial(wood,'wood-a',position));
 let report=inspectSceneMaterials(scene,lib);
 assert.equal(report.nominalPvW,640);assert.equal(report.groups.length,2);assert.equal(report.complete,true);assert.equal(report.technicalApproval,false);
 const row=report.groups.find(r=>r.materialRef.id===wood.id);assert.equal(row.nominalLengthM,3);
 scene=editObject(scene,'pv-b',{dimensions:{...pv.dimensions,lengthM:2}});
 report=inspectSceneMaterials(scene,lib);assert.equal(report.nominalPvW,320);assert.equal(report.overrides.length,1);assert.equal(report.complete,false);
 const empty=createMaterialLibrary(schema);assert.equal(inspectSceneMaterials(scene,empty).missing.length,3);
 lib.saveDraft({id:pv.id,baseRevision:1,material:{...pv,pv:{...pv.pv,stcPowerW:330}},packageId:'ev.proview.test.update',title:'Update'});
 assert.equal(inspectSceneMaterials(scene,lib).nominalPvW,320);
});

test('cut planning accounts for every piece, kerf, trim and remainder',async()=>{
 const {planCuts}=await import('../src/lib/proview/planning.js');
 const pieces=[3,2,1,2.5,2.5].map((lengthM,i)=>({id:'p'+i,lengthM}));
 const p=planCuts({stockLengthM:6,kerfM:.003,trimM:.01,pieces});
 assert.equal(p.bars.flatMap(b=>b.pieces).length,5);
 assert.ok(Math.abs(p.stockCount*6-p.pieceLengthM-p.kerfLossM-p.trimLossM-p.remainingM)<1e-8);
 assert.ok(p.bars.every(b=>b.remainingM>=0));
 assert.throws(()=>planCuts({stockLengthM:6,kerfM:.003,pieces:[{id:'a',lengthM:6}]}));
 assert.throws(()=>planCuts({stockLengthM:6,pieces:[{id:'a',lengthM:1},{id:'a',lengthM:1}]}));
});
test('rectangular PV planning compares orientations and applies atomically to empty scene',async()=>{
 const {planPvRectangle,applyPvRectangle,inspectEnvelopeOverlaps}=await import('../src/lib/proview/planning.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[3],opts={gapM:.05,marginM:.2};
 const p=planPvRectangle({...opts,lengthM:12,widthM:6,moduleLengthM:m.dimensions.lengthM,moduleWidthM:m.dimensions.widthM});
 assert.equal(p.count,Math.max(...p.alternatives.map(a=>a.count)));
 const s=createScene('pv-plan',12,6),ids=Array.from({length:p.count},(_,i)=>'pv-'+i);
 const result=applyPvRectangle(s,m,opts,ids);
 assert.equal(result.scene.objects.length,p.count);assert.equal(s.objects.length,0);
 assert.equal(inspectEnvelopeOverlaps(result.scene).pairs.length,0);
 assert.throws(()=>applyPvRectangle(result.scene,m,opts,ids));
 assert.throws(()=>applyPvRectangle(s,m,opts,ids.slice(1)));
 assert.equal(planPvRectangle({lengthM:1,widthM:1,moduleLengthM:2,moduleWidthM:2}).count,0);
});
