import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {VIEWS,createScene,objectFromMaterial,addObject,editObject,removeObject,moveInView,projectPoint,projectObject,projectScene,encodeScene,decodeScene,validateScene} from '../src/lib/proview/geometry.js';
const library=JSON.parse(readFileSync(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
const material={...library.materials[0],dimensions:{lengthM:6,widthM:2,heightM:3}};
const scene=()=>addObject(createScene('synthetic-site',20,10),objectFromMaterial(material,'object-1',{x:3,y:2,z:1.5}));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' != '+b);
test('all six views derive from one model with correct orientation, dimensions and hull',()=>{
 const s=scene();
 for(const v of VIEWS){const p=projectScene(s,v)[0];close(p.bounds.maxU-p.bounds.minU,['left','right'].includes(v)?2:6);close(p.bounds.maxV-p.bounds.minV,['top','bottom'].includes(v)?2:3);assert.equal(p.polygon.length,4)}
 const point={x:3,y:4,z:5};
 assert.deepEqual(projectPoint(point,'top'),{u:3,v:4,depth:5});
 assert.deepEqual(projectPoint(point,'front'),{u:3,v:5,depth:-4});
 assert.deepEqual(projectPoint(point,'back'),{u:-3,v:5,depth:4});
 assert.deepEqual(projectPoint(point,'left'),{u:-4,v:5,depth:-3});
 assert.deepEqual(projectPoint(point,'right'),{u:4,v:5,depth:3});
});
test('view editing preserves hidden depth and never mutates the original',()=>{
 const s=scene(),before=encodeScene(s);
 for(const v of VIEWS){
  const old=projectPoint(s.objects[0].position,v),moved=moveInView(s,'object-1',v,-2,1),now=projectPoint(moved.objects[0].position,v);
  close(now.u,old.u-2);close(now.v,old.v+1);close(now.depth,old.depth);
 }
 assert.equal(encodeScene(s),before);
 const edited=editObject(s,'object-1',{dimensions:{lengthM:6,widthM:2,heightM:4}});
 close(projectScene(edited,'front')[0].bounds.maxV-projectScene(edited,'front')[0].bounds.minV,4);
 assert.deepEqual(s.objects[0].dimensions,material.dimensions);
});
test('rotations derive all projections including inclined objects',()=>{
 const s=scene(),rot=editObject(s,'object-1',{rotation:{x:0,y:0,z:90}});
 const top=projectScene(rot,'top')[0].bounds;close(top.maxU-top.minU,2);close(top.maxV-top.minV,6);
 const side=editObject(s,'object-1',{rotation:{x:0,y:90,z:0}});
 const front=projectScene(side,'front')[0].bounds;close(front.maxU-front.minU,3);close(front.maxV-front.minV,6);
 const tilt=editObject(s,'object-1',{rotation:{x:0,y:30,z:0}});
 close(projectScene(tilt,'front')[0].bounds.maxV-projectScene(tilt,'front')[0].bounds.minV,6*.5+3*Math.sqrt(3)/2);
});
test('starter library geometry instantiates without changing material definitions',()=>{
 const original=JSON.stringify(library);let s=createScene('synthetic',20,20);
 for(const [i,m] of library.materials.entries())s=addObject(s,objectFromMaterial(m,'object-'+i,{x:i,y:0,z:1}));
 assert.equal(s.objects.length,4);assert.equal(s.objects[3].layer,'electrical');
 const updated=editObject(s,'object-0',{dimensions:{...s.objects[0].dimensions,lengthM:9}});
 assert.equal(updated.objects[0].materialRef.id,library.materials[0].id);
 assert.equal(JSON.stringify(library),original);
 assert.equal(s.objects[0].dimensions.lengthM,3);
 assert.deepEqual(decodeScene(encodeScene(updated)),updated);
});
test('rejects duplicate, unknown, unsafe and invalid geometry data; locked objects require explicit unlock',()=>{
 const s=scene(),o=s.objects[0];
 assert.throws(()=>addObject(s,o),/duplicado/);
 assert.throws(()=>editObject(s,o.id,{id:'other'}),/Campos/);
 assert.throws(()=>editObject(s,o.id,{position:{x:NaN,y:0,z:0}}));
 assert.throws(()=>editObject(s,o.id,{dimensions:{lengthM:0,widthM:1,heightM:1}}));
 assert.throws(()=>editObject(s,o.id,{rotation:{x:361,y:0,z:0}}));
 assert.throws(()=>projectPoint({x:0,y:0,z:0},'unknown'));
 assert.throws(()=>decodeScene('{"schemaVersion":2}'));
 assert.throws(()=>validateScene({...s,unknown:true}));
 assert.throws(()=>objectFromMaterial({...library.materials[1],dimensions:{lengthM:6,widthM:.1,heightM:.05,thicknessM:.03}},'bad',{x:0,y:0,z:0}),/Espesor/);
 const locked=editObject(s,o.id,{locked:true});
 assert.throws(()=>moveInView(locked,o.id,'top',1,1),/bloqueado/);
 assert.throws(()=>removeObject(locked,o.id));
 assert.equal(removeObject(editObject(locked,o.id,{locked:false}),o.id).objects.length,0);
});
test('depth ordering is deterministic and independent of material color',()=>{
 let s=scene();s=addObject(s,objectFromMaterial(material,'object-2',{x:3,y:2,z:5}));
 assert.deepEqual(projectScene(s,'top').map(p=>p.id),['object-1','object-2']);
 assert.equal(projectObject(s.objects[0],'top').depth,1.5);
});

test('place catalog solar panel on horizontal and tilted building roof without changing support',async()=>{
 const {placeMaterialOnSupport}=await import('../src/lib/proview/geometry.js');
 const m=library.materials[3],base=scene(),before=encodeScene(base);
 const flat=placeMaterialOnSupport(base,m,'solar-a','object-1',{offsetX:1,offsetY:.2,gapM:.01});
 assert.deepEqual(flat.objects[1].materialRef,{id:m.id,revision:m.revision});
 close(flat.objects[1].position.x,4);close(flat.objects[1].position.y,2.2);close(flat.objects[1].position.z,3+m.dimensions.heightM/2+.01);
 assert.equal(encodeScene(base),before);
 const tilted=editObject(base,'object-1',{rotation:{x:0,y:30,z:0}});
 const result=placeMaterialOnSupport(tilted,m,'solar-b','object-1'),p=result.objects[1],h=(material.dimensions.heightM+m.dimensions.heightM)/2;
 close(p.position.x,3+h*.5);close(p.position.z,1.5+h*Math.cos(Math.PI/6));assert.equal(p.rotation.y,30);
 assert.throws(()=>placeMaterialOnSupport(base,m,'solar-c','missing'));
 assert.throws(()=>placeMaterialOnSupport(base,m,'solar-c','object-1',{gapM:-.1}));
});

test('magnetic alignment snaps projected edges without changing hidden depth or material references',async()=>{
 const {snapSelectionInView}=await import('../src/lib/proview/geometry.js');
 let s=scene();s=addObject(s,objectFromMaterial(material,'target',{x:10,y:2,z:9}));
 const before=encodeScene(s),m=snapSelectionInView(s,['object-1'],'top',.96,.03,.1);
 assert.equal(m.snapped,true);close(m.du,1);close(m.dv,0);assert.equal(m.targetId,'target');
 const moved=moveInView(s,'object-1','top',m.du,m.dv);
 close(moved.objects[0].position.z,1.5);
 assert.deepEqual(moved.objects[0].materialRef,s.objects[0].materialRef);
 assert.equal(encodeScene(s),before);
 assert.equal(snapSelectionInView(s,['object-1'],'top',.96,.03,.1,[]).snapped,false);
 assert.equal(snapSelectionInView(s,['object-1'],'top',.6,.3,.1).snapped,false);
 assert.throws(()=>snapSelectionInView(s,['object-1'],'top',1,0,0));
});

test('reference opacity is independent, optional for legacy scenes and validated on round trip',()=>{
 const base=scene(),image={data:'data:image/png;base64,AAAA',x:0,y:0,widthM:20,heightM:10};
 const s=validateScene({...base,references:{top:{...image,opacity:0},front:{...image,opacity:.45},back:image,right:{...image,opacity:1}}});
 assert.deepEqual(decodeScene(encodeScene(s)),s);
 assert.equal(s.references.top.opacity,0);
 assert.equal(s.references.front.opacity,.45);
 assert.equal(s.references.right.opacity,1);
 assert.equal(Object.hasOwn(s.references.back,'opacity'),false);
 assert.deepEqual(validateScene({...base,reference:image}).references.top,image);
 for(const opacity of [-.01,1.01,NaN,Infinity,'0.5',null])assert.throws(()=>validateScene({...base,references:{top:{...image,opacity}}}));
});

test('bottom projection and reference transformations survive serialization',()=>{
 const base=scene(),image={data:'data:image/png;base64,AAAA',x:0,y:0,widthM:20,heightM:10};
 assert.deepEqual(projectPoint({x:3,y:4,z:5},'bottom'),{u:3,v:-4,depth:-5});
 const references=Object.fromEntries(VIEWS.map((v,i)=>[v,{...image,opacity:i/5,rotation:i*15,locked:i===5}]));
 const s=validateScene({...base,references});
 assert.deepEqual(decodeScene(encodeScene(s)),s);
 for(const patch of [{rotation:361},{rotation:NaN},{locked:1}])assert.throws(()=>validateScene({...base,references:{bottom:{...image,...patch}}}));
});
