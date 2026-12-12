import test from 'node:test';
import assert from 'node:assert/strict';
import {createScene,validateScene,validateTerrain,terrainVertices,terrainMetrics,projectTerrain,distanceM,encodeScene,decodeScene} from '../src/lib/proview/geometry.js';
const vertices=[{x:0,y:0},{x:10,y:0},{x:10,y:4},{x:4,y:4},{x:4,y:10},{x:0,y:10}];
test('rectangular compatibility and concave terrain area, perimeter and winding',()=>{
 const rect=createScene('legacy',20,12);
 assert.deepEqual(decodeScene(encodeScene(rect)),rect);
 assert.equal(terrainMetrics(rect.terrain).areaM2,240);
 assert.equal(terrainMetrics(rect.terrain).perimeterM,64);
 const t={vertices};
 assert.equal(terrainMetrics(t).areaM2,64);
 assert.equal(terrainMetrics(t).perimeterM,40);
 assert.deepEqual(terrainMetrics(t).sidesM,[10,4,6,6,4,10]);
 assert.equal(terrainMetrics({vertices:[...vertices].reverse()}).areaM2,64);
 const scene=validateScene({...rect,terrain:t});
 assert.deepEqual(decodeScene(encodeScene(scene)),scene);
 assert.deepEqual(terrainVertices(scene.terrain)[0],{x:0,y:0,z:0});
 for(const v of ['top','front','back','left','right'])assert.equal(projectTerrain(t,v).length,6);
 assert.equal(distanceM({x:0,y:0,z:0},{x:3,y:4,z:12}),13);
});
test('rejects crossing, touching, repeated, collinear and unsupported precision',()=>{
 const invalid=[
 [{x:0,y:0},{x:10,y:10},{x:0,y:10},{x:10,y:0}],
 [{x:0,y:0},{x:10,y:0},{x:5,y:0},{x:5,y:10}],
 [...vertices,vertices[0]],
 [{x:0,y:0},{x:1,y:0},{x:2,y:0}],
 [{x:0,y:0},{x:1.0001,y:0},{x:0,y:1}],
 [{x:0,y:0},{x:1,y:0},{x:NaN,y:1}],
 [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:5,y:0},{x:0,y:10}]
 ];
 for(const v of invalid)assert.throws(()=>validateTerrain({vertices:v}));
 assert.throws(()=>validateTerrain({vertices,lengthM:10}));
 assert.throws(()=>validateTerrain({vertices:[]}));
});
test('translated large coordinates preserve exact millimetre-scale area',()=>{
 const t={vertices:[{x:99999.999,y:99999.999},{x:100000,y:99999.999},{x:100000,y:100000},{x:99999.999,y:100000}]};
 assert.equal(terrainMetrics(t).areaM2,.000001);
 assert.equal(terrainMetrics({vertices:[{x:-100000,y:-100000},{x:100000,y:-100000},{x:100000,y:100000},{x:-100000,y:100000}]}).areaM2,40000000000);
});
