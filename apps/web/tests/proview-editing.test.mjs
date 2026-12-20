import test from 'node:test';
import assert from 'node:assert/strict';
import {createScene,addObject,objectFromMaterial,editObject,moveObjectsInView,duplicateObjects,removeObjects,snapDelta,encodeScene,projectPoint,VIEWS,arrayObjects,distanceInView} from '../src/lib/proview/geometry.js';
import {createHistory} from '../src/lib/proview/history.js';
const m={id:'demo.material',revision:1,name:'Perfil',geometry:'box',discipline:'civil',dimensions:{lengthM:3,widthM:.1,heightM:.05},appearance:{color:'#123456'}};
function fixture(){let s=createScene('demo',20,12);for(const [i,id] of ['a','b','c'].entries())s=addObject(s,objectFromMaterial(m,id,{x:i+3,y:i+2,z:1}));return s}
test('group movements preserve depth, spacing and other objects in all five views',()=>{
 const s=fixture(),before=encodeScene(s);
 for(const v of VIEWS){const next=moveObjectsInView(s,['b','a'],v,2,3);for(let i=0;i<2;i++){const old=projectPoint(s.objects[i].position,v),p=projectPoint(next.objects[i].position,v);assert.deepEqual(p,{u:old.u+2,v:old.v+3,depth:old.depth})}assert.deepEqual(next.objects[2],s.objects[2])}
 assert.equal(encodeScene(s),before);
});
test('copy retains pinned reference, uses caller ID mapping, and supports one-step history',()=>{
 const s=fixture(),h=createHistory(s);const copy=duplicateObjects(s,['b','a'],['d','e'],'top',1,.5);h.commit(copy);
 assert.deepEqual(copy.objects.map(o=>o.id),['a','b','c','e','d']);
 assert.deepEqual(copy.objects[3].materialRef,s.objects[0].materialRef);
 assert.deepEqual(copy.objects[3].position,{x:4,y:2.5,z:1});
 assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);
 assert.equal(h.redo(),true);assert.deepEqual(h.read(),copy);
 assert.deepEqual(removeObjects(copy,['d','e']),s);
});
test('group operations fail atomically for blocked, absent, duplicate and out-of-range objects',()=>{
 const s=editObject(fixture(),'b',{locked:true}),before=encodeScene(s);
 assert.throws(()=>moveObjectsInView(s,['a','b'],'top',1,1),/bloqueados/);
 assert.throws(()=>removeObjects(s,['a','b']),/bloqueados/);
 assert.throws(()=>duplicateObjects(s,['a','b'],['d','e'],'top',1,1),/bloqueados/);
 assert.throws(()=>moveObjectsInView(s,['a','missing'],'top',1,1));
 assert.throws(()=>moveObjectsInView(s,['a','a'],'top',1,1));
 assert.throws(()=>duplicateObjects(s,['a'],['c'],'top',1,1));
 assert.throws(()=>moveObjectsInView(s,['a'],'top',100000,0));
 assert.throws(()=>moveObjectsInView(s,['a'],'unknown',1,1));
 assert.equal(encodeScene(s),before);
});
test('snap is optional, preserves relative spacing and validates the step',()=>{
 assert.equal(snapDelta(.123,0),.123);
 assert.ok(Math.abs(snapDelta(.126,.01)-.13)<1e-12);
 assert.ok(Math.abs(snapDelta(-.16,.1)+.2)<1e-12);
 assert.throws(()=>snapDelta(1,.0001));assert.throws(()=>snapDelta(NaN,.1));
});

test('matrix includes original, preserves group geometry and maps IDs row-major',()=>{
 const s=fixture(),h=createHistory(s);
 const a=arrayObjects(s,['b','a'],['d','e','f','g','h','i'],'top',2,2,5,3);
 assert.equal(a.objects.length,9);
 assert.deepEqual(a.objects.slice(0,3),s.objects);
 assert.deepEqual(a.objects[3].position,{x:9,y:3,z:1});
 assert.deepEqual(a.objects[4].position,{x:8,y:2,z:1});
 assert.deepEqual(a.objects[7].position,{x:9,y:6,z:1});
 assert.deepEqual(a.objects[8].materialRef,s.objects[0].materialRef);
 h.commit(a);h.undo();assert.deepEqual(h.read(),s);
 const side=arrayObjects(s,['a'],['new'],'left',1,2,3,0);
 assert.deepEqual(side.objects[3].position,{x:3,y:-1,z:1});
});
test('matrix validates limits, ID collisions, and locking atomically',()=>{
 const s=fixture(),before=encodeScene(s);
 for(const [ids,newIds,v,rows,cols,u,w] of [
 [['a'],[],'top',1,1,1,1],[['a'],['d'],'top',1,2,0,1],[['a'],['a'],'top',1,2,1,1],[['a'],['d'],'top',1,2,100000,1],[['a'],[],'top',1000,1000,1,1],[['a'],['d'],'top',1.5,2,1,1]
 ])assert.throws(()=>arrayObjects(s,ids,newIds,v,rows,cols,u,w));
 assert.throws(()=>arrayObjects(editObject(s,'a',{locked:true}),['a'],['d'],'top',1,2,1,1));
 assert.equal(encodeScene(s),before);
});
test('projected measurements and zero coordinates are canonical',()=>{
 assert.equal(distanceInView({u:-3,v:2},{u:0,v:6}),5);
 assert.throws(()=>distanceInView({u:NaN,v:0},{u:1,v:1}));
 for(const v of VIEWS){const p=projectPoint({x:-0,y:0,z:0},v);assert.deepEqual(p,{u:0,v:0,depth:0})}
});


import {profileEndpoints,editProfileEndpoints,snapProfileEndpoint,profileBetween,canEditEnvelope,envelopeCorners,resizeEnvelopeCorner} from '../src/lib/proview/spatial-tools.js';
const profileMaterial={...m,id:'demo.profile',category:'steel',unit:'m',geometry:'hollowRect',dimensions:{lengthM:6,widthM:.18,heightM:.3,thicknessM:.006}};
const closePoint=(actual,expected)=>{for(const k of ['x','y','z'])assert.ok(Math.abs(actual[k]-expected[k])<1e-9,k+': '+actual[k]+' != '+expected[k])};
test('profile endpoint edit preserves the other end, section, material, appearance and undo history',()=>{
 let s=addObject(fixture(),objectFromMaterial(profileMaterial,'beam',{x:5,y:3,z:2}));
 s=editObject(s,'beam',{rotation:{x:25,y:0,z:0},color:'#abcdef',visual:{parts:{body:'#112233'}}});
 const before=s.objects.at(-1),{a}=profileEndpoints(before),b={x:a.x+3,y:a.y+2,z:a.z+2},h=createHistory(s);
 const next=editProfileEndpoints(s,'beam',profileMaterial,a,b),after=next.objects.at(-1);
 closePoint(profileEndpoints(after).a,a);closePoint(profileEndpoints(after).b,b);
 assert.deepEqual(next.objects.slice(0,-1),s.objects.slice(0,-1));
 assert.equal(after.dimensions.lengthM,Math.hypot(3,2,2));
 for(const k of ['widthM','heightM','thicknessM'])assert.equal(after.dimensions[k],before.dimensions[k]);
 for(const k of ['id','name','materialRef','geometry','layer','color','visual'])assert.deepEqual(after[k],before[k]);
 assert.equal(after.rotation.x,25);
 h.commit(next);assert.equal(h.undo(),true);assert.deepEqual(h.read(),s);assert.equal(h.redo(),true);assert.deepEqual(h.read(),next);
 assert.deepEqual(JSON.parse(encodeScene(next)),next);
});
test('profile endpoints support vertical and reversed direction without changing section',()=>{
 const s=addObject(fixture(),objectFromMaterial(profileMaterial,'beam',{x:5,y:3,z:2}));
 for(const [a,b] of [[{x:2,y:2,z:0},{x:2,y:2,z:4}],[{x:2,y:2,z:4},{x:2,y:2,z:0}],[{x:5,y:3,z:2},{x:1,y:3,z:2}]]){
  const after=editProfileEndpoints(s,'beam',profileMaterial,a,b).objects.at(-1);
  closePoint(profileEndpoints(after).a,a);closePoint(profileEndpoints(after).b,b);
  assert.equal(after.dimensions.lengthM,4);
 }
});
test('profile endpoints reject invalid coordinates, commercial overlength, locked objects and foreign revisions atomically',()=>{
 const s=addObject(fixture(),objectFromMaterial(profileMaterial,'beam',{x:5,y:3,z:2})),before=encodeScene(s),a={x:0,y:0,z:0},b={x:2,y:0,z:0};
 for(const bad of [a,{x:.0001,y:0,z:0},{x:7,y:0,z:0},{x:NaN,y:0,z:0},{x:100001,y:0,z:0},null])assert.throws(()=>editProfileEndpoints(s,'beam',profileMaterial,a,bad));
 assert.throws(()=>editProfileEndpoints(editObject(s,'beam',{locked:true}),'beam',profileMaterial,a,b));
 assert.throws(()=>editProfileEndpoints(s,'beam',{...profileMaterial,revision:2},a,b));
 assert.throws(()=>editProfileEndpoints(s,'beam',{...profileMaterial,unit:'ud'},a,b));
 assert.throws(()=>editProfileEndpoints(s,'missing',profileMaterial,a,b));
 assert.equal(encodeScene(s),before);
});

test('endpoint magnet uses true 3D distance, nearest candidate and unchanged target objects',()=>{
 const a={x:2,y:3,z:1},b={x:5,y:3,z:1},c={x:5,y:3,z:4};
 const first=profileBetween(profileMaterial,'target1',a,b),second=profileBetween(profileMaterial,'target2',c,{x:8,y:3,z:4});
 const point={x:5.03,y:3.02,z:1.01};
 const hit=snapProfileEndpoint(point,[first,second],.1);
 assert.equal(hit.objectId,'target1');assert.equal(hit.end,'b');closePoint(hit.point,b);
 assert.equal(snapProfileEndpoint({x:5,y:3,z:2.5},[first,second],.1).objectId,null);
 assert.equal(snapProfileEndpoint(point,[],.1).objectId,null);
 assert.throws(()=>snapProfileEndpoint(point,[first],6));
 const moving=profileBetween(profileMaterial,'moving',{x:5,y:0,z:1},{x:5,y:2.9,z:1});
 let s=createScene('magnet',20,12);for(const o of [moving,first,second])s=addObject(s,o);
 const fixed=profileEndpoints(moving).a,next=editProfileEndpoints(s,moving.id,profileMaterial,fixed,hit.point);
 closePoint(profileEndpoints(next.objects[0]).a,fixed);closePoint(profileEndpoints(next.objects[0]).b,b);
 assert.deepEqual(next.objects.slice(1),s.objects.slice(1));
});

test('anchored corner resizing preserves opposite corner for rotated box and sheet',()=>{
 const box={...m,category:'terrain',unit:'ud'},sheet={...box,id:'demo.sheet',geometry:'sheet',dimensions:{lengthM:3,widthM:2,heightM:.02,thicknessM:.002}};
 for(const material of [box,sheet]){
  let scene=addObject(createScene('corners',20,12),objectFromMaterial(material,'piece',{x:5,y:5,z:3}));
  scene=editObject(scene,'piece',{rotation:{x:15,y:25,z:35}});
  const original=scene.objects[0],corners=envelopeCorners(original);
  assert.equal(canEditEnvelope(original,material),true);
  for(const corner of [0,3,7])for(const axis of material.geometry==='sheet'?['x','y']:['x','y','z']){
   const idx=['x','y','z'].indexOf(axis),key=['lengthM','widthM','heightM'][idx],delta=corners[corner].signs[idx]*.2,next=resizeEnvelopeCorner(scene,'piece',material,corner,axis,delta),o=next.objects[0];
   assert.ok(Math.abs(o.dimensions[key]-original.dimensions[key]-.2)<1e-9);
   closePoint(envelopeCorners(o)[7-corner].point,corners[7-corner].point);
   assert.deepEqual(o.rotation,original.rotation);assert.deepEqual(o.materialRef,original.materialRef);
   for(const k of Object.keys(original.dimensions).filter(k=>k!==key))assert.equal(o.dimensions[k],original.dimensions[k]);
   const h=createHistory(scene);h.commit(next);assert.equal(h.undo(),true);assert.deepEqual(h.read(),scene);assert.equal(h.redo(),true);assert.deepEqual(h.read(),next);
  }
  assert.throws(()=>resizeEnvelopeCorner(scene,'piece',material,7,'x',-100));
  assert.throws(()=>resizeEnvelopeCorner(editObject(scene,'piece',{locked:true}),'piece',material,7,'x',.2));
  assert.throws(()=>resizeEnvelopeCorner(scene,'piece',{...material,appearance:{...material.appearance,detail:{style:'container'}}},7,'x',.2));
  if(material.geometry==='sheet')assert.throws(()=>resizeEnvelopeCorner(scene,'piece',material,7,'z',.2));
 }
});

test('crosspieces join arbitrary profile-axis anchors without modifying supports',async()=>{
 const {addProfileCrosspiece}=await import('../src/lib/proview/structures.js');
 const first=profileBetween(profileMaterial,'first',{x:2,y:2,z:0},{x:2,y:2,z:3}),second=profileBetween(profileMaterial,'second',{x:6,y:2,z:0},{x:6,y:2,z:3});
 let scene=createScene('braces',20,12);for(const o of [first,second])scene=addObject(scene,o);
 const supports=[{id:first.id,material:profileMaterial,fraction:0},{id:second.id,material:profileMaterial,fraction:1}];
 const result=addProfileCrosspiece(scene,supports,profileMaterial,'brace');
 assert.equal(result.lengthM,5);assert.deepEqual(result.scene.objects.slice(0,2),scene.objects);
 const ends=profileEndpoints(result.scene.objects[2]);closePoint(ends.a,{x:2,y:2,z:0});closePoint(ends.b,{x:6,y:2,z:3});
 assert.throws(()=>addProfileCrosspiece(result.scene,supports,profileMaterial,'duplicate'));
 assert.throws(()=>addProfileCrosspiece(scene,[{...supports[0],fraction:-1},supports[1]],profileMaterial,'bad'));
 const h=createHistory(scene);h.commit(result.scene);assert.equal(h.undo(),true);assert.deepEqual(h.read(),scene);assert.equal(h.redo(),true);assert.deepEqual(h.read(),result.scene);
});

test('camera preserves actual magnification and focus through all orientations, pan, pinch and zoom limits',async()=>{
 const {cameraProjection}=await import('../src/lib/proview/gpu-viewport.js');
 const {fitFrame,focusFrame,navigateFrame,cameraBox,atDepth}=await import('../src/lib/proview/navigation.js');
 const c=cameraProjection(135,35),w=1024,h=680;
 const initial=fitFrame(c,{minU:-10,maxU:12,minV:-2,maxV:8,minD:-5,maxD:9},w,h);
 const f=focusFrame(initial,[{x:17,y:-2,z:7},{x:17.2,y:-1.8,z:7.2}],w,h);
 assert.ok(f.zoom>16);
 const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8);
 for(const [a,e] of [[90,0],[270,0],[180,0],[0,0],[0,90],[0,-90],[327,74]]){
  const cam=cameraProjection(a,e),b=cameraBox(f,cam,w,h),p=cam.project(f.target);
  near(b[0]+b[2]/2,p.u);near(b[1]+b[3]/2,-p.v);near(w/b[2],f.scale*f.zoom);
  const deep=atDepth(f,cam,{x:-1,y:2,z:5});
  near(cam.project(deep.target).u,p.u);near(cam.project(deep.target).v,p.v);
  for(const ratio of [.0001,1,1.2,1000]){
   const n=navigateFrame(f,cam,{x:70,y:32},{x:50,y:80},ratio),q=cam.project(n.target);
   assert.ok(n.zoom>=.125&&n.zoom<=128);
   near(q.u+50/(n.scale*n.zoom),p.u+70/(f.scale*f.zoom));
   near(q.v-80/(n.scale*n.zoom),p.v-32/(f.scale*f.zoom));
  }
 }
});

test('Free form vertices keep the other world corners fixed, even after rotation; project and layers round trip',async()=>{
 const {modelVertices,moveVertex,assignLayer,widenLevel,templatePoints}=await import('../src/lib/proview/modeling.js');
 const {objectFromMaterial,createScene,editObject,decodeScene,encodeScene}=await import('../src/lib/proview/geometry.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {readFileSync}=await import('node:fs');
 const m=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url))).materials.find(m=>m.id.endsWith('.caja'));
 const s=createScene('modeling',20,12);
 const o={...objectFromMaterial(m,'box',{x:4,y:5,z:2}),rotation:{x:20,y:30,z:41}};
 s.objects=[o,{...o,id:'box2'}];
 const before=modelVertices(o),delta={x:.1,y:.01,z:.55};
 const next=editObject(s,'box',moveVertex(o,7,delta));
 for(const [i,p] of modelVertices(next.objects[0]).entries())for(const k of ['x','y','z'])assert.ok(Math.abs(p[k]-before[i][k]-(i===7?delta[k]:0))<1e-10);
 assert.equal(o.form,undefined);assert.equal(s.objects[0].groupName,undefined);
 const layer=assignLayer(next,['box','box2'],'Equipo técnico');
 const restored=decodeScene(encodeScene(layer));
 assert.deepEqual(restored,layer);
 assert.equal(restored.objects[1].layer,'civil');assert.equal(restored.objects[1].groupName,'Equipo técnico');
 assert.equal(assignLayer(layer,['box'],null).objects[0].groupName,undefined);
 assert.throws(()=>assignLayer(s,['box'],'   '));assert.throws(()=>assignLayer(s,['wrong'],'Prueba'));
 assert.throws(()=>moveVertex({...o,locked:true},1,delta));
 assert.throws(()=>editObject(s,'box',{form:{kind:'cage',points:[[Infinity,0,0]]}}));
 const wider={...o,...widenLevel(o,0,1.25)};
 assert.equal(wider.dimensions.lengthM,1.25);
 for(const [i,p] of modelVertices(wider).entries())if(i%2===1)for(const k of ['x','y','z'])assert.ok(Math.abs(before[i][k]-p[k])<1e-10);
 for(const kind of ['cone','half','round','cage']){
  const obj=editObject(s,'box',{form:{kind,points:templatePoints(kind)}}).objects[0];
  const surfaces=visualSurfaces(obj,m);
  assert.ok(surfaces.length>=12);
  for(const f of surfaces)for(const p of f.polygon)assert.ok(Object.values(p).every(Number.isFinite));
 }
});

test('Actual shadow depth falls on raised pavement, disappears behind the visible solid and follows the sun',async()=>{
 const {shadowMask}=await import('../src/lib/proview/shadow-overlay.js');
 const {cameraProjection}=await import('../src/lib/proview/gpu-viewport.js');
 const {sunVector}=await import('../src/lib/proview/solar-shadows.js');
 const {objectFromMaterial,createScene}=await import('../src/lib/proview/geometry.js');
 const {readFileSync}=await import('node:fs');
 const m=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url))).materials.find(m=>m.id.endsWith('.caja'));
 const s=createScene('floor',8,8);
 const floor={...objectFromMaterial(m,'floor',{x:4,y:4,z:1}),dimensions:{lengthM:8,widthM:8,heightM:2}};
 const box=objectFromMaterial(m,'car',{x:4,y:4,z:2.5});
 s.objects=[floor,box];
 const draw=az=>shadowMask(s,null,true,sunVector(az,45),cameraProjection(0,90),[0,-8,8,8],160,160);
 const east=draw(90),west=draw(270);
 const alpha=(image,x)=>image[4*(80*160+Math.round(x*20))+3];
 assert.ok(alpha(east,3)>0);assert.equal(alpha(east,4),0);assert.equal(alpha(east,5),0);
 assert.ok(alpha(west,5)>0);assert.equal(alpha(west,3),0);
 s.objects=[floor];assert.equal(alpha(draw(90),3),0);
});

test('Dragging one face or edge on a rotated and already edited piece leaves all other vertices fixed',async()=>{
 const {modelVertices,moveVertex,templatePoints}=await import('../src/lib/proview/modeling.js');
 const obj={position:{x:4,y:3,z:2},rotation:{x:13,y:35,z:72},dimensions:{lengthM:3,widthM:2,heightM:1}};
 const o={...obj,...moveVertex(obj,7,{x:.14,y:.11,z:.05})};
 const before=modelVertices(o),d={x:.25,y:-.2,z:.05};
 for(const [group,moving] of [['faceX',[4,5,6,7]],['faceY',[2,3,6,7]],['edge',[6,7]],['level',[1,3,5,7]]]){
  const after=modelVertices({...o,...moveVertex(o,7,d,group)});
  for(let i=0;i<8;i++)for(const k of ['x','y','z'])assert.ok(Math.abs(after[i][k]-before[i][k]-(moving.includes(i)?d[k]:0))<1e-10);
 }
 const half={...obj,form:{kind:'half',points:templatePoints('half')}};
 const beforeHalf=modelVertices(half),afterHalf=modelVertices({...half,...moveVertex(half,0,d,'edge')});
 assert.deepEqual(afterHalf.map((p,i)=>Math.abs(p.x-beforeHalf[i].x)>.001?i:null).filter(i=>i!==null),[0,13]);
 assert.throws(()=>moveVertex(half,0,d,'faceX'));
 assert.throws(()=>moveVertex({...obj,form:{kind:'cone',points:templatePoints('cone')}},0,d,'edge'));
});

test('A center, shared midpoint and complete subdivision work on curved and rectangular pieces',async()=>{
 const {checkedFaces,insertVertices}=await import('../src/lib/proview/mesh-edit.js');
 const {templatePoints,moveVertex,modelVertices,validateForm}=await import('../src/lib/proview/modeling.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {objectFromMaterial,createScene,encodeScene,decodeScene}=await import('../src/lib/proview/geometry.js');
 const {readFileSync}=await import('node:fs');
 const m=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url))).materials.find(m=>m.id.endsWith('.caja'));
 const o=objectFromMaterial(m,'box',{x:0,y:0,z:1}),s=createScene('scene',20,12);
 for(const kind of ['cage','round','half','cone']){
  const points=templatePoints(kind),base={kind,points};
  const form=validateForm(insertVertices(base,{vertices:[0,1]}));
  assert.equal(form.points.length,points.length+1);
  assert.equal(form.faces.filter(f=>f.includes(points.length)).length,2);
  assert.throws(()=>checkedFaces(form.faces.slice(1),form.points.length));
  const center=insertVertices(base,{face:kind==='cage'?5:0});
  const before=modelVertices({...o,form:center});
  const edited={...o,...moveVertex({...o,form:center},points.length,{x:0,y:0,z:.25})};
  assert.ok(Math.abs(modelVertices(edited).at(-1).z-before.at(-1).z-.25)<1e-9);
  assert.ok(visualSurfaces(edited,m).some(f=>f.polygon.some(p=>p.z===modelVertices(edited).at(-1).z)));
  const all=insertVertices(base,{vertices:points.map((_,i)=>i)});
  if(kind==='cage')assert.equal(all.points.length,20);
  s.objects=[edited,{...o,id:'next',form:all}];assert.deepEqual(decodeScene(encodeScene(s)),s);
 }
});
test('Opposite grip stays fixed at arbitrary rotation and projected measurements accumulate',async()=>{
 const {scaleHandles,dragScale}=await import('../src/lib/proview/scale-handles.js');
 const {projectedMeasurement}=await import('../src/lib/proview/spatial-tools.js');
 const {createScene}=await import('../src/lib/proview/geometry.js');
 const s=createScene('scale',8,8);
 const o={geometry:'box',layer:'civil',id:'a',name:'Giro',color:'#777777',materialRef:{id:'t.obj',revision:1},rotation:{x:42,y:-27,z:111},dimensions:{lengthM:2,widthM:1,heightM:3},position:{x:0,y:1,z:2},locked:false};
 for(const objects of [[o],[o,{...o,id:'b',position:{x:5,y:-3,z:0}}]]){
  s.objects=objects;
  for(const g of scaleHandles(objects)){
   const enlarged=dragScale(s,objects.map(o=>o.id),g.index,1.75),after=scaleHandles(enlarged.objects)[g.index];
   for(const k of ['x','y','z'])assert.ok(Math.abs(after.pivot[k]-g.pivot[k])<1e-9);
  }
 }
 assert.deepEqual(projectedMeasurement('path',[{u:0,v:0},{u:3,v:0},{u:3,v:4}]),{segments:[3,4],distanceM:7});
});

test('PV frame magnet and clamps keep the local plane on all four sides',async()=>{
 const {adjacentPanel,frameClamp,frameSnap}=await import('../src/lib/proview/pv-frames.js');
 const {localAxis}=await import('../src/lib/proview/spatial-tools.js');
 const {visualSurfaces}=await import('../src/lib/proview/view3d.js');
 const {readFileSync}=await import('node:fs');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/taller.evp-materials.json',import.meta.url)));
 const a={...fixture().objects[0],geometry:'pvModule',rotation:{x:18,y:12,z:47},groupName:'Azotea',dimensions:{lengthM:2,widthM:1,heightM:.03}};
 const [end,mid]=['final','media'].map(k=>pack.materials.find(m=>m.id.endsWith('.presilla.'+k)));
 for(const edge of ['+x','-x','+y','-y']){
  const b=adjacentPanel(a,[a],edge,.02,'p2'),t={...b,position:{...b.position,x:b.position.x-.009}};
  assert.throws(()=>adjacentPanel(a,[a,b],edge,.02,'p3'));
  const delta=frameSnap(t,[a,t],{x:0,y:0,z:0},.02,.05);
  assert.ok(Math.abs(delta.x-.009)<1e-8);
  assert.equal(frameSnap(t,[a,t],{x:0,y:0,z:0},.02,.004),null);
  assert.throws(()=>frameClamp(a,[a],edge,.5,mid,'c1'));
  const c=frameClamp(a,[a,b],edge,.5,mid,'c1');
  assert.equal(c.groupName,'Azotea');
  assert.throws(()=>frameClamp(a,[a,b,c],edge,.5,mid,'c2'));
  assert.throws(()=>frameClamp(a,[a,b],edge,.5,end,'c2'));
  for(const k of ['x','y','z'])assert.ok(Math.abs(localAxis(c.rotation,'z')[k]-localAxis(a.rotation,'z')[k])<1e-8);
  assert.ok(visualSurfaces(c,mid).length>20);
  assert.ok(visualSurfaces(frameClamp(a,[a],edge,.5,end,'c2'),end).length>20);
 }
});

test('Cuba sunrise to sunset in local time, rotated true north and portable studies',async()=>{
 const {cubaDaylight,designAzimuth}=await import('../src/lib/proview/solar-position.js');
 const {decodeScene}=await import('../src/lib/proview/geometry.js');
 const study=t=>cubaDaylight('2026-12-18',23.1,-82.36,t);
 const a=study(0),b=study(.5),c=study(1);
 assert.ok(a.utc<b.utc&&b.utc<c.utc&&a.azimuthDeg<130&&c.azimuthDeg>230);
 assert.ok(a.elevationDeg<.01&&c.elevationDeg<.01&&b.elevationDeg>42&&b.elevationDeg<45);
 assert.match(a.local,/^07:/);assert.match(c.local,/^17:/);
 assert.ok(cubaDaylight('2026-06-21',23.1,-82.36,.5).elevationDeg>88);
 assert.equal(designAzimuth(315,90),45);
 assert.throws(()=>cubaDaylight('2026-02-30',22,-81,.5));
 assert.throws(()=>cubaDaylight('2026-08-10',22,81,.5));
 const s={...fixture(),northDeg:82,solarSite:{latitude:22,longitude:-81,date:'2026-12-18',mode:'cuba'}};
 assert.deepEqual(decodeScene(encodeScene(s)),s);
 assert.throws(()=>encodeScene({...s,northDeg:361}));
 assert.throws(()=>encodeScene({...s,solarSite:{...s.solarSite,date:'2026-11-31'}}));
});

test('foreshortening a diagonal cannot collapse a solid with a short drag',async()=>{
 const {projectedScaleFactor:factor}=await import('../src/lib/proview/scale-handles.js');
 assert.equal(factor(200,0,100,55),1.5);
 assert.equal(factor(0,200,100,-50),.75);
 for(const [x,y] of [[2,2],[0,1],[-4,5],[-20,-4],[130,57]]){
  const n=Math.hypot(x,y);
  assert.ok(factor(x,y,-66*x/n,-66*y/n)>.4);
  assert.ok(factor(x,y,66*x/n,66*y/n)>1);
  assert.ok(factor(x,y,-500*x/n,-500*y/n)>0);
 }
});

test('new sites and technical copies start with independent empty inventories',async()=>{
 const {newScopedProject,copyTechnicalProject}=await import('../src/lib/studio-v2-editor.js');
 let n=0;const uid=()=>String(++n);
 const source=newScopedProject('d','Central',uid);
 assert.deepEqual(source.sites[0].materials,[]);assert.equal(source.sites[0].autoMaterials,false);
 source.sites[0].autoMaterials=true;source.sites[0].materials.push({name:'manual'});
 source.sites.push({...structuredClone(source.sites[0]),id:uid()});
 const copy=copyTechnicalProject(source,'d','Variante',true,uid);
 for(const s of copy.sites){assert.equal(s.autoMaterials,false);assert.deepEqual(s.materials,[])}
 copy.sites[0].materials.push({name:'piezas'});
 assert.deepEqual(copy.sites[1].materials,[]);assert.equal(source.sites[0].autoMaterials,true);
 assert.equal(source.sites[0].materials[0].name,'manual');
});

test('Ctrl edge insertion cuts just the parallel quad ring and shares the new vertices',async()=>{
 const {edgeRing,insertVertices,boundaries,edgePairs}=await import('../src/lib/proview/mesh-edit.js');
 const {templatePoints,validateForm}=await import('../src/lib/proview/modeling.js');
 for(const [kind,edge,count] of [['cage',[0,1],4],['round',[0,24],24],['half',[0,13],13],['cone',[0,24],1]]){
  const points=templatePoints(kind),base={kind,points},faces=boundaries(kind,points.length);
  assert.equal(edgeRing(faces,edge).length,count);
  const form=validateForm(insertVertices(base,{ring:edge}));
  assert.equal(form.points.length,points.length+count);
  if(kind!=='cone'){
   assert.equal(form.faces.length,faces.length+count);
   assert.ok(form.points.slice(points.length).every(p=>p[2]===.5));
   assert.equal(edgePairs(form.faces).filter(([a,b])=>a>=points.length&&b>=points.length).length,count);
   // A second ring above the first one still traverses the quads.
   const next=validateForm(insertVertices(form,{ring:[0,form.points.findIndex((p,i)=>i>=points.length&&p[0]===points[0][0]&&p[1]===points[0][1])]}));
   assert.equal(next.points.length,form.points.length+count);
  }
 }
});
