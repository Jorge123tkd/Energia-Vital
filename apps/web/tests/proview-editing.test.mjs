import test from 'node:test';
import assert from 'node:assert/strict';
import {createScene,addObject,objectFromMaterial,editObject,moveObjectsInView,duplicateObjects,removeObjects,snapDelta,encodeScene,projectPoint,VIEWS} from '../src/lib/proview/geometry.js';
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
