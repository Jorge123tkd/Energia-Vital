import test from 'node:test';
import assert from 'node:assert/strict';
import {createScene} from '../src/lib/proview/geometry.js';
import {createHistory} from '../src/lib/proview/history.js';
test('history replays immutable snapshots and drops alternate future',()=>{
 const a=createScene('demo',10,10),b=createScene('demo',20,10),c=createScene('demo',30,10);
 const h=createHistory(a);assert.equal(h.commit(a),false);assert.equal(h.commit(b),true);h.read().terrain.lengthM=99;assert.equal(h.read().terrain.lengthM,20);
 assert.equal(h.undo(),true);assert.deepEqual(h.read(),a);assert.equal(h.redo(),true);assert.deepEqual(h.read(),b);
 h.undo();h.commit(c);assert.equal(h.redo(),false);assert.deepEqual(h.read(),c);
});
test('history bounded by number of steps and rejects invalid snapshots atomically',()=>{
 const h=createHistory(createScene('demo',10,10),{maxSteps:2});
 for(let i=11;i<=15;i++)h.commit(createScene('demo',i,10));
 assert.deepEqual(h.status(),{undo:2,redo:0});assert.throws(()=>h.commit({}));
 assert.equal(h.read().terrain.lengthM,15);h.undo();h.undo();assert.equal(h.undo(),false);assert.equal(h.read().terrain.lengthM,13);
});
