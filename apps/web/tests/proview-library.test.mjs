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

test('polygon PV placement respects concave boundary and tilted geometry',async()=>{
 const {planPvTerrain,applyPvTerrain}=await import('../src/lib/proview/pv-engineering.js');
 const {createScene,validateScene,objectVertices}=await import('../src/lib/proview/geometry.js');
 const s=validateScene({...createScene('polygon-pv',10,10),terrain:{vertices:[{x:0,y:0},{x:10,y:0},{x:10,y:4},{x:4,y:4},{x:4,y:10},{x:0,y:10}]}});
 const m=starter.materials[3],options={tiltDeg:20,marginM:.2,gapM:.05,baseHeightM:1};
 const p=planPvTerrain(s,m,options);assert.ok(p.count>0);
 const placed=applyPvTerrain(s,m,options,Array.from({length:p.count},(_,i)=>'pv-'+i));
 for(const o of placed.scene.objects)for(const v of objectVertices(o)){assert.ok(v.x>=.2-1e-8&&v.y>=.2-1e-8&&v.x<=9.8+1e-8&&v.y<=9.8+1e-8);assert.ok(v.x<=3.8+1e-8||v.y<=3.8+1e-8);assert.ok(v.z>=1-1e-8)}
 assert.throws(()=>applyPvTerrain(placed.scene,m,options,[]));
});
test('string screening fails closed on unknown coefficients and checks voltage bounds',async()=>{
 const {screenStrings}=await import('../src/lib/proview/pv-engineering.js');
 const opts={moduleCount:20,minCellC:0,maxCellC:70,maxDcV:600,mpptMinV:200,mpptMaxV:500};
 assert.equal(screenStrings({...opts,pv:starter.materials[3].pv}).status,'incomplete');
 const p=screenStrings({...opts,pv:{vocV:40,vmpV:32,tempCoeffVocPctPerC:-.3,tempCoeffVmpPctPerC:-.4,maxSystemVoltageV:600}});
 assert.ok(p.exactOptions.length>0);assert.equal(p.technicalApproval,false);
 for(const x of p.exactOptions){assert.equal(x.series*x.parallelStrings,20);assert.ok(x.vocColdV<=600&&x.vmpHotV>=200&&x.vmpColdV<=500)}
});
test('rectangular frame generates traceable posts and beams and rejects unsuitable stock',async()=>{
 const {planRectangularFrame,applyRectangularFrame}=await import('../src/lib/proview/structures.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const s=createScene('frame',12,8),m=starter.materials[1],opts={lengthM:6,widthM:4,heightM:3,bays:2};
 const p=planRectangularFrame(s,{post:m,beam:m},opts);assert.equal(p.memberCount,13);assert.equal(p.technicalApproval,false);
 const ids=Array.from({length:13},(_,i)=>'frame-'+i),a=applyRectangularFrame(s,{post:m,beam:m},opts,ids);
 assert.equal(a.scene.objects.length,13);assert.equal(s.objects.length,0);
 assert.deepEqual(a.cuts.flatMap(c=>c.bars.flatMap(b=>b.pieces.map(q=>q.id))).sort(),[...ids].sort());
 assert.throws(()=>planRectangularFrame(s,{post:m,beam:m},{...opts,widthM:7}));
});

test('portable project preserves exact material revisions and isolates restore',async()=>{
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const m=starter.materials[0];let scene=createScene('portable-project',12,8);
 scene=addObject(scene,objectFromMaterial(m,'original',{x:2,y:2,z:1}));
 const changed=lib.saveDraft({id:m.id,baseRevision:m.revision,material:{...m,dimensions:{...m.dimensions,lengthM:5}},packageId:'ev.proview.test.portable',title:'Nueva revisión'}).material;
 scene=addObject(scene,objectFromMaterial(changed,'changed',{x:6,y:2,z:1}));
 const raw=encodeProject(scene,lib),restored=decodeProject(raw,schema);
 assert.deepEqual(restored.scene,scene);assert.equal(restored.library.list({allRevisions:true}).length,2);
 assert.deepEqual(restored.library.get(m.id,m.revision).material,m);
 assert.deepEqual(restored.library.get(m.id,changed.revision).material,changed);
 const missing=JSON.parse(raw);missing.packages.pop();assert.throws(()=>decodeProject(JSON.stringify(missing),schema),/faltan referencias/);
 const duplicate=JSON.parse(raw);duplicate.packages.push(duplicate.packages[0]);assert.throws(()=>decodeProject(JSON.stringify(duplicate),schema),/duplicada/);
 assert.throws(()=>encodeProject(scene,createMaterialLibrary(schema)),/Falta ficha/);
 assert.equal(lib.list().length,4);
});

test('manual sun projects ground shadows opposite azimuth and excludes below-ground objects',async()=>{
 const {groundShadows,sunVector}=await import('../src/lib/proview/solar-shadows.js');
 const {createScene,objectFromMaterial,addObject,editObject}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[0],o={...objectFromMaterial(m,'post',{x:5,y:5,z:1.5}),dimensions:{lengthM:.1,widthM:.1,heightM:3}};
 const s=addObject(createScene('shadow-test',20,20),o);
 for(const [elevationDeg,expected] of [[45,3],[30,3*Math.sqrt(3)]]){
  const r=groundShadows(s,{azimuthDeg:90,elevationDeg});
  assert.equal(r.shadows.length,1);
  assert.ok(Math.abs(Math.min(...r.shadows[0].polygon.map(p=>p.x))-(4.95-expected))<1e-8);
 }
 assert.equal(groundShadows(s,{azimuthDeg:90,elevationDeg:-1}).shadows.length,0);
 assert.equal(groundShadows(s,{azimuthDeg:90,elevationDeg:.5}).status,'near-horizon');
 assert.deepEqual(groundShadows(editObject(s,'post',{position:{x:5,y:5,z:0}}),{azimuthDeg:0,elevationDeg:45}).excluded,['post']);
 assert.ok(Math.abs(sunVector(90,0).x-1)<1e-9);
 assert.throws(()=>sunVector(0,91));
});

test('astronomical sun follows equinox and solstice geometry and validates UTC',async()=>{
 const {solarPosition}=await import('../src/lib/proview/solar-position.js');
 const eq=solarPosition({utc:'2026-03-20T12:00:00Z',latitude:0,longitude:0});
 assert.ok(eq.elevationDeg>85);
 const summer=solarPosition({utc:'2026-06-21T12:00:00Z',latitude:23.44,longitude:0});
 assert.ok(summer.elevationDeg>88);
 const winter=solarPosition({utc:'2026-12-21T12:00:00Z',latitude:23.44,longitude:0});
 assert.ok(winter.elevationDeg>42&&winter.elevationDeg<44);
 const midnight=solarPosition({utc:'2026-03-20T00:00:00Z',latitude:0,longitude:0});
 assert.equal(midnight.aboveHorizon,false);
 assert.throws(()=>solarPosition({utc:'2026-02-30T12:00:00Z',latitude:0,longitude:0}));
 assert.throws(()=>solarPosition({utc:'2026-03-20T12:00:00',latitude:0,longitude:0}));
 assert.throws(()=>solarPosition({utc:'2026-03-20T12:00:00Z',latitude:91,longitude:0}));
});

test('panel shading distinguishes obstruction, unobstructed face and no direct sun',async()=>{
 const {samplePanelShading,estimateDailyEnergy}=await import('../src/lib/proview/solar-analysis.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[3],panel=objectFromMaterial(m,'panel',{x:5,y:5,z:1});
 const s=addObject(createScene('shade-panel',20,20),panel);
 assert.equal(samplePanelShading(s,{azimuthDeg:90,elevationDeg:90}).panels[0].shadeFraction,0);
 const blocker={...objectFromMaterial(starter.materials[0],'blocker',{x:5,y:5,z:4}),dimensions:{lengthM:5,widthM:5,heightM:1}};
 const shaded=addObject(s,blocker);
 assert.equal(samplePanelShading(shaded,{azimuthDeg:90,elevationDeg:90}).panels[0].shadeFraction,1);
 assert.equal(samplePanelShading(shaded,{azimuthDeg:90,elevationDeg:-1}).panels.length,0);
 assert.equal(estimateDailyEnergy({nominalW:12000,hsp:5,performanceRatio:.8}).dailyKWh,48);
 assert.throws(()=>estimateDailyEnergy({nominalW:12000,hsp:5,performanceRatio:1.2}));
});

test('Studio ProView session preserves other installations and retries exact write after lost acknowledgement',async()=>{
 const {createStudioProViewSession}=await import('../src/lib/proview/studio-adapter.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'dossier-1',project:'project-1',generation:'generation-1',site:'site-1'};
 const lib=createMaterialLibrary(schema),raw=encodeProject(createScene('design-1',12,8),lib);
 const original={dossier:scope.dossier,generation:scope.generation,revision:'rev-1',project:{id:scope.project,companyId:scope.dossier,sites:[{id:'site-1',name:'Primary',files:[{data:{__evAsset:'a'.repeat(64)}}],budget:[{cost:15}]},{id:'site-2',name:'Secondary',opaque:{x:1}}]}};
 let authorized=true,n=0,attempts=[];
 const session=createStudioProViewSession({scope,schema,authorize:()=>authorized,uuid:()=> 'operation-'+(++n),request:async(method,target,bytes)=>{
  assert.deepEqual(target,scope);if(method==='GET')return structuredClone(original);
  attempts.push(bytes);if(attempts.length===1)throw Error('ACK lost');
  const payload=JSON.parse(bytes);return {ok:true,revision:payload.revision,currentRevision:payload.revision};
 }});
 assert.equal((await session.load()).revision,'rev-1');
 await assert.rejects(session.save(raw),/ACK lost/);
 assert.equal(session.status().pending,true);
 await assert.rejects(session.load(),/pendiente/);
 await assert.rejects(session.save(raw+' '),/pendiente/);
 const result=await session.save(raw);assert.equal(attempts[0],attempts[1]);
 const payload=JSON.parse(attempts[1]);assert.deepEqual(payload.project.sites[1],original.project.sites[1]);
 assert.deepEqual(payload.project.sites[0].files,original.project.sites[0].files);
 assert.deepEqual(payload.project.sites[0].budget,original.project.sites[0].budget);
 assert.equal(original.project.sites[0].proview,undefined);assert.equal(result.conflict,false);
 authorized=false;await assert.rejects(session.save(raw),/no autorizado/);
});
test('Studio ProView session blocks stale writes until explicit reload',async()=>{
 const {createStudioProViewSession}=await import('../src/lib/proview/studio-adapter.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'},raw=encodeProject(createScene('design',5,5),createMaterialLibrary(schema));
 const base={dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1'}]}};
 let writes=0,n=0;
 const s=createStudioProViewSession({scope,schema,authorize:()=>true,uuid:()=> 'u'+(++n),request:async(method)=>{if(method==='GET')return structuredClone(base);writes++;throw Object.assign(Error('Conflict'),{status:409})}});
 await s.load();await assert.rejects(s.save(raw),/Conflict/);assert.equal(s.status().blocked,true);
 await assert.rejects(s.save(raw),/Recarga/);assert.equal(writes,1);
 await s.load();assert.equal(s.status().blocked,false);s.close();await assert.rejects(s.load(),/no autorizado/);
});

test('ProView QA transport is opt-in, uses scoped Studio route and checks authorization after response',async()=>{
 const {createStudioProViewTransport}=await import('../src/lib/proview/studio-adapter.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 let allowed=true,calls=[];
 const options={auth:()=>({'Authorization':'Bearer synthetic-test'}),authorize:s=>allowed&&s.site==='s1',apiRequest:async(path,opts)=>{calls.push({path,opts});return {ok:true}}};
 assert.throws(()=>createStudioProViewTransport(options),/deshabilitado/);
 const request=createStudioProViewTransport({...options,qaEnabled:true});
 await request('GET',scope);
 assert.equal(calls[0].path,'/api/studio/v2/engineering/dossiers/d1/projects/p1?generation=g1');
 assert.equal(calls[0].opts.cache,'no-store');assert.equal(calls[0].opts.body,undefined);
 await request('PUT',scope,'{"synthetic":true}');assert.equal(calls[1].opts.body,'{"synthetic":true}');
 await assert.rejects(request('PUT',scope,''),/inválida/);
 await assert.rejects(request('GET',{...scope,site:'other'}),/no autorizada/);
 const revoked=createStudioProViewTransport({...options,qaEnabled:true,apiRequest:async()=>{allowed=false;return {ok:true}}});
 await assert.rejects(revoked('GET',scope),/cambió/);
 assert.equal(calls.length,2);
});

test('axonometric projection retains terrain and object identity without changing the scene',async()=>{
 const {projectAxonometric}=await import('../src/lib/proview/view3d.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[0],scene=addObject(createScene('view-test',12,8),objectFromMaterial(m,'member',{x:5,y:4,z:2}));
 const before=JSON.stringify(scene),a=projectAxonometric(scene),b=projectAxonometric(scene,{azimuthDeg:35,elevationDeg:55});
 assert.equal(a.terrain.length,4);assert.equal(a.faces.length,3);
 assert.ok(a.faces.every(f=>f.objectId==='member'&&f.polygon.length===4&&f.polygon.every(p=>Number.isFinite(p.u)&&Number.isFinite(p.v))));
 assert.notDeepEqual(a,b);assert.equal(JSON.stringify(scene),before);
 assert.ok(projectAxonometric(scene,{elevationDeg:0}).faces.length>0);
 assert.throws(()=>projectAxonometric(scene,{elevationDeg:91}));
});
test('inventory proposals preserve material revisions and compare quantities without mutation',async()=>{
 const {proposeInventory,compareInventoryProposals}=await import('../src/lib/proview/inventory-proposal.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const m=starter.materials.find(x=>x.unit==='ud');assert.ok(m);
 const a=addObject(createScene('proposal-test',20,20),objectFromMaterial(m,'first',{x:5,y:5,z:2}));
 const b=addObject(a,objectFromMaterial(m,'second',{x:8,y:5,z:2}));
 const p=proposeInventory(a,lib),q=proposeInventory(b,lib),d=compareInventoryProposals(p,q);
 assert.equal(p.items.length,1);assert.equal(p.items[0].quantity,1);assert.equal(q.items[0].quantity,2);
 assert.deepEqual(p.items[0].materialRef,{id:m.id,revision:m.revision});
 assert.equal(d.changed.length,1);assert.equal(d.added.length,0);assert.equal(d.requiresConfirmation,true);
 assert.equal(compareInventoryProposals(q,p).changed[0].after.quantity,1);
});

test('Studio inventory transfer is additive, scoped and idempotent after confirmation',async()=>{
 const {prepareInventoryTransfer}=await import('../src/lib/proview/studio-inventory.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const m=starter.materials.find(x=>x.unit==='ud');assert.ok(m);
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 const scene=addObject(createScene('design',20,20),objectFromMaterial(m,'first',{x:5,y:5,z:2}));
 const manual={id:'manual',name:'Material manual',qty:2,unit:'ud',cost:150};
 const project={id:'p1',companyId:'d1',sites:[{id:'s1',materials:[manual],materialCosts:{manual:{cost:150}},budget:[{qty:2,cost:150}]},{id:'s2',materials:[]}]};
 let n=0;const run=(p,s=scene,context=scope)=>prepareInventoryTransfer({project:p,scope:context,scene:s,library:lib,uuid:()=> 'pv-'+(++n)});
 const initial=run(project);assert.equal(initial.added.length,1);assert.deepEqual(initial.change.value[0],manual);assert.equal(project.sites[0].materials.length,1);
 const confirmed=structuredClone(project);confirmed.sites[0].materials=initial.change.value;
 const repeat=run(confirmed);assert.equal(repeat.added.length,0);assert.equal(repeat.unchanged.length,1);
 const expanded=addObject(scene,objectFromMaterial(m,'second',{x:8,y:5,z:2}));
 const delta=run(confirmed,expanded);assert.equal(delta.changed.length,1);assert.equal(delta.changed[0].proposedQty,2);assert.equal(delta.change.value[1].qty,1);
 const empty=run(confirmed,createScene('design',20,20));assert.equal(empty.removed.length,1);assert.equal(empty.change.value.length,2);
 assert.throws(()=>run(project,scene,{...scope,project:'foreign'}),/ajeno/);
 assert.equal(initial.automaticPriceChange,false);assert.equal(initial.automaticRemoval,false);
});

test('synthetic CAS server persists once after lost ACK and refuses competing stale writes',async()=>{
 const {createStudioProViewSession}=await import('../src/lib/proview/studio-adapter.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 const library=createMaterialLibrary(schema),raw=encodeProject(createScene('design',5,5),library),next=encodeProject(createScene('design',6,5),library);
 let server={dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1',materials:[{id:'manual',qty:5}]},{id:'s2',notes:'keep'}]}};
 const operations=new Map();let writes=0,sequence=0,drop=true;
 const uuid=()=> 'unique-'+(++sequence);
 async function request(method,target,bytes){
  assert.deepEqual(target,scope);
  if(method==='GET')return structuredClone(server);
  const payload=JSON.parse(bytes),prior=operations.get(payload.operationId);
  if(prior){assert.equal(prior.bytes,bytes);return {ok:true,revision:prior.revision,currentRevision:server.revision}}
  if(payload.expected!==server.revision)throw Object.assign(Error('Conflicto CAS'),{status:409});
  server={...server,project:structuredClone(payload.project),revision:payload.revision};
  operations.set(payload.operationId,{bytes,revision:payload.revision});writes++;
  if(drop){drop=false;throw Error('ACK lost after commit')}
  return {ok:true,revision:server.revision,currentRevision:server.revision};
 }
 const create=()=>createStudioProViewSession({scope,schema,request,authorize:()=>true,uuid});
 const a=create(),b=create();await a.load();await b.load();
 await assert.rejects(a.save(raw),/ACK lost/);assert.equal(writes,1);
 assert.equal(server.project.sites[0].proview,raw);
 await assert.rejects(b.save(next),/Conflicto CAS/);assert.equal(b.status().blocked,true);
 assert.equal((await a.save(raw)).conflict,false);assert.equal(writes,1);
 assert.equal((await b.load()).design.scene.terrain.lengthM,5);
 await b.save(next);assert.equal(writes,2);
 assert.deepEqual(server.project.sites[0].materials,[{id:'manual',qty:5}]);
 assert.deepEqual(server.project.sites[1],{id:'s2',notes:'keep'});
 await assert.rejects(a.save(raw),/Conflicto CAS/);
 assert.throws(()=>createStudioProViewSession({scope:{...scope,extra:'bad'},schema,request,authorize:()=>true,uuid}),/Contexto/);
});
test('closing or revoking access during a pending read prevents loading stale private data',async()=>{
 const {createStudioProViewSession}=await import('../src/lib/proview/studio-adapter.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 let resolve;const response=new Promise(r=>resolve=r);
 const session=createStudioProViewSession({scope,schema,authorize:()=>true,request:()=>response});
 const pending=session.load();await assert.rejects(session.load(),/Operación en curso/);
 session.close();resolve({dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1'}]}});
 await assert.rejects(pending,/no autorizado/);assert.equal(session.status().revision,null);
});

test('Studio aggregate write limit uses UTF-8 bytes and never sends oversized projects',async()=>{
 const {encodeStudioProjectWrite,MAX_STUDIO_PROJECT_WRITE_BYTES,createStudioProViewTransport,createStudioProViewSession}=await import('../src/lib/proview/studio-adapter.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const overhead=JSON.stringify({note:''}).length;
 assert.equal(new TextEncoder().encode(encodeStudioProjectWrite({note:'a'.repeat(MAX_STUDIO_PROJECT_WRITE_BYTES-overhead)})).length,MAX_STUDIO_PROJECT_WRITE_BYTES);
 const large='é'.repeat(MAX_STUDIO_PROJECT_WRITE_BYTES/2);
 assert.throws(()=>encodeStudioProjectWrite({note:large}),e=>e.status===413);
 let calls=0;
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 const request=createStudioProViewTransport({qaEnabled:true,authorize:()=>true,auth:()=>({}),apiRequest:async()=>{calls++;return {ok:true}}});
 await assert.rejects(request('PUT',scope,JSON.stringify({note:large})),e=>e.status===413);
 assert.equal(calls,0);
 const raw=encodeProject(createScene('design',5,5),createMaterialLibrary(schema));
 const session=createStudioProViewSession({scope,schema,authorize:()=>true,request:async(method)=>{if(method==='PUT'){calls++;throw Error('Unexpected PUT')}return {dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1',notes:large}]}}}});
 await session.load();
 await assert.rejects(session.save(raw),e=>e.status===413);
 assert.equal(session.status().pending,false);
 assert.equal(session.status().busy,false);
 assert.equal(calls,0);
});

test('ProView private asset preparation stores only a digest in project and retrieves only the chosen design',async()=>{
 const {prepareStudioDesignAssetWrite,readStudioDesignAsset}=await import('../src/lib/proview/studio-design-assets.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'},lib=createMaterialLibrary(schema);
 const raw=encodeProject(createScene('design',5,5),lib);
 const base={dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1',files:[{data:{__evAsset:'a'.repeat(64)}}],budget:[{cost:5}]},{id:'s2',proview:{__evAsset:'b'.repeat(64)}}]}};
 let n=0;const p=await prepareStudioDesignAssetWrite({result:base,scope,expected:'r1',raw,schema,uuid:()=> 'u'+(++n)});
 assert.match(p.hash,/^[a-f0-9]{64}$/);assert.deepEqual(p.payload.project.sites[0].proview,{__evAsset:p.hash});
 assert.match(p.asset.data,/^data:application\/json;base64,/);
 assert.deepEqual(p.payload.project.sites[0].files,base.project.sites[0].files);
 assert.deepEqual(p.payload.project.sites[1],base.project.sites[1]);
 assert.equal(base.project.sites[0].proview,undefined);assert.ok(!p.bytes.includes(p.asset.data));
 const saved={...base,revision:p.payload.revision,project:p.payload.project};
 const calls=[];const request=async path=>{calls.push(path);return {data:p.asset.data}};
 const result=await readStudioDesignAsset({result:saved,scope,schema,request,authorize:()=>true});
 assert.equal(result.design.scene.terrain.lengthM,5);
 assert.deepEqual(calls,['/api/studio/v1/engineering/assets/'+p.hash]);
 await assert.rejects(readStudioDesignAsset({result:saved,scope,schema,request:async()=>({data:p.asset.data+'A'}),authorize:()=>true}),/Integridad/);
 let allowed=true;
 await assert.rejects(readStudioDesignAsset({result:saved,scope,schema,request:async()=>{allowed=false;return {data:p.asset.data}},authorize:()=>allowed}),/no autorizada/);
 await assert.rejects(prepareStudioDesignAssetWrite({result:base,scope,expected:'stale',raw,schema}),e=>e.status===409);
 const legacy=structuredClone(base);legacy.project.sites[0].proview=raw;
 const old=await readStudioDesignAsset({result:legacy,scope,schema,request:async()=>{throw Error('No download')},authorize:()=>true});
 assert.equal(old.design.scene.terrain.widthM,5);
});

test('private design session verifies asset before CAS, retries identical bytes and never duplicates acknowledged upload',async()=>{
 const {createStudioDesignAssetSession}=await import('../src/lib/proview/studio-design-assets.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 const raw=encodeProject(createScene('design',12,8),createMaterialLibrary(schema));
 let server={dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1',materials:[]},{id:'s2',notes:'keep'}]}};
 const assets=new Map(),receipts=new Map(),writes=[],calls=[];let n=0,dropAsset=true,dropProject=true,allowed=true;
 const request=async(method,path,bytes)=>{
  calls.push({method,path});
  if(path.includes('/assets/')){
   const hash=path.split('/').at(-1);
   if(method==='GET')return {data:assets.get(hash)};
   const {data}=JSON.parse(bytes);if(assets.has(hash))assert.equal(assets.get(hash),data);assets.set(hash,data);
   if(dropAsset){dropAsset=false;throw Error('asset ACK lost')}return {ok:true,hash};
  }
  if(method==='GET')return structuredClone(server);
  writes.push(bytes);const p=JSON.parse(bytes),old=receipts.get(p.operationId);
  if(old){assert.equal(old.bytes,bytes);return {ok:true,revision:p.revision,currentRevision:server.revision}}
  if(p.expected!==server.revision)throw Object.assign(Error('CAS conflict'),{status:409});
  assert.ok(assets.has(p.project.sites[0].proview.__evAsset));
  server={...server,project:p.project,revision:p.revision};receipts.set(p.operationId,{bytes});
  if(dropProject){dropProject=false;throw Error('project ACK lost')}return {ok:true,revision:p.revision,currentRevision:p.revision};
 };
 const options={scope,schema,request,authorize:()=>allowed,uuid:()=> 'op-'+(++n)};
 assert.throws(()=>createStudioDesignAssetSession(options),/deshabilitado/);
 const a=createStudioDesignAssetSession({...options,qaEnabled:true});
 await a.load();await assert.rejects(a.save(raw),/asset ACK lost/);assert.equal(writes.length,0);assert.equal(a.status().pending,true);
 await assert.rejects(a.save(raw),/project ACK lost/);assert.equal(writes.length,1);
 await assert.rejects(a.save(raw+' '),/pendiente/);
 await a.save(raw);assert.equal(writes.length,2);assert.equal(writes[0],writes[1]);
 assert.equal(receipts.size,1);assert.equal(assets.size,1);
 assert.equal(calls.filter(c=>c.method==='PUT'&&c.path.includes('/assets/')).length,2);
 assert.deepEqual(server.project.sites[1],{id:'s2',notes:'keep'});
 assert.equal((await a.load()).design.scene.terrain.lengthM,12);
 allowed=false;await assert.rejects(a.load(),/no autorizada/);
});
test('unconfirmed private asset never advances project revision',async()=>{
 const {createStudioDesignAssetSession}=await import('../src/lib/proview/studio-design-assets.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 let projectWrites=0;
 const session=createStudioDesignAssetSession({scope,schema,qaEnabled:true,authorize:()=>true,request:async(method,path)=>{
  if(method==='GET')return {dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1'}]}};
  if(path.includes('/assets/'))return {ok:true,hash:'wrong'};
  projectWrites++;throw Error('unexpected project PUT');
 }});
 await session.load();
 await assert.rejects(session.save(encodeProject(createScene('d',5,5),createMaterialLibrary(schema))),/no confirmado/);
 assert.equal(projectWrites,0);assert.equal(session.status().revision,'r1');assert.equal(session.status().pending,true);
});

test('private design and explicitly approved new materials share one CAS payload without replacing prices or manual rows',async()=>{
 const {prepareStudioDesignAssetWrite}=await import('../src/lib/proview/studio-design-assets.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'},lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const m=starter.materials.find(x=>x.unit==='ud'),scene=addObject(createScene('atomic-design',12,8),objectFromMaterial(m,'pv1',{x:5,y:4,z:2})),raw=encodeProject(scene,lib);
 const manual={id:'manual',name:'Manual',qty:2,unit:'ud',cost:10};
 const base={dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1',materials:[manual],budget:[{cost:10}],materialCosts:{manual:{cost:10}}},{id:'s2',materials:[]}]}};
 let i=0;const options={result:base,scope,expected:'r1',raw,schema,uuid:()=> 'tx-'+(++i)};
 const no=await prepareStudioDesignAssetWrite(options);assert.equal(no.inventory,null);assert.deepEqual(no.payload.project.sites[0].materials,[manual]);
 const yes=await prepareStudioDesignAssetWrite({...options,includeNewMaterials:true});
 assert.equal(yes.hash,no.hash);assert.equal(yes.inventory.added,1);assert.equal(yes.payload.project.sites[0].materials.length,2);
 assert.deepEqual(yes.payload.project.sites[0].materials[0],manual);
 assert.deepEqual(yes.payload.project.sites[0].budget,base.project.sites[0].budget);
 assert.deepEqual(yes.payload.project.sites[0].materialCosts,base.project.sites[0].materialCosts);
 assert.deepEqual(yes.payload.project.sites[1],base.project.sites[1]);assert.equal(base.project.sites[0].materials.length,1);
 const saved={...base,revision:yes.payload.revision,project:yes.payload.project};
 const again=await prepareStudioDesignAssetWrite({...options,result:saved,expected:saved.revision,includeNewMaterials:true});
 assert.equal(again.inventory.added,0);assert.equal(again.inventory.unchanged,1);assert.equal(again.payload.project.sites[0].materials.length,2);
});

test('ProView release capability is fail closed on roles, host, mode and independent flags',async()=>{
 const {proviewCapability}=await import('../src/lib/proview/release-policy.js');
 const env={DEV:false,MODE:'production',VITE_QA_MODE:'false',VITE_STUDIO_UI_ENABLED:'true',VITE_STUDIO_V2_PRODUCTION_ENABLED:'true',VITE_PROVIEW_PRODUCTION_ENABLED:'true'};
 const input={env,origin:'https://bnergiv.com',inspection:{project:'p1',production:true,projectEdits:true},role:'admin'};
 assert.deepEqual(proviewCapability(input),{read:true,write:true,production:true});
 for(const key of ['VITE_STUDIO_UI_ENABLED','VITE_STUDIO_V2_PRODUCTION_ENABLED','VITE_PROVIEW_PRODUCTION_ENABLED'])assert.equal(proviewCapability({...input,env:{...env,[key]:'false'}}).read,false);
 for(const origin of ['http://bnergiv.com','https://energia-vital-web.pages.dev','https://bnergiv.com.evil.test','https://bnergiv.com:8443','http://127.0.0.1:5173'])assert.equal(proviewCapability({...input,origin}).read,false);
 assert.equal(proviewCapability({...input,role:'worker'}).read,false);
 assert.equal(proviewCapability({...input,inspection:{...input.inspection,projectEdits:false}}).write,false);
 assert.equal(proviewCapability({...input,env:{...env,VITE_QA_MODE:'true'}}).read,false);
 const local={...input,origin:'http://127.0.0.1:5173',inspection:{project:'p1',production:false,projectEdits:true},env:{MODE:'proview-qa',DEV:false,VITE_QA_MODE:'true',VITE_PROVIEW_QA_WRITE_ENABLED:'true'}};
 assert.deepEqual(proviewCapability(local),{read:true,write:true,production:false});
 assert.equal(proviewCapability({...local,env:{...local.env,VITE_API_URL:'https://example.test'}}).write,false);
 assert.equal(proviewCapability({...local,origin:'https://bnergiv.com'}).read,false);
});

test('design parsing accepts larger escaped envelopes while material imports retain their strict 1 MiB bound',async()=>{
 const {parseDesignJSON,MAX_DESIGN_BYTES,MAX_SCOPED_DESIGN_BYTES}=await import('../src/lib/proview/material-library.js');
 const text=JSON.stringify({design:'"\\'.repeat(400000)});
 assert.ok(text.length>MAX_PACKAGE_BYTES);
 assert.equal(parseDesignJSON(text,{scoped:true}).design.length,800000);
 assert.throws(()=>parsePackageJSON(text),/1 MiB/);
 assert.throws(()=>parseDesignJSON(' '.repeat(MAX_DESIGN_BYTES+1)),/6 MiB/);
 assert.throws(()=>parseDesignJSON(' '.repeat(MAX_SCOPED_DESIGN_BYTES+1),{scoped:true}),/8 MiB/);
 for(const raw of ['{"a":1,"\\u0061":2}','"\\q"','"\\u00ZZ"','"unclosed','[1,]'])assert.throws(()=>parseDesignJSON(raw,{scoped:true}));
});

test('complete installation: family counts and real cut lengths preserve material identity',async()=>{
 const {inspectSceneMaterials,sceneFamilyCounts}=await import('../src/lib/proview/scene-materials.js');
 const {proposeInventory}=await import('../src/lib/proview/inventory-proposal.js');
 const {createScene,objectFromMaterial,addObject,editObject}=await import('../src/lib/proview/geometry.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const [wood,steel,roof,pv]=starter.materials,position={x:1,y:1,z:1};
 let scene=createScene('complete-building',20,12);
 for(const [m,id] of [[steel,'post-a'],[steel,'post-b'],[roof,'roof-a'],[pv,'pv-a'],[wood,'wood-a']])scene=addObject(scene,objectFromMaterial(m,id,position));
 scene=editObject(scene,'post-a',{dimensions:{...steel.dimensions,lengthM:3}});
 scene=editObject(scene,'post-b',{dimensions:{...steel.dimensions,lengthM:2.5}});
 const report=inspectSceneMaterials(scene,lib),group=report.groups.find(g=>g.materialRef.id===steel.id);
 assert.equal(report.complete,true);assert.equal(report.cuts.length,2);assert.equal(group.count,2);assert.equal(group.installedLengthM,5.5);
 assert.equal(proposeInventory(scene,lib).items.find(i=>i.materialRef.id===steel.id).quantity,5.5);
 assert.equal(report.nominalPvW,320);
 assert.equal(sceneFamilyCounts(scene,lib).structure,3);assert.equal(sceneFamilyCounts(scene,lib).roof,1);assert.equal(sceneFamilyCounts(scene,lib).solar,1);
 scene=editObject(scene,'post-a',{dimensions:{...steel.dimensions,lengthM:3,widthM:.2}});
 assert.equal(inspectSceneMaterials(scene,lib).complete,false);
 assert.throws(()=>proposeInventory(scene,lib));
});
test('hollow profile surface contains real internal walls, no filled end cap',async()=>{
 const {materialSurfaces}=await import('../src/lib/proview/view3d.js');
 const {objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const steel=starter.materials[1],o=objectFromMaterial(steel,'tube-a',{x:0,y:0,z:0}),faces=materialSurfaces(o);
 assert.equal(faces.length,16);
 const innerY=steel.dimensions.widthM/2-steel.dimensions.thicknessM;
 assert.ok(faces.flat().some(p=>Math.abs(Math.abs(p.y)-innerY)<1e-9));
 const ends=faces.filter(f=>f.every(p=>p.x===f[0].x));
 assert.equal(ends.length,8);
 assert.ok(ends.every(f=>!(Math.min(...f.map(p=>p.y))<0&&Math.max(...f.map(p=>p.y))>0&&Math.min(...f.map(p=>p.z))<0&&Math.max(...f.map(p=>p.z))>0)));
});

test('reusable structural assembly preserves exact revisions and offsets when inserted',async()=>{
 const {exportAssembly,importAssembly}=await import('../src/lib/proview/assemblies.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const source=createMaterialLibrary(schema);source.import(JSON.stringify(starter));
 const steel=starter.materials[1],pv=starter.materials[3];
 let scene=createScene('source-building',20,12);
 scene=addObject(scene,objectFromMaterial(steel,'beam',{x:3,y:2,z:2}));
 scene=addObject(scene,objectFromMaterial(pv,'panel',{x:4,y:3,z:3}));
 const raw=exportAssembly(scene,source,['beam','panel']),target=createScene('target-building',30,20),lib=createMaterialLibrary(schema);
 const r=importAssembly(target,lib,raw,schema,{x:10,y:12,z:5},['beam-copy','panel-copy']);
 assert.equal(r.scene.objects.length,2);
 assert.deepEqual(r.scene.objects[0].position,{x:10,y:12,z:5});
 assert.deepEqual(r.scene.objects[1].position,{x:11,y:13,z:6});
 assert.deepEqual(r.scene.objects[1].materialRef,{id:pv.id,revision:pv.revision});
 assert.ok(r.library.get(steel.id,steel.revision));assert.equal(lib.list().length,0);assert.equal(target.objects.length,0);
 assert.throws(()=>importAssembly(target,lib,raw,schema,{x:0,y:0,z:0},['same','same']));
});

test('architectural wall has real door and window voids and net bulk inventory',async()=>{
 const {planWall,buildWall}=await import('../src/lib/proview/architecture.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const {proposeInventory}=await import('../src/lib/proview/inventory-proposal.js');
 const m={...starter.materials[0],id:'ev.proview.test.wall',name:'Material de pared de prueba',category:'architecture',unit:'m3',dimensions:{lengthM:1,widthM:1,heightM:1},densityKgM3:1000};
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify({...starter,materials:[m]}));
 const options={lengthM:5,heightM:3,thicknessM:.15,openings:[{x:1,z:0,widthM:1,heightM:2},{x:3,z:1,widthM:1,heightM:1}]};
 const plan=planWall(options),ids=plan.segments.map((_,i)=>'segment-'+i),s=createScene('building-wall',20,12);
 const {scene}=buildWall(s,m,options,ids),report=inspectSceneMaterials(scene,lib);
 assert.equal(plan.netAreaM2,12);assert.ok(Math.abs(plan.netVolumeM3-1.8)<1e-9);
 assert.equal(report.complete,true);assert.ok(Math.abs(proposeInventory(scene,lib).items[0].quantity-1.8)<1e-9);
 assert.ok(Math.abs(report.groups[0].knownMassKg-1800)<1e-8);assert.equal(s.objects.length,0);
 assert.ok(scene.objects.every(o=>o.materialRef.id===m.id));
 for(const opening of options.openings)for(const o of scene.objects){
  const x=o.position.x,z=o.position.z,d=o.dimensions;
  assert.ok(x+d.lengthM/2<=opening.x+1e-9||x-d.lengthM/2>=opening.x+opening.widthM-1e-9||z+d.heightM/2<=opening.z+1e-9||z-d.heightM/2>=opening.z+opening.heightM-1e-9);
 }
 assert.throws(()=>planWall({...options,openings:[...options.openings,options.openings[0]]}));
 assert.throws(()=>planWall({...options,openings:[{x:4,z:0,widthM:2,heightM:2}]}));
});

test('measured material visual detail keeps geometry and inventory identity',async()=>{
 const {visualSurfaces,projectAxonometric}=await import('../src/lib/proview/view3d.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const m={...starter.materials[3],appearance:{...starter.materials[3].appearance,detail:{style:'pv',frameWidthM:.025,cellRows:6,cellColumns:10}}};
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify({...starter,materials:[m]}));
 const o=objectFromMaterial(m,'pv-detail',{x:2,y:3,z:4}),s=addObject(createScene('detail-test',12,8),o),before=JSON.stringify(s);
 const faces=visualSurfaces(o,m);assert.equal(faces.length,70);
 assert.ok(faces.every(f=>f.polygon.length===4&&f.polygon.every(p=>[p.x,p.y,p.z].every(Number.isFinite))));
 assert.ok(projectAxonometric(s,{library:lib}).faces.length>3);
 assert.equal(JSON.stringify(s),before);
 const bad={...m,appearance:{...m.appearance,detail:{...m.appearance.detail,frameWidthM:9}}};
 assert.throws(()=>createMaterialLibrary(schema).import(JSON.stringify({...starter,materials:[bad]})));
});

test('GPU mesh preserves object identity and triangulates concave terrain',async()=>{
 const {cameraProjection,gpuBounds,terrainTriangles,buildGpuMesh}=await import('../src/lib/proview/gpu-viewport.js');
 const {createScene,addObject,objectFromMaterial,terrainVertices}=await import('../src/lib/proview/geometry.js');
 const terrain={vertices:[{x:0,y:0},{x:10,y:0},{x:10,y:4},{x:4,y:4},{x:4,y:10},{x:0,y:10}]};
 const triangles=terrainTriangles(terrainVertices(terrain));
 assert.equal(triangles.length,4);
 const area=triangles.reduce((n,[a,b,c])=>n+Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/2,0);assert.equal(area,64);
 const m=starter.materials[1],s=addObject({...createScene('gpu-test',10,10),terrain},objectFromMaterial(m,'steel-1',{x:3,y:2,z:1}));
 const mesh=buildGpuMesh(s,null,new Set(['steel-1']));
 assert.deepEqual(mesh.ids,['','steel-1']);assert.equal(mesh.count,4*3+16*6);
 assert.ok(mesh.vertices.every(Number.isFinite));assert.ok(gpuBounds(s,cameraProjection(135,35)).maxD>0);
});

test('shared ProView catalog preserves unrelated data and retries exact pending revision',async()=>{
 const {createSharedCatalogSession}=await import('../src/lib/proview/shared-catalog.js');
 const m=starter.materials[0],raw=JSON.stringify({...starter,materials:[m]}),legacy={id:'existing',name:'Existing reference',unit:'ud'};
 let value={library:[legacy],templates:[{id:'template-a',name:'Existing template'}]},revision='r1',n=0,received=[],lost=true;
 const session=createSharedCatalogSession({generation:'gen-test',schema,newId:()=>('id-'+(++n)),request:async(path,options)=>{
  assert.match(path,/globals\/catalog/);
  if(options.method==='GET')return {generation:'gen-test',kind:'catalog',revision,value};
  const op=JSON.parse(options.body);received.push(op);
  if(op.revision!==revision){assert.equal(op.expected,revision);value=op.value;revision=op.revision;}
  if(lost){lost=false;throw Error('ACK perdido')}
  return {ok:true,revision,currentRevision:revision};
 }});
 assert.deepEqual(await session.load(),[]);
 await assert.rejects(session.add({kind:'proview-material',raw}),/ACK perdido/);
 assert.equal(session.status().pendingOperation.revision,revision);
 assert.equal((await session.retry()).length,1);assert.deepEqual(received[0],received[1]);
 assert.deepEqual(value.library[0],legacy);assert.equal(value.templates.length,1);
 assert.equal((await session.add({kind:'proview-material',raw:JSON.stringify({...starter,packageId:'ev.proview.test.same',materials:[m]})})).length,1);
 assert.equal(received.length,2);
 await assert.rejects(session.add({kind:'proview-material',raw:JSON.stringify({...starter,materials:[{...m,name:'Conflicting name'}]})}),/conflicto/);
});

test('ordinary catalog editor cannot accidentally modify or remove shared ProView packages',async()=>{
 const {createCatalogSession}=await import('../src/lib/studio-v2-catalog.js');
 const row={id:'shared-a',name:'Material compartido',kind:'proview-material',proviewFormat:'ev-proview-shared-v1',proviewRaw:'package'};
 const value={library:[row,{id:'normal-a',name:'Material comercial'}],templates:[]};
 const session=createCatalogSession({generation:'gen-test',request:async()=>({generation:'gen-test',kind:'catalog',revision:'r1',value})});
 await session.load();
 assert.throws(()=>session.edit('library','delete','shared-a'),/protegida/);
 assert.throws(()=>session.edit('library','update',{...row,name:'changed'}),/protegida/);
 assert.throws(()=>session.replaceCollection('library',[value.library[1]]),/protegida/);
 assert.equal(session.edit('library','update',{...value.library[1],name:'Updated'}).value.library[0].proviewRaw,'package');
});

test('explicit ProView reconciliation updates design quantities without changing prices or manual budget',async()=>{
 const {prepareInventoryTransfer}=await import('../src/lib/proview/studio-inventory.js');
 const {projectMaterialChoices}=await import('../src/lib/quote-materials.js');
 const {createScene,addObject,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const library=createMaterialLibrary(schema);library.import(JSON.stringify(starter));
 const m=starter.materials[3],scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 const empty=createScene('reconcile',20,12),one=addObject(empty,objectFromMaterial(m,'a',{x:2,y:3,z:2}));
 const two=addObject(one,objectFromMaterial(m,'b',{x:4,y:3,z:2}));
 const manual={id:'manual',name:'Tornillos',qty:20,unit:'ud',cost:1.5};
 const project={id:'p1',companyId:'d1',sites:[{id:'s1',materials:[manual],budget:[{name:'Oferta anterior',qty:1,cost:400}]},{id:'s2',materials:[{...manual,id:'other'}]}]};
 const run=(p,scene,syncExisting=true)=>prepareInventoryTransfer({project:p,scope,scene,library,syncExisting,uuid:()=> 'calculated'});
 const initial=run(project,one),saved=structuredClone(project);
 saved.sites[0].materials=[manual,{...initial.added[0],cost:125,supplier:'Proveedor',note:'Conservar'}];
 const delta=run(saved,two),updated=structuredClone(saved);updated.sites[0].materials=delta.change.value;
 assert.deepEqual(updated.sites[0].materials[0],manual);
 assert.equal(updated.sites[0].materials[1].qty,2);assert.equal(updated.sites[0].materials[1].cost,125);
 assert.equal(updated.sites[0].materials[1].supplier,'Proveedor');assert.deepEqual(updated.sites[0].budget,project.sites[0].budget);
 assert.equal(run(updated,two).unchanged.length,1);assert.equal(run(saved,two,false).change.value[1].qty,1);
 const retired=structuredClone(updated);retired.sites[0].materials=run(updated,empty).change.value;
 assert.equal(retired.sites[0].materials[1].qty,0);assert.equal(retired.sites[0].materials[1].cost,125);
 assert.equal(retired.sites[0].materials[1].dataStatus,'Retirado del diseño');
 assert.equal(projectMaterialChoices(retired).filter(r=>r.source.includes('Diseño ProView')).length,0);
 assert.equal(run(retired,empty).removed.length,0);
 assert.equal(run(retired,one).change.value[1].qty,1);
 assert.equal(run(retired,one).change.value[1].id,'calculated');
});

test('independent orthographic references round trip without mixing orientations or material inventory',async()=>{
 const {createScene,validateScene,projectPoint}=await import('../src/lib/proview/geometry.js');
 const {cameraProjection}=await import('../src/lib/proview/gpu-viewport.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const scene=createScene('references',20,12),lib=createMaterialLibrary(schema);
 const ref={data:'data:image/png;base64,AAAA',x:0,y:0,widthM:20,heightM:12};
 const withRefs=validateScene({...scene,references:{top:ref,front:{...ref,data:'data:image/jpeg;base64,BBBB',widthM:10,heightM:3}}});
 assert.equal(decodeProject(encodeProject(withRefs,lib),schema).scene.references.front.heightM,3);
 assert.equal(withRefs.references.top.data,ref.data);
 assert.deepEqual(validateScene({...scene,reference:ref}).references,{top:ref});
 assert.throws(()=>validateScene({...scene,references:{axon:ref}}));
 assert.throws(()=>validateScene({...scene,references:{front:{...ref,data:'https://example.com/private.png'}}}));
 const h=createHistory(scene);h.commit(withRefs);h.undo();assert.equal(h.read().references,undefined);h.redo();assert.equal(h.read().references.front.widthM,10);
 for(const [view,a,e] of [['front',0,0],['back',180,0],['right',90,0],['left',270,0],['top',0,90]]){
  const point={x:2,y:3,z:4},p=projectPoint(point,view),q=cameraProjection(a,e).project(point);
  for(const key of ['u','v','depth'])assert.ok(Math.abs(p[key]-q[key])<1e-9,view+' '+key);
 }
});

test('world-axis manipulation snaps precisely in 3D and preserves material identity',async()=>{
 const {localAxis,spatialSnap,resizeAlongLocalAxis,rotateWorld}=await import('../src/lib/proview/spatial-tools.js');
 const {objectFromMaterial,validateObject}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[1],a=objectFromMaterial(m,'a',{x:0,y:0,z:1}),b=objectFromMaterial(m,'b',{x:6,y:0,z:1});
 const axis={x:1,y:0,z:0},delta={x:5.97,y:0,z:0};
 const snap=spatialSnap(a,[b],delta,.1,{axis});
 assert.equal(snap.targetId,'b');assert.ok(Math.abs(snap.delta.x-6)<1e-9);
 assert.equal(spatialSnap(a,[{...b,position:{...b.position,y:1}}],delta,.1,{axis}).targetId,null);
 assert.equal(spatialSnap(a,[],delta,.1,{axis}).targetId,null);
 const resize=validateObject({...a,dimensions:resizeAlongLocalAxis(a,'x',-1)});
 assert.equal(resize.dimensions.lengthM,4);assert.deepEqual(resize.materialRef,a.materialRef);
 const initial={x:30,y:25,z:10},rotated=rotateWorld(initial,'z',90);
 for(const k of ['x','y','z']){const p=localAxis(initial,k),q=localAxis(rotated,k);assert.ok(Math.hypot(q.x+p.y,q.y-p.x,q.z-p.z)<1e-9)}
});

test('group editing preserves distances, dimensions, exact material revisions and reference images',async()=>{
 const {selectionPivot,transformSelection,snapGroup}=await import('../src/lib/proview/spatial-tools.js');
 const {createScene,addObject,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[1],a=objectFromMaterial(m,'a',{x:0,y:0,z:2}),b=objectFromMaterial(m,'b',{x:6,y:0,z:2}),c=objectFromMaterial(m,'c',{x:12,y:0,z:2});
 const scene=[a,b,c].reduce((s,o)=>addObject(s,o),createScene('group',30,20)),before=JSON.stringify(scene);
 assert.deepEqual(selectionPivot([a,b]),{x:3,y:0,z:2});
 const moved=transformSelection(scene,['a','b'],{delta:{x:2,y:3,z:1}});
 assert.deepEqual(moved.objects[0].position,{x:2,y:3,z:3});
 assert.deepEqual(moved.objects[1].position,{x:8,y:3,z:3});assert.deepEqual(moved.objects[2],c);
 const turned=transformSelection(scene,['a','b'],{axis:'z',degrees:90});
 assert.ok(Math.abs(turned.objects[0].position.x-3)<1e-9);assert.ok(Math.abs(turned.objects[0].position.y+3)<1e-9);
 assert.ok(Math.abs(turned.objects[1].position.y-3)<1e-9);
 for(let i=0;i<2;i++){assert.deepEqual(turned.objects[i].dimensions,scene.objects[i].dimensions);assert.deepEqual(turned.objects[i].materialRef,scene.objects[i].materialRef)}
 assert.equal(JSON.stringify(scene),before);
 assert.equal(snapGroup([a,b],[a,b],{x:0,y:0,z:0},.1).targetId,null);
 const locked={...scene,objects:[{...a,locked:true},b,c]};
 assert.throws(()=>transformSelection(locked,['a','b'],{delta:{x:1,y:0,z:0}}),/bloqueada/);
});

test('box selection uses projected bounds and calibrated references preserve their first anchor',async()=>{
 const {boxSelection,calibrateReference}=await import('../src/lib/proview/spatial-tools.js');
 const {objectFromMaterial,projectPoint}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials[3],a=objectFromMaterial(m,'a',{x:3,y:3,z:2}),b=objectFromMaterial(m,'b',{x:8,y:3,z:2});
 const project=p=>projectPoint(p,'top');
 assert.deepEqual(boxSelection([a,b],project,{u:1,v:1},{u:7.5,v:5}),['a']);
 assert.deepEqual(boxSelection([a,b],project,{u:7.5,v:5},{u:1,v:1}),['a','b']);
 const ref={data:'data:image/png;base64,AAAA',x:1,y:2,widthM:10,heightM:5};
 const next=calibrateReference(ref,{u:3,v:4},{u:7,v:4},8);
 assert.deepEqual(next,{...ref,x:-1,y:0,widthM:20,heightM:10});
 assert.throws(()=>calibrateReference(ref,{u:3,v:4},{u:3,v:4},5),/distintos/);
 assert.equal(ref.widthM,10);
});

test('traced profiles preserve section and catalog revision, including vertical and sloped stock cuts',async()=>{
 const {profileBetween,localAxis}=await import('../src/lib/proview/spatial-tools.js');
 const {createScene,addObject}=await import('../src/lib/proview/geometry.js');
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const m=starter.materials[1],lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 let scene=createScene('trace-stock',20,12);
 for(const [i,a,b] of [[1,{x:0,y:0,z:0},{x:3,y:0,z:0}],[2,{x:4,y:0,z:0},{x:4,y:0,z:3}],[3,{x:5,y:0,z:0},{x:8,y:0,z:4}]]){
  const o=profileBetween(m,'trace-'+i,a,b),axis=localAxis(o.rotation,'x'),l=o.dimensions.lengthM;
  for(const k of ['x','y','z']){assert.ok(Math.abs(o.position[k]-axis[k]*l/2-a[k])<1e-8);assert.ok(Math.abs(o.position[k]+axis[k]*l/2-b[k])<1e-8)}
  assert.equal(o.dimensions.widthM,m.dimensions.widthM);assert.equal(o.dimensions.thicknessM,m.dimensions.thicknessM);scene=addObject(scene,o);
 }
 const takeoff=inspectSceneMaterials(scene,lib);assert.equal(takeoff.complete,true);assert.equal(takeoff.cuts.length,3);assert.equal(takeoff.groups[0].installedLengthM,11);
 assert.throws(()=>profileBetween(m,'too-long',{x:0,y:0,z:0},{x:7,y:0,z:0}),/largo comercial/);
 assert.throws(()=>profileBetween(starter.materials[3],'pv',{x:0,y:0,z:0},{x:1,y:0,z:0}),/perfil lineal/);
});

test('inclined PV support array follows actual face, preserves module dimensions and excludes blocked positions',async()=>{
 const {createScene,addObject,objectFromMaterial,objectVertices}=await import('../src/lib/proview/geometry.js');
 const {localAxis}=await import('../src/lib/proview/spatial-tools.js');
 const {planPvSupport,applyPvSupport}=await import('../src/lib/proview/planning.js');
 const pv=starter.materials[3],support={...objectFromMaterial(starter.materials[0],'roof',{x:10,y:6,z:4}),dimensions:{lengthM:6,widthM:4,heightM:.15},rotation:{x:12,y:-20,z:35}};
 const scene=addObject(createScene('inclined',20,12),support);
 const options={marginM:.2,gapM:.02,clearanceM:.05,orientation:'auto'};
 const p=planPvSupport(scene,pv,'roof',options);
 assert.ok(p.availableCount>0);assert.equal(p.blockedCount,0);
 const normal=localAxis(support.rotation,'z'),basis=['x','y','z'].map(k=>localAxis(support.rotation,k)),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
 for(const o of p.candidates){
  assert.deepEqual(o.dimensions,pv.dimensions);
  assert.deepEqual(o.materialRef,{id:pv.id,revision:pv.revision});
  assert.ok(dot(localAxis(o.rotation,'z'),normal)>1-1e-10);
  for(const v of objectVertices(o)){const d={x:v.x-support.position.x,y:v.y-support.position.y,z:v.z-support.position.z};assert.ok(Math.abs(dot(d,basis[0]))<=3-.2+1e-8);assert.ok(Math.abs(dot(d,basis[1]))<=2-.2+1e-8);assert.ok(dot(d,basis[2])>=.15/2+.05-1e-8)}
 }
 const withObstacle=addObject(scene,{...p.candidates[0],id:'existing'});
 const blocked=planPvSupport(withObstacle,pv,'roof',options);
 assert.equal(blocked.blockedCount,1);assert.equal(blocked.availableCount,p.availableCount-1);
 const applied=applyPvSupport(withObstacle,pv,'roof',options,blocked.candidates.map((_,i)=>'new-'+i));
 assert.equal(applied.scene.objects.length,1+p.availableCount);
 assert.equal(planPvSupport(applied.scene,pv,'roof',options).availableCount,0);
 assert.equal(scene.objects.length,1);
 assert.throws(()=>applyPvSupport(scene,pv,'roof',options,[]),/Cantidad/);
});

test('electrical routing counts installed centerline length without structural cuts or altered section',async()=>{
 const {buildElectricalRoute}=await import('../src/lib/proview/spatial-tools.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const {proposeInventory}=await import('../src/lib/proview/inventory-proposal.js');
 const m={...material(),id:'ev.proview.test.electrical.cable',name:'Cable de prueba',category:'electrical',discipline:'electrical',unit:'m',dimensions:{lengthM:20,widthM:.01,heightM:.01},massKg:2};
 const lib=createMaterialLibrary(schema);lib.import(pack([m]));
 const scene=createScene('route',20,12),points=[{x:1,y:1,z:0},{x:4,y:1,z:0},{x:4,y:5,z:0},{x:4,y:5,z:2}];
 const r=buildElectricalRoute(scene,m,points,['a','b','c']);
 assert.equal(r.lengthM,9);assert.equal(r.scene.objects.length,3);assert.equal(scene.objects.length,0);
 assert.ok(r.scene.objects.every(o=>o.dimensions.widthM===.01&&o.layer==='electrical'&&o.materialRef.id===m.id));
 const report=inspectSceneMaterials(r.scene,lib);
 assert.equal(report.complete,true);assert.equal(report.cuts.length,0);assert.equal(report.groups[0].installedLengthM,9);assert.ok(Math.abs(report.groups[0].knownMassKg-.9)<1e-9);
 assert.equal(proposeInventory(r.scene,lib).items[0].quantity,9);
 assert.throws(()=>buildElectricalRoute(scene,m,[points[0],points[0]],['a']),/inferior/);
 assert.throws(()=>buildElectricalRoute(scene,{...m,dimensions:{...m.dimensions,lengthM:8}},points,['a','b','c']),/recorrido supera/);
 assert.throws(()=>buildElectricalRoute(scene,starter.materials[3],points,['a','b','c']),/eléctrico lineal/);
});

test('route links survive project export and flag moved or deleted equipment instead of claiming connectivity',async()=>{
 const {buildElectricalRoute}=await import('../src/lib/proview/spatial-tools.js');
 const {createScene,addObject,objectFromMaterial,editObject,removeObject}=await import('../src/lib/proview/geometry.js');
 const {associateElectricalRoute,inspectElectricalLinks,removeElectricalLink}=await import('../src/lib/proview/electrical-links.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const cable={...material(),id:'ev.proview.test.route.cable',name:'Cable QA',category:'electrical',discipline:'electrical',unit:'m',dimensions:{lengthM:20,widthM:.01,heightM:.01}};
 const equipment={...material(),id:'ev.proview.test.route.equipment',name:'Equipo QA',category:'electrical',discipline:'electrical',unit:'ud',dimensions:{lengthM:1,widthM:1,heightM:1}};
 const lib=createMaterialLibrary(schema);lib.import(pack([cable,equipment]));
 let scene=createScene('linked',20,12);
 scene=addObject(scene,objectFromMaterial(equipment,'origin',{x:1,y:2,z:1}));
 scene=addObject(scene,objectFromMaterial(equipment,'destination',{x:6,y:2,z:1}));
 scene=buildElectricalRoute(scene,cable,[{x:1.5,y:2,z:1},{x:3,y:2,z:1},{x:5.5,y:2,z:1}],['seg-a','seg-b']).scene;
 const link={id:'link',name:'Recorrido QA',segments:['seg-a','seg-b'],from:{objectId:'origin',face:'+x'},to:{objectId:'destination',face:'-x'}};
 scene=associateElectricalRoute(scene,lib,link);
 const a=inspectElectricalLinks(scene,lib)[0];assert.equal(a.status,'aligned');assert.equal(a.lengthM,4);assert.equal(a.technicalApproval,false);
 const p=decodeProject(encodeProject(scene,lib),schema);assert.deepEqual(p.scene.electricalRoutes,[link]);
 const moved=editObject(scene,'destination',{position:{x:7,y:2,z:1}});
 assert.equal(inspectElectricalLinks(moved,lib)[0].status,'gap');assert.equal(inspectElectricalLinks(moved,lib)[0].maxGapM,1);
 const deleted=removeObject(scene,'destination');assert.equal(inspectElectricalLinks(deleted,lib)[0].status,'incomplete');
 assert.throws(()=>associateElectricalRoute(scene,lib,{...link,id:'duplicate'}),/Tramo repetido/);
 assert.equal(removeElectricalLink(scene,'link').objects.length,4);assert.equal(removeElectricalLink(scene,'link').electricalRoutes,undefined);
});

test('container models use fixed-pitch corrugations and keep exact object envelope, color and material reference',async()=>{
 const {corrugationBays,CONTAINER_SIZES}=await import('../src/lib/proview/parametric-container.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {buildGpuMesh}=await import('../src/lib/proview/gpu-viewport.js');
 const {createScene,addObject,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/contenedores.evp-materials.json',import.meta.url),'utf8'));
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));
 assert.equal(lib.list().length,2);
 const [normal,fuel]=pack.materials;
 const lengths=[.9144,2.991,5,12,12.192],counts=[];
 for(const lengthM of lengths){
  const bays=corrugationBays(lengthM,.28);
  assert.ok(bays.every((b,i)=>b.end-b.start<=.28+1e-9&&(!i||Math.abs(b.start-bays[i-1].end)<1e-9)));
  assert.equal(bays.at(-1).end,lengthM);
  const o={...objectFromMaterial(normal,'container',{x:0,y:0,z:0}),dimensions:{lengthM,widthM:2,heightM:2.5},color:'#b64942'};
  const faces=visualSurfaces(o,normal);counts.push(faces.length);
  assert.ok(faces.length>6&&faces.some(f=>f.color===o.color));
  assert.ok(faces.every(f=>f.polygon.every(p=>Math.abs(p.x)<=lengthM/2+1e-8&&Math.abs(p.y)<=1+1e-8&&Math.abs(p.z)<=1.25+1e-8)));
  assert.equal(o.materialRef.id,normal.id);
 }
 assert.ok(counts[3]>counts[2]&&counts[2]>counts[1]&&counts[1]>counts[0]);
 assert.ok(CONTAINER_SIZES.some(p=>p.lengthM===12&&p.widthM===2&&p.heightM===2.5));
 const short=objectFromMaterial(fuel,'fuel',{x:0,y:0,z:0}),long={...short,dimensions:{...short.dimensions,lengthM:12}};
 const dispenserWidth=o=>{const ps=visualSurfaces(o,fuel).filter(f=>f.color==='#e3e7e5').flatMap(f=>f.polygon);assert.ok(ps.length>0);return Math.max(...ps.map(p=>p.x))-Math.min(...ps.map(p=>p.x))};
 assert.ok(Math.abs(dispenserWidth(short)-dispenserWidth(long))<1e-9);
 const mesh=buildGpuMesh(addObject(createScene('container-test',20,12),long),lib);
 assert.deepEqual(mesh.ids,['','fuel']);assert.ok(mesh.vertices.every(Number.isFinite));
 const pv=starter.materials[3],o=objectFromMaterial(pv,'pv',{x:0,y:0,z:0});
 assert.equal(visualSurfaces(o,pv).length,70);
 assert.ok(visualSurfaces({...o,color:'#2967a3'},pv).some(f=>f.color==='#2967a3'));
 assert.throws(()=>createMaterialLibrary(schema).import(JSON.stringify({...pack,materials:[{...fuel,dimensions:{lengthM:.9,widthM:2,heightM:2.5}}]})));
});

test('PV rack consists of real stock members and preserves panel rotation, identity and original scene',async()=>{
 const {buildPvMount}=await import('../src/lib/proview/pv-mount.js');
 const {createScene,addObject,objectFromMaterial,objectVertices}=await import('../src/lib/proview/geometry.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const panel={...objectFromMaterial(starter.materials[3],'pv-rack',{x:5,y:4,z:.1}),rotation:{x:12,y:15,z:28}},stock=starter.materials[1],s=addObject(createScene('rack-test',20,12),panel),before=JSON.stringify(s),ids=Array.from({length:6},(_,i)=>'rack-'+i);
 const result=buildPvMount(s,panel.id,stock,ids,{baseZ:0,clearanceM:.8});
 assert.equal(result.parts.length,6);assert.equal(result.scene.objects.length,7);
 assert.equal(JSON.stringify(s),before);
 const p=result.scene.objects[0];assert.deepEqual(p.rotation,panel.rotation);assert.deepEqual(p.materialRef,panel.materialRef);assert.equal(p.position.x,panel.position.x);
 assert.ok(Math.abs(Math.min(...objectVertices(p).map(v=>v.z))-.8)<1e-8);
 for(const part of result.parts){assert.deepEqual(part.materialRef,{id:stock.id,revision:stock.revision});assert.ok(part.dimensions.lengthM<=stock.dimensions.lengthM)}
 assert.ok(result.parts.filter(v=>v.rotation.y===-90).length===4);
 assert.equal(result.technicalApproval,false);
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');const report=inspectSceneMaterials(result.scene,lib);assert.equal(report.cuts.length,6);assert.equal(report.nominalPvW,starter.materials[3].pv.stcPowerW);
 assert.throws(()=>buildPvMount(s,panel.id,starter.materials[0],ids));
 assert.throws(()=>buildPvMount({...s,objects:[{...panel,locked:true}]},panel.id,stock,ids));
});

test('planar gizmo solves both axes and never moves the excluded axis',async()=>{
 const {planarDragDelta,transformSelection}=await import('../src/lib/proview/spatial-tools.js');
 const {createScene,addObject,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const s=addObject(createScene('plane-test',20,12),objectFromMaterial(starter.materials[0],'piece',{x:5,y:5,z:5}));
 for(const plane of ['xy','xz','yz']){
  const basis=[{x:20,y:8},{x:-12,y:24}],dx=20*1.2-12*(-.7),dy=8*1.2+24*(-.7),delta=planarDragDelta(plane,basis,dx,dy,.1);
  assert.ok(Math.abs(delta[plane[0]]-1.2)<1e-9);assert.ok(Math.abs(delta[plane[1]]+.7)<1e-9);
  const fixed=['x','y','z'].find(k=>!plane.includes(k));assert.equal(delta[fixed],0);
  const next=transformSelection(s,['piece'],{delta});assert.equal(next.objects[0].position[fixed],s.objects[0].position[fixed]);assert.deepEqual(next.objects[0].dimensions,s.objects[0].dimensions);
 }
 assert.throws(()=>planarDragDelta('xy',[{x:10,y:0},{x:20,y:.01}],5,3));
 assert.throws(()=>planarDragDelta('xx',[{x:1,y:0},{x:0,y:1}],5,3));
});

test('projected measurements support angles, concave area, perimeter and invalid contours',async()=>{
 const {projectedMeasurement}=await import('../src/lib/proview/spatial-tools.js');
 const pts=arr=>arr.map(([u,v])=>({u,v}));
 assert.equal(projectedMeasurement('distance',pts([[0,0],[3,4]])).distanceM,5);
 assert.equal(projectedMeasurement('angle',pts([[3,0],[0,0],[0,2]])).degrees,90);
 const p=projectedMeasurement('area',pts([[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]]));
 assert.equal(p.areaM2,64);assert.equal(p.perimeterM,40);
 assert.throws(()=>projectedMeasurement('area',pts([[0,0],[3,3],[0,3],[3,0]])));
 assert.throws(()=>projectedMeasurement('angle',pts([[0,0],[0,0],[2,0]])));
});

test('per-object finishes and part colors survive project export and do not change material inventory',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject,encodeScene,decodeScene}=await import('../src/lib/proview/geometry.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/contenedores.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);
 lib.import(JSON.stringify(starter));lib.import(JSON.stringify(pack));
 const m=pack.materials[0],o=objectFromMaterial(m,'painted',{x:7,y:5,z:1.25}),s=addObject(createScene('appearance',20,12),o);
 const next=editObject(s,o.id,{visual:{finish:'steel',parts:{roof:'#FFFF00',doors:'#0000FF',frame:'#990000'}}});
 const q=next.objects[0],colors=new Set(visualSurfaces(q,m).map(f=>f.color));
 for(const color of ['#ffff00','#0000ff','#990000'])assert.ok(colors.has(color),color);
 assert.deepEqual(inspectSceneMaterials(s,lib),inspectSceneMaterials(next,lib));
 assert.deepEqual(decodeScene(encodeScene(next)),next);
 assert.deepEqual(decodeProject(encodeProject(next,lib),schema).scene,next);
 assert.deepEqual(editObject(next,o.id,{visual:{finish:'original',parts:{}}}),s);
 assert.throws(()=>editObject(s,o.id,{visual:{parts:{unknown:'#000000'}}}));
 assert.throws(()=>editObject(s,o.id,{visual:{finish:'unknown'}}));
 assert.throws(()=>editObject(s,o.id,{visual:{parts:{doors:'red'}}}));
 const panel=objectFromMaterial(starter.materials[3],'pv',{x:0,y:0,z:1});
 const pv={...panel,visual:{parts:{frame:'#ccddcc',cells:'#112288',backsheet:'#eeeeee'}}};
 const pc=new Set(visualSurfaces(pv,starter.materials[3]).map(f=>f.color));
 for(const c of ['#ccddcc','#112288','#eeeeee'])assert.ok(pc.has(c),c);
});

test('procedural finish coordinates remain local under rotation and preserve GPU picking data',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {buildGpuMesh,FINISH_PATTERN}=await import('../src/lib/proview/gpu-viewport.js');
 const o=objectFromMaterial(starter.materials[0],'finish-object',{x:5,y:5,z:2});
 const scene=addObject(createScene('finish-test',20,12),o);
 const plain=buildGpuMesh(scene,null,new Set(),false);
 const painted=editObject(scene,o.id,{visual:{finish:'wood'}});
 const grain=buildGpuMesh(painted,null,new Set(),false);
 const rotated=buildGpuMesh(editObject(painted,o.id,{position:{x:9,y:1,z:4},rotation:{x:35,y:20,z:66}}),null,new Set(),false);
 assert.equal(plain.count,grain.count);
 assert.equal(grain.surface.length,grain.count*4);
 assert.deepEqual(grain.ids,plain.ids);
 for(let i=0;i<grain.count;i++){
  assert.equal(plain.surface[4*i+3],0);
  assert.equal(grain.surface[4*i+3],FINISH_PATTERN.wood);
  assert.deepEqual([...grain.vertices.slice(i*9+6,i*9+9)],[...plain.vertices.slice(i*9+6,i*9+9)]);
  for(let k=0;k<3;k++)assert.ok(Math.abs(grain.surface[4*i+k]-rotated.surface[4*i+k])<1e-6);
 }
 assert.ok(grain.surface.every(Number.isFinite));
});

test('dispenser face and offset persist, remain within the envelope and preserve dispenser dimensions',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {dispenserLayout}=await import('../src/lib/proview/parametric-container.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/contenedores.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));
 const fuel=pack.materials[1],o=objectFromMaterial(fuel,'fuel-move',{x:0,y:0,z:0}),s=addObject(createScene('fuel-positions',20,12),o);
 for(const face of ['front','left','right'])for(const offset of [0,.5,1]){
  const pump={face,offset,openingM:1.5},next=editObject(s,o.id,{visual:{pump}}),q=next.objects[0],faces=visualSurfaces(q,fuel),L=q.dimensions.lengthM,W=q.dimensions.widthM,H=q.dimensions.heightM;
  const pts=faces.filter(f=>f.color==='#e3e7e5').flatMap(f=>f.polygon),u=p=>face==='front'?-p.y:face==='right'?-p.x:p.x,v=p=>face==='front'?p.x+L/2:face==='right'?W/2-p.y:p.y+W/2;
  assert.ok(pts.length);
  assert.ok(Math.abs(Math.max(...pts.map(u))-Math.min(...pts.map(u))-.68)<1e-9);
  assert.ok(Math.abs((Math.max(...pts.map(u))+Math.min(...pts.map(u)))/2-(dispenserLayout(q.dimensions,pump).start+dispenserLayout(q.dimensions,pump).end)/2)<1e-9);
  assert.ok(pts.every(p=>v(p)>=.024&&v(p)<=.331));
  assert.ok(faces.every(f=>f.polygon.every(p=>Math.abs(p.x)<=L/2+1e-8&&Math.abs(p.y)<=W/2+1e-8&&Math.abs(p.z)<=H/2+1e-8)));
  assert.deepEqual(decodeProject(encodeProject(next,lib),schema).scene,next);
 }
 for(const pump of [{face:'back',offset:0,openingM:1.5},{face:'left',offset:1.1,openingM:1.5},{face:'left',offset:0,openingM:.2}])assert.throws(()=>editObject(s,o.id,{visual:{pump}}));
 assert.throws(()=>editObject(s,o.id,{visual:{finish:['steel']}}));
});
test('structural pack roof repeats fixed waves, beam uses real profile and plate keeps four bolt heads',async()=>{
 const {createScene,addObject,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/estructuras-modulares.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));
 const [beam,plate,roof]=pack.materials;
 const b=objectFromMaterial(beam,'beam',{x:0,y:0,z:0}),p=objectFromMaterial(plate,'plate',{x:0,y:0,z:0}),t=objectFromMaterial(roof,'tile',{x:0,y:0,z:0});
 assert.equal(visualSurfaces(b,beam).length,16);
 const bolts=o=>visualSurfaces(o,plate).filter(f=>f.color==='#a9b3ba'&&f.polygon.length===6);
 assert.equal(bolts(p).length,4);assert.equal(bolts({...p,dimensions:{...p.dimensions,lengthM:.6,widthM:.5}}).length,4);
 const wide={...t,dimensions:{...t.dimensions,widthM:2}},small=visualSurfaces(t,roof),large=visualSurfaces(wide,roof);
 assert.ok(large.length>small.length);
 assert.ok(large.every(f=>f.polygon.every(p=>Math.abs(p.x)<=1.5+1e-8&&Math.abs(p.y)<=1+1e-8&&Math.abs(p.z)<=.0225+1e-8)));
 assert.ok(large.length<1000);
 let s=createScene('structures',20,12);for(const o of [b,p,wide])s=addObject(s,o);
 assert.deepEqual(decodeProject(encodeProject(s,lib),schema).scene,s);
});

test('electrical equipment retains detail after resizing; cabinet count is bounded and persists',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/equipos-electricos.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));
 let s=createScene('equipment',20,12);
 for(const [i,m] of pack.materials.entries()){
  const o=objectFromMaterial(m,'equipment-'+i,{x:0,y:0,z:0}),larger={...o,dimensions:{lengthM:o.dimensions.lengthM*1.5,widthM:o.dimensions.widthM*2,heightM:o.dimensions.heightM*1.2}};
  const f=visualSurfaces(larger,m),{lengthM:L,widthM:W,heightM:H}=larger.dimensions;
  assert.ok(f.length>6);assert.ok(f.every(q=>q.polygon.every(p=>Math.abs(p.x)<=L/2+1e-8&&Math.abs(p.y)<=W/2+1e-8&&Math.abs(p.z)<=H/2+1e-8)));
  s=addObject(s,o);
 }
 const config={rows:3,perRow:8,count:19},next=editObject(s,'equipment-2',{visual:{breakers:config}});
 assert.equal(visualSurfaces(next.objects[2],pack.materials[2]).filter(f=>f.color==='#e4e7e6').length,19*6);
 assert.deepEqual(decodeProject(encodeProject(next,lib),schema).scene,next);
 for(const breakers of [{rows:9,perRow:1,count:1},{rows:2,perRow:4,count:9},{rows:1,perRow:1,count:0}])assert.throws(()=>editObject(s,'equipment-2',{visual:{breakers}}));
});
test('equipment banks preserve separate inventory and follow the selected object rotation',async()=>{
 const {createScene,addObject,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const {buildEquipmentBank}=await import('../src/lib/proview/equipment-bank.js');
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/equipos-electricos.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));
 for(const m of pack.materials.slice(0,2)){
  const o={...objectFromMaterial(m,'base',{x:2,y:3,z:1}),rotation:{x:0,y:0,z:90}},s=addObject(createScene('bank',20,12),o),ids=Array.from({length:5},(_,i)=>'bank-'+i);
  for(const layout of ['wall','floor']){
   const result=buildEquipmentBank(s,o.id,m,{rows:2,columns:3,gapM:.1,layout},ids);
   assert.equal(s.objects.length,1);assert.equal(result.scene.objects.length,6);
   assert.equal(inspectSceneMaterials(result.scene,lib).groups[0].count,6);
   assert.ok(Math.abs(result.scene.objects[1].position.y-(3+o.dimensions.lengthM+.1))<1e-8);
   assert.equal(result.technicalApproval,false);
  }
  assert.throws(()=>buildEquipmentBank(s,o.id,m,{rows:101,columns:1,gapM:.1,layout:'floor'},ids));
 }
});


test('rectangular frame optionally generates independent plates and roof sheets with traceable cuts',async()=>{
 const {planRectangularFrame,applyRectangularFrame}=await import('../src/lib/proview/structures.js');
 const {createScene,encodeScene}=await import('../src/lib/proview/geometry.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const [profile,plate,roof]=JSON.parse(readFileSync(new URL('../../../docs/proview/estructuras-modulares.evp-materials.json',import.meta.url),'utf8')).materials;
 const s=createScene('covered-frame',12,8),opts={lengthM:6,widthM:4,heightM:3,bays:2},materials={post:profile,beam:profile,plate,roof},p=planRectangularFrame(s,materials,opts);
 assert.equal(p.profileCount,13);assert.equal(p.plateCount,6);assert.equal(p.roofCount,8);assert.equal(p.memberCount,27);
 assert.equal(p.technicalApproval,false);assert.equal(p.structuralAnalysis,false);
 const posts=p.scene.objects.filter(o=>o.id.startsWith('post-')),plates=p.scene.objects.filter(o=>o.id.startsWith('plate-')),roofs=p.scene.objects.filter(o=>o.id.startsWith('roof-'));
 for(const post of posts){
  const base=plates.find(o=>o.position.x===post.position.x&&o.position.y===post.position.y);
  assert.ok(base);assert.equal(base.position.z-base.dimensions.heightM/2,0);
  assert.ok(Math.abs(post.position.z-post.dimensions.lengthM/2-.018)<1e-10);
 }
 assert.equal(roofs.reduce((a,o)=>a+o.dimensions.lengthM*o.dimensions.widthM,0),24);
 for(const o of roofs){assert.ok(Math.abs(o.position.z-o.dimensions.heightM/2-(3+.018+.15))<1e-10);assert.deepEqual(o.materialRef,{id:roof.id,revision:roof.revision})}
 const ids=Array.from({length:p.memberCount},(_,i)=>'complete-'+i),a=applyRectangularFrame(s,materials,opts,ids);
 assert.deepEqual(a.scene.objects.map(o=>o.id),ids);
 assert.deepEqual(a.cuts.flatMap(c=>c.bars.flatMap(b=>b.pieces.map(q=>q.id))).sort(),ids.slice(0,13).sort());
 const h=createHistory(s);h.commit(a.scene);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),a.scene);
 assert.deepEqual(JSON.parse(encodeScene(a.scene)),a.scene);
 assert.throws(()=>planRectangularFrame(s,{...materials,post:plate},opts));
 assert.throws(()=>planRectangularFrame(s,{...materials,plate:roof},opts));
 assert.throws(()=>planRectangularFrame(s,{...materials,plate:{...plate,dimensions:{...plate.dimensions,lengthM:.1}}},opts));
 assert.throws(()=>planRectangularFrame(s,materials,{...opts,lengthM:12}));
 assert.throws(()=>planRectangularFrame(s,{...materials,roof:{...roof,dimensions:{...roof.dimensions,lengthM:.001,widthM:.001}}},opts));
 assert.throws(()=>applyRectangularFrame(s,materials,opts,ids.map(()=>ids[0])));
 assert.equal(s.objects.length,0);
});


test('plates can be added below several existing vertical columns, preserving unrelated objects and undo',async()=>{
 const {addColumnPlates}=await import('../src/lib/proview/structures.js');
 const {createScene,addObject,objectFromMaterial,editObject,encodeScene}=await import('../src/lib/proview/geometry.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const [profile,plate]=JSON.parse(readFileSync(new URL('../../../docs/proview/estructuras-modulares.evp-materials.json',import.meta.url),'utf8')).materials;
 let s=createScene('free-plates',12,8);
 for(const [id,x,z] of [['a',3,1.5],['b',6,1.7]]){s=addObject(s,objectFromMaterial(profile,id,{x,y:3,z}));s=editObject(s,id,{dimensions:{...profile.dimensions,lengthM:3},rotation:{x:0,y:-90,z:0}})}
 s=addObject(s,objectFromMaterial(profile,'beam',{x:5,y:6,z:4}));
 const columns=['a','b'].map(id=>({id,material:profile})),before=encodeScene(s);
 assert.throws(()=>addColumnPlates(s,columns,plate,['p1','p2']));
 const result=addColumnPlates(s,columns,plate,['p1','p2'],{lift:true});
 assert.equal(result.liftedCount,1);assert.equal(result.scene.objects.length,5);
 assert.ok(Math.abs(result.scene.objects[0].position.z-1.518)<1e-9);
 assert.deepEqual(result.scene.objects[1],s.objects[1]);assert.deepEqual(result.scene.objects[2],s.objects[2]);
 assert.ok(Math.abs(result.scene.objects[3].position.z-plate.dimensions.heightM/2)<1e-9);
 assert.ok(Math.abs(result.scene.objects[4].position.z-(.2-.018+plate.dimensions.heightM/2))<1e-9);
 assert.throws(()=>addColumnPlates(result.scene,columns,plate,['p3','p4'],{lift:true}));
 assert.throws(()=>addColumnPlates(s,[{id:'beam',material:profile}],plate,['p3'],{lift:true}));
 assert.throws(()=>addColumnPlates(editObject(s,'a',{locked:true}),columns,plate,['p3','p4'],{lift:true}));
 assert.equal(encodeScene(s),before);
 const h=createHistory(s);h.commit(result.scene);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),result.scene);
});
test('roof wave overrides preserve material identity, regenerate surfaces and survive scene roundtrip',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject,encodeScene,decodeScene}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const roof=JSON.parse(readFileSync(new URL('../../../docs/proview/estructuras-modulares.evp-materials.json',import.meta.url),'utf8')).materials[2];
 const s=addObject(createScene('waves',10,10),objectFromMaterial(roof,'roof',{x:3,y:3,z:2})),o=s.objects[0],original=visualSurfaces(o,roof);
 const wave={pitchM:.1,ribHeightM:.02},next=editObject(s,'roof',{visual:{roofWave:wave}}),q=next.objects[0],faces=visualSurfaces(q,roof);
 assert.ok(faces.length>original.length);assert.deepEqual(q.materialRef,o.materialRef);assert.deepEqual(q.dimensions,o.dimensions);
 assert.deepEqual(decodeScene(encodeScene(next)),next);assert.equal(roof.appearance.detail.pitchM,.22);
 const top=Math.max(...faces.flatMap(f=>f.polygon.map(p=>p.z)));
 assert.ok(Math.abs(top-(2-roof.dimensions.heightM/2+roof.dimensions.thicknessM+.02))<1e-9);
 for(const roofWave of [{pitchM:0,ribHeightM:.02},{pitchM:.1,ribHeightM:NaN},{pitchM:6,ribHeightM:.02},{pitchM:.1,ribHeightM:.02,extra:1}])assert.throws(()=>editObject(s,'roof',{visual:{roofWave}}));
 assert.deepEqual(editObject(next,'roof',{visual:{}}),s);
});


test('six additional steel profiles retain pinned sections, editable length and nominal material quantities',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {profileBetween,editProfileEndpoints,profileEndpoints}=await import('../src/lib/proview/spatial-tools.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {profileArea}=await import('../src/lib/proview/profile-surfaces.js');
 const {inspectSceneMaterials}=await import('../src/lib/proview/scene-materials.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/perfiles-acero.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);
 lib.import(JSON.stringify(pack));assert.equal(lib.list().length,6);
 let s=createScene('steel-profiles',20,12);
 for(const [i,m] of pack.materials.entries()){
  const a={x:2,y:i+1,z:2},b={x:5,y:i+1,z:2},o=profileBetween(m,'profile-'+i,a,b),faces=visualSurfaces(o,m),d=o.dimensions;
  assert.ok(faces.length>=16);assert.ok(faces.every(f=>f.polygon.length===4&&f.polygon.every(p=>Object.values(p).every(Number.isFinite))));
  const vertices=faces.flatMap(f=>f.polygon);
  assert.ok(vertices.every(p=>Math.abs(p.y-o.position.y)<=d.widthM/2+1e-9&&Math.abs(p.z-o.position.z)<=d.heightM/2+1e-9));
  // Sum planar cap areas; round profile is deliberately approximated by 24 segments.
  const caps=faces.filter(f=>f.polygon.every(p=>Math.abs(p.x-b.x)<1e-9));
  const renderedArea=caps.reduce((sum,f)=>sum+Math.abs(f.polygon.reduce((v,p,j)=>{const q=f.polygon[(j+1)%f.polygon.length];return v+(p.y-o.position.y)*(q.z-o.position.z)-(q.y-o.position.y)*(p.z-o.position.z)},0))/2,0);
  const expected=m.appearance.detail?profileArea(m.appearance.detail.style,d):d.widthM*d.heightM-(d.widthM-2*d.thicknessM)*(d.heightM-2*d.thicknessM);
  assert.ok(Math.abs(renderedArea/expected-(m.appearance.detail?.style==='profileRound'?24*Math.sin(2*Math.PI/24)/(2*Math.PI):1))<1e-9,m.id);
  s=addObject(s,o);
  s=editProfileEndpoints(s,o.id,m,a,{x:a.x,y:a.y,z:5});
  assert.ok(Math.abs(profileEndpoints(s.objects.at(-1)).b.z-5)<1e-9);
  assert.equal(s.objects.at(-1).dimensions.lengthM,3);
  const row=inspectSceneMaterials(s,lib).groups.find(g=>g.materialRef.id===m.id);
  assert.equal(row.nominalLengthM,3);assert.ok(Math.abs(row.nominalVolumeM3-3*expected)<1e-10);
  assert.equal(row.unknownMassCount,1);
 }
 assert.deepEqual(decodeProject(encodeProject(s,lib),schema).scene,s);
 const bad=structuredClone(pack);bad.materials=[{...bad.materials[1],category:'wood'}];assert.throws(()=>lib.preview(JSON.stringify(bad)));
});


test('beam between existing column tops respects support levels and commercial stock',async()=>{
 const {addBeamBetweenColumns}=await import('../src/lib/proview/structures.js');
 const {createScene,addObject,editObject}=await import('../src/lib/proview/geometry.js');
 const {profileBetween,profileEndpoints}=await import('../src/lib/proview/spatial-tools.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const profile=JSON.parse(readFileSync(new URL('../../../docs/proview/estructuras-modulares.evp-materials.json',import.meta.url),'utf8')).materials[0];
 let s=createScene('join-columns',12,8);
 for(const [id,x,y] of [['a',2,2],['b',5,6]])s=addObject(s,profileBetween(profile,id,{x,y,z:0},{x,y,z:3}));
 const cols=['a','b'].map(id=>({id,material:profile}));
 const result=addBeamBetweenColumns(s,cols,profile,'beam'),o=result.scene.objects.at(-1),p=profileEndpoints(o);
 assert.deepEqual(result.scene.objects.slice(0,2),s.objects);assert.equal(o.dimensions.lengthM,5);
 for(const [q,x,y] of [[p.a,2,2],[p.b,5,6]]){assert.ok(Math.abs(q.x-x)<1e-9&&Math.abs(q.y-y)<1e-9&&Math.abs(q.z-(3+profile.dimensions.heightM/2))<1e-9)}
 assert.throws(()=>addBeamBetweenColumns(result.scene,cols,profile,'duplicate'));
 assert.throws(()=>addBeamBetweenColumns(editObject(s,'a',{position:{x:2,y:2,z:2}}),cols,profile,'uneven'));
 assert.throws(()=>addBeamBetweenColumns(editObject(s,'b',{locked:true}),cols,profile,'locked'));
 assert.throws(()=>addBeamBetweenColumns(s,cols,{...profile,dimensions:{...profile.dimensions,lengthM:4}},'short'));
 const h=createHistory(s);h.commit(result.scene);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),result.scene);
});


test('shed and gable frames generate sloping rafters, correct sheet planes and conservative millimetre cuts',async()=>{
 const {planRectangularFrame,applyRectangularFrame}=await import('../src/lib/proview/structures.js');
 const {createScene,encodeScene}=await import('../src/lib/proview/geometry.js');
 const {profileEndpoints,localAxis}=await import('../src/lib/proview/spatial-tools.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const [profile,plate,roof]=JSON.parse(readFileSync(new URL('../../../docs/proview/estructuras-modulares.evp-materials.json',import.meta.url),'utf8')).materials;
 const s=createScene('pitched-frame',12,8),materials={post:profile,beam:profile,plate,roof},opts={lengthM:6,widthM:4,heightM:3,bays:2,slopeDeg:15};
 const angle=15*Math.PI/180,base=.018,near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
 for(const roofType of ['shed','gable']){
  const p=planRectangularFrame(s,materials,{...opts,roofType}),gable=roofType==='gable';
  near(p.riseM,(gable?2:4)*Math.tan(angle));near(p.roofAreaM2,24/Math.cos(angle));
  assert.equal(p.profileCount,gable?18:13);assert.equal(p.plateCount,6);assert.equal(p.roofCount,12);
  const posts=p.scene.objects.filter(o=>o.id.startsWith('post-')),rafters=p.scene.objects.filter(o=>o.id.startsWith('cross-')),sheets=p.scene.objects.filter(o=>o.id.startsWith('roof-'));
  const height=y=>3+(gable?Math.min(y-2,6-y):y-2)*Math.tan(angle)+base;
  for(const o of posts)near(o.position.z+o.dimensions.lengthM/2,height(o.position.y));
  for(const o of rafters){const e=profileEndpoints(o);near(e.a.z,height(e.a.y));near(e.b.z,height(e.b.y))}
  for(const o of sheets){
   const n=localAxis(o.rotation,'z'),distance=(profile.dimensions.heightM+roof.dimensions.heightM)/2;
   near(o.position.z-n.z*distance,height(o.position.y-n.y*distance));
   assert.ok(o.dimensions.lengthM<=roof.dimensions.lengthM+1e-10&&o.dimensions.widthM<=roof.dimensions.widthM+1e-10);
   near(Math.abs(o.rotation.y),15);
  }
  near(sheets.reduce((sum,o)=>sum+o.dimensions.lengthM*o.dimensions.widthM,0),p.roofAreaM2);
  const cuts=new Map(p.cuts.flatMap(c=>c.bars.flatMap(b=>b.pieces.map(q=>[q.id,q.lengthM]))));
  for(const o of [...posts,...rafters]){assert.ok(cuts.get(o.id)+1e-10>=o.dimensions.lengthM);assert.ok(cuts.get(o.id)-o.dimensions.lengthM<.00100001)}
  const ids=Array.from({length:p.memberCount},(_,i)=>roofType+'-'+i),result=applyRectangularFrame(s,materials,{...opts,roofType},ids);
  assert.deepEqual(result.scene.objects.map(o=>o.id),ids);
  const history=createHistory(s);history.commit(result.scene);assert.equal(history.undo(),true);assert.deepEqual(history.read(),s);assert.equal(history.redo(),true);assert.deepEqual(history.read(),result.scene);
 }
 const flat=planRectangularFrame(s,materials,{...opts,roofType:'flat',slopeDeg:0});assert.equal(flat.memberCount,27);assert.equal(flat.riseM,0);assert.equal(flat.roofAreaM2,24);
 for(const bad of [{roofType:'shed',slopeDeg:0},{roofType:'gable',slopeDeg:46},{roofType:'flat',slopeDeg:15},{roofType:'unknown',slopeDeg:15},{roofType:'shed',slopeDeg:45}])assert.throws(()=>planRectangularFrame(s,materials,{...opts,...bad}));
 assert.equal(encodeScene(s),encodeScene(createScene('pitched-frame',12,8)));
});


test('facade presets and instance patterns generate bounded panels and preserve pinned references',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject,encodeScene,decodeScene}=await import('../src/lib/proview/geometry.js');
 const {facadeDefaults,facadeTiles}=await import('../src/lib/proview/facade-surfaces.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/fachadas.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);
 lib.import(JSON.stringify(pack));assert.equal(lib.list().length,4);
 let s=createScene('facade-patterns',20,12);
 for(const [i,m] of pack.materials.entries()){
  const o=objectFromMaterial(m,'facade-'+i,{x:3+i*4,y:4,z:2}),style=m.appearance.detail.style,tiles=facadeTiles(o,style),faces=visualSurfaces(o,m);
  assert.ok(tiles.length>1&&tiles.length<=512);assert.equal(faces.length,6+5*tiles.length);
  assert.ok(faces.flatMap(f=>f.polygon).every(p=>Math.abs(p.x-o.position.x)<=1.5+1e-9&&Math.abs(p.y-o.position.y)<=.06+1e-9&&Math.abs(p.z-o.position.z)<=1.35+1e-9));
  s=addObject(s,o);
 }
 const old=s.objects[0],style=pack.materials[0].appearance.detail.style,facade={...facadeDefaults(style),pattern:'brick',pitchXM:.5,pitchZM:.2,gapM:.01,depthM:.03},h=createHistory(s);
 const next=editObject(s,old.id,{visual:{facade,parts:{body:'#aa4433',infill:'#eeeeee'}}}),q=next.objects[0],tiles=facadeTiles(q,style),faces=visualSurfaces(q,pack.materials[0]);
 assert.deepEqual(q.materialRef,old.materialRef);assert.deepEqual(q.dimensions,old.dimensions);
 assert.ok(tiles.length>facadeTiles(old,style).length);
 assert.ok(tiles.some(t=>Math.abs(t[0]-(-1.5+.25))<1e-9));
 assert.deepEqual(new Set(faces.map(f=>f.color)),new Set(['#aa4433','#eeeeee']));
 assert.equal(facadeTiles(q,style,{...facade,pitchXM:.03,pitchZM:.03}),null);
 assert.equal(facadeTiles(q,style,{...facade,depthM:.2}),null);
 assert.throws(()=>editObject(s,old.id,{visual:{facade:{...facade,gapM:.5}}}));
 assert.throws(()=>editObject(s,old.id,{visual:{facade:{...facade,pattern:'other'}}}));
 h.commit(next);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),next);
 assert.deepEqual(decodeScene(encodeScene(next)),next);
 assert.deepEqual(decodeProject(encodeProject(next,lib),schema).scene,next);
 const bad=structuredClone(pack);bad.materials=[{...bad.materials[0],category:'steel'}];assert.throws(()=>lib.preview(JSON.stringify(bad)));
});


test('urban catalog road markings, curb dimensions and parking parameters remain bounded and persist',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject,encodeScene,decodeScene}=await import('../src/lib/proview/geometry.js');
 const {roadDefaults,roadLayout}=await import('../src/lib/proview/road-surfaces.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/urbanizacion.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));assert.equal(lib.list().length,10);
 const m=pack.materials[1],style=m.appearance.detail.style,o=objectFromMaterial(m,'road',{x:10,y:8,z:.075}),s=addObject(createScene('urban',30,20),o);
 const road={...roadDefaults(style),lanes:3,divider:'solid',curbM:.2,arrows:true};
 const next=editObject(s,'road',{visual:{road,parts:{body:'#333333',infill:'#ffffff',frame:'#999999'}}}),q=next.objects[0],layout=roadLayout(q,style);
 assert.equal(layout.curbs.length,2);assert.equal(layout.marks.length,7);
 assert.deepEqual(q.materialRef,o.materialRef);assert.deepEqual(q.dimensions,o.dimensions);
 const faces=visualSurfaces(q,m);assert.ok(faces.length>6);assert.ok(faces.flatMap(f=>f.polygon).every(p=>Math.abs(p.x-10)<=6+1e-9&&Math.abs(p.y-8)<=3.5+1e-9&&p.z>=-1e-9&&p.z<=.15+1e-9));
 assert.equal(roadLayout(q,style,{...road,lanes:13}),null);
 assert.equal(roadLayout(q,style,{...road,curbM:3,lanes:12}),null);
 assert.equal(roadLayout({...q,dimensions:{...q.dimensions,lengthM:1000}},style,{...road,divider:'dashed',dashM:.1,gapM:.1}),null);
 assert.throws(()=>editObject(s,'road',{visual:{road:{...road,lanes:0}}}));
 assert.deepEqual(decodeScene(encodeScene(next)),next);
 const h=createHistory(s);h.commit(next);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),next);
 const parking=pack.materials.find(m=>m.appearance.detail?.style==='roadParking'),p=objectFromMaterial(parking,'parking',{x:0,y:0,z:0});
 assert.equal(roadLayout(p,'roadParking',{...roadDefaults('roadParking'),stalls:5}).marks.length,7);
 const crossing=pack.materials.find(m=>m.appearance.detail?.style==='roadCrossing'),c=objectFromMaterial(crossing,'crossing',{x:0,y:0,z:0});
 assert.ok(roadLayout(c,'roadCrossing').marks.length>1);
});


test('portable exterior catalog renders lightweight independent objects in editable envelopes',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {appearanceParts}=await import('../src/lib/proview/object-appearance.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/exteriores.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));assert.equal(lib.list().length,7);
 let s=createScene('exteriors',40,20);
 for(const [i,m] of pack.materials.entries()){
  const o=objectFromMaterial(m,'exterior-'+i,{x:3+i*4,y:5,z:m.dimensions.heightM/2}),faces=visualSurfaces(o,m);
  assert.ok(faces.length>6&&faces.length<150);
  assert.ok(faces.flatMap(f=>f.polygon).every(p=>Math.abs(p.x-o.position.x)<=o.dimensions.lengthM/2+1e-9&&Math.abs(p.y-o.position.y)<=o.dimensions.widthM/2+1e-9&&Math.abs(p.z-o.position.z)<=o.dimensions.heightM/2+1e-9),m.id);
  assert.ok(appearanceParts(o,m).includes('body'));
  s=addObject(s,o);
  const dimensions={...o.dimensions,lengthM:o.dimensions.lengthM*1.2,heightM:o.dimensions.heightM*.9};
  s=editObject(s,o.id,{dimensions,rotation:{x:0,y:0,z:90},visual:{parts:{body:'#ee4433'}}});
  const q=s.objects.at(-1),f=visualSurfaces(q,m);
  assert.deepEqual(q.materialRef,o.materialRef);assert.equal(f.length,faces.length);assert.ok(f.some(face=>face.color==='#ee4433'));
  assert.ok(f.flatMap(face=>face.polygon).every(p=>Math.abs(p.x-q.position.x)<=dimensions.widthM/2+1e-9&&Math.abs(p.y-q.position.y)<=dimensions.lengthM/2+1e-9&&Math.abs(p.z-q.position.z)<=dimensions.heightM/2+1e-9));
 }
 assert.deepEqual(decodeProject(encodeProject(s,lib),schema).scene,s);
 const bad=structuredClone(pack);bad.materials=[{...bad.materials[0],category:'steel'}];assert.throws(()=>lib.preview(JSON.stringify(bad)));
});


test('landscape catalog is deterministic, bounded and portable with editable density and seed',async()=>{
 const {createScene,addObject,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {landscapeDefaults}=await import('../src/lib/proview/landscape-surfaces.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const {createHistory}=await import('../src/lib/proview/history.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/paisajismo.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));assert.equal(lib.list().length,7);
 let s=createScene('landscape',40,20);
 for(const [i,m] of pack.materials.entries()){
  const o=objectFromMaterial(m,'landscape-'+i,{x:3+i*4,y:5,z:m.dimensions.heightM/2}),style=m.appearance.detail.style,faces=visualSurfaces(o,m);
  assert.ok(faces.length>6&&faces.length<300);
  assert.deepEqual(visualSurfaces(o,m),faces);
  if(['treeBroadleaf','treePalm','shrub','grassPatch'].includes(style))assert.ok(new Set(faces.map(f=>f.color)).size>=3,'foliage uses the chosen palette in multiple tones');
  assert.ok(faces.flatMap(f=>f.polygon).every(p=>Math.abs(p.x-o.position.x)<=o.dimensions.lengthM/2+1e-9&&Math.abs(p.y-o.position.y)<=o.dimensions.widthM/2+1e-9&&Math.abs(p.z-o.position.z)<=o.dimensions.heightM/2+1e-9),m.id);
  s=addObject(s,o);
  const landscape={...landscapeDefaults(style),seed:100};
  const next=editObject(s,o.id,{visual:{landscape}}),q=next.objects.at(-1);
  if(style!=='stone')assert.notDeepEqual(visualSurfaces(q,m),faces);
  assert.deepEqual(q.materialRef,o.materialRef);s=next;
  assert.ok(visualSurfaces({...q,visual:{landscape:{density:48,seed:65535}}},m).length<300);
 }
 assert.deepEqual(decodeProject(encodeProject(s,lib),schema).scene,s);
 const h=createHistory(s),q=editObject(s,s.objects[0].id,{visual:{landscape:{density:6,seed:42}}});h.commit(q);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),q);
 assert.throws(()=>editObject(s,s.objects[0].id,{visual:{landscape:{density:49,seed:42}}}));
 assert.throws(()=>editObject(s,s.objects[0].id,{visual:{landscape:{density:4,seed:-1}}}));
});


test('ambient presentation presets preserve scene data, picking IDs and lamp-only emission flags',async()=>{
 const {ambientSettings,ambientColor}=await import('../src/lib/proview/ambient-view.js');
 const {createScene,objectFromMaterial,addObject,encodeScene}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces,projectAxonometric}=await import('../src/lib/proview/view3d.js');
 const {buildGpuMesh}=await import('../src/lib/proview/gpu-viewport.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/exteriores.evp-materials.json',import.meta.url),'utf8')),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(pack));
 const m=pack.materials.find(m=>m.appearance.detail.style==='streetLight'),o=objectFromMaterial(m,'lamp',{x:3,y:3,z:3}),s=addObject(createScene('ambient',12,8),o),before=encodeScene(s);
 assert.equal(ambientColor('#887766',ambientSettings('normal')),'#887766');
 assert.notEqual(ambientColor('#887766',ambientSettings('sunny')),ambientColor('#887766',ambientSettings('cloudy')));
 assert.equal(ambientColor('#ffffff',ambientSettings('night')),'#38476b');
 assert.equal(ambientColor('#ffffff',ambientSettings('night'),true),'#ffffff');
 assert.equal(ambientColor('#ffffff',ambientSettings('night',false),true),'#38476b');
 assert.throws(()=>ambientSettings('storm'));assert.throws(()=>ambientSettings('night',1));
 const faces=visualSurfaces(o,m);assert.equal(faces.filter(f=>f.emissive).length,3);
 const projected=projectAxonometric(s,{library:lib});assert.ok(projected.faces.some(f=>f.emissive));
 const mesh=buildGpuMesh(s,lib);assert.deepEqual(mesh.ids,['','lamp']);
 const flags=Array.from(mesh.surface).filter((_,i)=>i%4===3);
 assert.equal(flags.filter(x=>x===8).length,18);assert.ok(flags.includes(0));
 assert.equal(encodeScene(s),before);
});

test('Workshop modules, containers, cable and custom layers survive export and transfer once to Studio',async()=>{
 const {sizePack}=await import('../src/lib/proview/module-size.js');
 const {createScene,objectFromMaterial,editObject}=await import('../src/lib/proview/geometry.js');
 const {assignLayer}=await import('../src/lib/proview/modeling.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {editProfileEndpoints}=await import('../src/lib/proview/spatial-tools.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const {prepareInventoryTransfer}=await import('../src/lib/proview/studio-inventory.js');
 const lib=createMaterialLibrary(schema),workshop=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url)));
 lib.import(JSON.stringify(workshop));
 const s=createScene('taller',20,12);
 for(const [w,l,n] of [[320,1.7,60],[500,1.953,120],[600,2.333,144],[620,2.465,144]]){
  const pkg=sizePack(w),m=pkg.materials[0];lib.import(JSON.stringify(pkg));
  assert.equal(m.dimensions.lengthM,l);assert.equal(m.pv.vocV,null);
  const o=objectFromMaterial(m,'pv'+w,{x:1,y:2,z:3});
  assert.equal(visualSurfaces(o,m).filter(face=>face.color===o.color).length,n);
  s.objects.push(o);
 }
 assert.throws(()=>sizePack(0));
 const kiosk=workshop.materials.find(m=>m.id.endsWith('.taquilla')),cable=workshop.materials.find(m=>m.id.endsWith('.cable'));
 const o=objectFromMaterial(kiosk,'kiosk',{x:3,y:4,z:2});
 assert.equal(o.cabin.layout,'kiosk');
 const open=structuredClone(kiosk);open.appearance.detail.interior=true;
 const roof=visualSurfaces(o,kiosk),inside=visualSurfaces(o,open);
 const atCenter=faces=>faces.some(f=>f.polygon.every(p=>p.z>3.15)&&f.polygon.some(p=>p.y<3.1)&&f.polygon.some(p=>p.y>4.9)&&f.polygon.some(p=>Math.abs(p.x-3)<.4));
 assert.ok(atCenter(roof));assert.ok(!atCenter(inside));
 s.objects.push(o,objectFromMaterial(cable,'wire',{x:2,y:3,z:4}));
 const revised=editProfileEndpoints(s,'wire',cable,{x:0,y:0,z:0},{x:3,y:0,z:4});
 assert.equal(revised.objects.at(-1).dimensions.lengthM,5);
 const grouped=assignLayer(revised,['kiosk','wire'],'Sala');
 const raw=encodeProject(grouped,lib),saved=decodeProject(raw,schema);
 assert.deepEqual(grouped,saved.scene);
 const scope={project:'pro',site:'s',dossier:'dos',generation:'g'},manual={id:'untouched',name:'Manual',qty:1,unit:'ud',cost:100};
 const project={id:'pro',companyId:'dos',sites:[{id:'s',materials:[manual]}]};
 const transfer=()=>prepareInventoryTransfer({scope,project,scene:saved.scene,library:saved.library});
 const initial=transfer();assert.equal(initial.added.length,6);assert.equal(initial.added.find(r=>r.unit==='m').qty,5);
 project.sites[0].materials=initial.change.value;assert.equal(transfer().added.length,0);assert.deepEqual(project.sites[0].materials[0],manual);
 assert.throws(()=>editObject(grouped,'kiosk',{cabin:{layout:'invalid',side:'right',offset:1}}));
});

test('Custom civil pieces and rectangular zones are counted separately without accepting deformed PV or fictitious area',async()=>{
 const {proposeInventory}=await import('../src/lib/proview/inventory-proposal.js');
 const {createScene,objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const {templatePoints}=await import('../src/lib/proview/modeling.js');
 const {sizePack}=await import('../src/lib/proview/module-size.js');
 const {prepareInventoryTransfer}=await import('../src/lib/proview/studio-inventory.js');
 const lib=createMaterialLibrary(schema),workshop=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url)));
 lib.import(JSON.stringify(workshop));lib.import(JSON.stringify(sizePack(620)));
 const scene=createScene('formas',20,12);
 const make=(suffix,id)=>objectFromMaterial(workshop.materials.find(m=>m.id.endsWith('.'+suffix)),id,{x:2,y:3,z:1});
 const form={kind:'cone',points:templatePoints('cone')};
 const zone=make('zona','zone');zone.dimensions.widthM=3.5;
 scene.objects.push(make('caja','stock'),{...make('caja','a'),form},{...make('caja','b'),form},zone);
 const {items}=proposeInventory(scene,lib);
 assert.equal(items.length,3);
 assert.equal(items.find(r=>r.unit==='m2').quantity,14);
 assert.equal(items.find(r=>r.name.endsWith('cono')).quantity,2);
 assert.equal(items.find(r=>!r.name.includes('a medida')).quantity,1);
 const scope={project:'p',site:'s',dossier:'d',generation:'g'},project={id:'p',companyId:'d',sites:[{id:'s',materials:[]}]};
 const run=()=>prepareInventoryTransfer({project,scope,scene,library:lib});
 project.sites[0].materials=run().change.value;
 assert.equal(run().added.length,0);assert.equal(run().unchanged.length,3);
 zone.form=form;assert.throws(run,/modificaciones/);delete zone.form;
 scene.objects.push({...objectFromMaterial(sizePack(620).materials[0],'fv',{x:5,y:5,z:2}),form});
 assert.throws(run,/modificaciones/);
});

test('Office includes a glazed window beside the door, and the ticket counter has a sunshade',async()=>{
 const {objectFromMaterial}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const workshop=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url)));
 const faces=key=>{const m=workshop.materials.find(m=>m.id.endsWith('.'+key));return visualSurfaces(objectFromMaterial(m,'o',{x:0,y:0,z:2}),m)};
 assert.ok(faces('oficina').some(f=>f.color==='#6d9caf'));
 assert.ok(faces('taquilla').some(f=>f.color==='#f0af53'));
 assert.ok(!faces('tecnico').some(f=>f.color==='#6d9caf'));
});

test('Portable demo has seven independent layers and a complete, non duplicated proposal',async()=>{
 const {exampleWorkshop}=await import('./proview-workshop-example.mjs');
 const {decodeProject}=await import('../src/lib/proview/project-package.js');
 const {proposeInventory}=await import('../src/lib/proview/inventory-proposal.js');
 const {scene,library}=decodeProject(exampleWorkshop(),schema);
 assert.equal(scene.objects.length,18);
 assert.equal(new Set(scene.objects.map(o=>o.groupName)).size,7);
 assert.equal(scene.objects.filter(o=>o.groupName==='Sala técnica').length,4);
 const {items}=proposeInventory(scene,library);
 assert.equal(items.find(i=>i.materialRef.id.endsWith('w620')).quantity,4);
 assert.equal(items.reduce((a,i)=>a+i.quantity,0),18);
});

test('Container openings accumulate, move and remove individually; old presets survive',async()=>{
 const {addCabinOpening,changeCabinOpening,cabinOpeningSpecs,validateCabinOpenings}=await import('../src/lib/proview/parametric-container.js');
 const {createScene,objectFromMaterial,editObject,addObject}=await import('../src/lib/proview/geometry.js');
 const {encodeProject,decodeProject}=await import('../src/lib/proview/project-package.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const workshop=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url))),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(workshop));
 const m=workshop.materials.find(m=>m.id.endsWith('.taquilla')),o=objectFromMaterial(m,'cabin',{x:6,y:5,z:2}),d=o.dimensions;
 const initial=cabinOpeningSpecs(d,o.cabin),first=addCabinOpening(d,o.cabin,'door','left',0,'door-a'),both=addCabinOpening(d,first,'window','left',1,'window-b');
 assert.equal(both.openings.length,initial.length+2);assert.deepEqual(both.openings.find(x=>x.id==='door-a'),first.openings.find(x=>x.id==='door-a'));
 const moved=changeCabinOpening(d,both,'window-b',{side:'left',offset:.95});
 const removed=changeCabinOpening(d,moved,'door-a',null);assert.equal(removed.openings.length,initial.length+1);
 assert.ok(removed.openings.some(x=>x.id==='window-b'));
 assert.throws(()=>validateCabinOpenings(d,[{...both.openings[0],id:'x'},both.openings[0]]),/solapan/);
 const s=editObject(addObject(createScene('cabin',20,20),o),o.id,{cabin:both});
 assert.deepEqual(decodeProject(encodeProject(s,lib),schema).scene,s);
 assert.ok(visualSurfaces(s.objects[0],m).length>0);
});

test('Dissolving an inserted face centre, edge and ring restores closed mesh',async()=>{
 const {insertVertices,dissolveVertices,checkedFaces}=await import('../src/lib/proview/mesh-edit.js');
 const {templatePoints,removeFormVertices}=await import('../src/lib/proview/modeling.js');
 const source={kind:'cage',points:templatePoints()};
 for(const action of [{face:0},{vertices:[0,1]},{ring:[0,1]}]){
  const mesh=insertVertices(source,action),ids=mesh.points.map((_,i)=>i).slice(8);
  const reduced=dissolveVertices(mesh,ids);
  assert.deepEqual(reduced.points,source.points);assert.equal(checkedFaces(reduced.faces,8).length,6);
  const o={position:{x:1,y:2,z:3},rotation:{x:9,y:10,z:37},dimensions:{lengthM:4,widthM:3,heightM:2},form:mesh};
  assert.deepEqual(removeFormVertices(o,ids).dimensions,o.dimensions);
 }
 assert.throws(()=>dissolveVertices(source,[0,1,2,3,4]),/cuatro/);
});
test('Scenario PV: clear, overcast, rain, obstruction and night; capacity stays nominal',async()=>{
 const {estimateInstantPv,sampleWeather,scenePvCapacity}=await import('../src/lib/proview/solar-analysis.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const m=starter.materials.find(m=>m.pv),lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const o=objectFromMaterial(m,'module',{x:5,y:5,z:1}),s=addObject(createScene('scenario',20,20),o),params={azimuthDeg:90,elevationDeg:90,performanceRatio:.97};
 const clear=estimateInstantPv(s,lib,params);assert.ok(Math.abs(clear.watts-m.pv.stcPowerW*.97)<1e-6);
 assert.equal(estimateInstantPv(s,lib,{...params,mode:'night'}).watts,0);
 assert.equal(estimateInstantPv(s,lib,{...params,elevationDeg:-20}).watts,0);
 assert.ok(estimateInstantPv(s,lib,{...params,mode:'rain'}).watts<clear.watts);
 const cloudy=estimateInstantPv(s,lib,{...params,mode:'cloudy',weather:{cloudCount:1,cloudMinutes:30,progress:50}});
 assert.equal(cloudy.weather.obscured,true);assert.ok(cloudy.watts<clear.watts);
 const shade=addObject(s,{...objectFromMaterial(starter.materials[0],'shade',{x:5,y:5,z:4}),dimensions:{lengthM:8,widthM:8,heightM:1}});
 assert.equal(estimateInstantPv(shade,lib,params).watts,0);
 assert.deepEqual(scenePvCapacity(s,lib),{panels:1,nominalW:m.pv.stcPowerW,watts:m.pv.stcPowerW,canSync:true});
 assert.throws(()=>sampleWeather({cloudCount:25}));
});

test('Confirmed electrical transfer only updates the scoped installation, never auto-averages',async()=>{
 const {prepareStudioDesignAssetWrite}=await import('../src/lib/proview/studio-design-assets.js');
 const {createScene,objectFromMaterial,addObject}=await import('../src/lib/proview/geometry.js');
 const {encodeProject}=await import('../src/lib/proview/project-package.js');
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const m=starter.materials.find(m=>m.pv);
 const scene=addObject(createScene('capacity',20,20),objectFromMaterial(m,'pv',{x:2,y:2,z:1}));
 const scope={dossier:'d1',project:'p1',generation:'g1',site:'s1'};
 const base={dossier:'d1',generation:'g1',revision:'r1',project:{id:'p1',companyId:'d1',sites:[{id:'s1',panels:18,watts:600,materials:[],budget:[{private:1}]},{id:'s2',panels:8,watts:320}]}};
 const opts={result:base,scope,expected:'r1',raw:encodeProject(scene,lib),schema,uuid:()=>crypto.randomUUID()};
 const none=await prepareStudioDesignAssetWrite(opts);assert.equal(none.payload.project.sites[0].panels,18);
 const yes=await prepareStudioDesignAssetWrite({...opts,syncElectrical:true});
 assert.equal(yes.payload.project.sites[0].panels,1);assert.equal(yes.payload.project.sites[0].watts,m.pv.stcPowerW);
 assert.deepEqual(yes.payload.project.sites[0].budget,base.project.sites[0].budget);assert.deepEqual(yes.payload.project.sites[1],base.project.sites[1]);
 assert.equal(base.project.sites[0].panels,18);
 await assert.rejects(prepareStudioDesignAssetWrite({...opts,raw:encodeProject(createScene('empty',20,20),lib),syncElectrical:true}),/potencia uniforme/);
});
