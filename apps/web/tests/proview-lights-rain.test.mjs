import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ambientSettings,litRooms,streetLampSources} from '../src/lib/proview/ambient-view.js';
import {createScene,objectFromMaterial,validateScene,addObject,decodeScene,encodeScene} from '../src/lib/proview/geometry.js';
import {createMaterialLibrary} from '../src/lib/proview/material-library.js';
import {buildGpuMesh} from '../src/lib/proview/gpu-viewport.js';
import {localAxis} from '../src/lib/proview/spatial-tools.js';
import {visualSurfaces} from '../src/lib/proview/view3d.js';
import {rainVolume} from '../src/lib/proview/rain-volume.js';
import {ceilingPosition} from '../src/lib/proview/fixtures.js';
import {lightMatrix} from '../src/lib/proview/sun-depth.js';
const load=name=>JSON.parse(readFileSync(new URL('../../../docs/proview/'+name+'.json',import.meta.url)));
const library=createMaterialLibrary(load('material-package.schema'));
for(const k of ['iluminacion','exteriores','taller'])library.import(JSON.stringify(load(k+'.evp-materials')));
const get=id=>library.get('ev.proview.'+id,1).material;
const base=createScene('luces',22,12);
const room=objectFromMaterial(get('taller.oficina'),'room',{x:4,y:6,z:1.3});
room.rotation.z=65;
const scene=addObject(base,room);
test('An empty shop has no light and an installed light follows the rotated ceiling',()=>{
 assert.equal(litRooms(scene,library).size,0);
 assert.equal(streetLampSources(scene,library).length,0);
 let s=scene;
 for(const k of ['bombillo','plafon']){
  const m=get('luz.'+k),pos=ceilingPosition(room,m.dimensions,s.objects,localAxis);
  const f=objectFromMaterial(m,k,pos);f.rotation={...room.rotation};
  assert.ok(pos.z>room.position.z);
  assert.ok(visualSurfaces(f,m).some(p=>p.emissive));
  s=addObject(s,f);
 }
 assert.equal(streetLampSources(s,library).length,2);
 const neighbour={...room,id:'other',position:{...room.position,x:11}};
 const snapshot=encodeScene(addObject(s,neighbour));
 const restored=decodeScene(snapshot);
 assert.deepEqual([...litRooms(restored,library)],['room']);
 const mesh=buildGpuMesh(restored,library);
 assert.ok(mesh.surface.some((v,i)=>i%4===3&&v===21));
 assert.ok(mesh.surface.some((v,i)=>i%4===3&&v===5));
 assert.equal(encodeScene(restored),snapshot);
 assert.equal(ambientSettings('night').emission,1);
 assert.equal(ambientSettings('night',false).emission,0);
 assert.equal(ambientSettings('rain').emission,0);
});
test('The rain volume covers the scene and the roof is closer to the sky than the floor',()=>{
 const mesh=buildGpuMesh(validateScene(scene),library);
 const [x,y,w,h,z]=rainVolume(mesh);
 assert.ok(x<=0&&y<=0&&w>=22&&h>=12&&z>2.6);
 const m=lightMatrix(mesh,{x:0,y:0,z:1});
 assert.ok(m.every(Number.isFinite));assert.ok(m[10]<0);
 assert.ok(m[10]*2.5+m[14]<m[14]);
});
test('Individual light is persistent, tints the room, and zero disables the source',async()=>{
 const {roomLights,emissionSources,lightRGB}=await import('../src/lib/proview/ambient-view.js');
 const m=get('luz.bombillo'),f=objectFromMaterial(m,'lamp',ceilingPosition(room,m.dimensions,scene.objects,localAxis));
 const set=intensity=>decodeScene(encodeScene(addObject(scene,{...f,visual:{light:{color:'#00aaff',intensity}}})));
 const s=set(150),[{light}]=emissionSources(s,library);
 assert.deepEqual(lightRGB(light),[0,1,1.5]);assert.deepEqual(roomLights(s,library).get('room'),light);
 assert.ok(buildGpuMesh(s,library).surface.some((v,i)=>i%4===3&&v===24));
 assert.equal(litRooms(set(0),library).size,0);assert.equal(streetLampSources(set(0),library).length,0);
 for(const n of [-1,201,40.1,'100'])assert.throws(()=>set(n),/Luz/);
});
test('Openings cut all four container faces, avoid overlap, survive save and removal',async()=>{
 const {addCabinOpening,changeCabinOpening,cabinOpeningRects,containerSurfaces}=await import('../src/lib/proview/parametric-container.js');
 const d={lengthM:12,widthM:2.5,heightM:2.5};
 let c={layout:'standard',side:'left',offset:.5};
 for(const [side,kind] of [['left','kiosk'],['left','kiosk'],['right','door'],['right','door'],['front','window'],['back','door']]){
  c=addCabinOpening(d,c,kind,side,.5,'a'+(c.openings?.length??0));
 }
 assert.equal(c.openings.length,6);
 assert.throws(()=>addCabinOpening(d,c,'kiosk','front',.5,'more'),/No cabe/);
 assert.throws(()=>changeCabinOpening(d,c,'a1',{offset:.5}),/solapan/);
 const after=decodeScene(encodeScene(addObject(base,{...room,dimensions:d,cabin:c}))).objects[0].cabin;
 assert.deepEqual(cabinOpeningRects(d,after),cabinOpeningRects(d,c));
 const faces=containerSurfaces(d,'container','#667788',{},x=>x,{},undefined,after,true);
 assert.ok(faces.some(f=>f.windowPane&&f.polygon.every(([x])=>x< -5.9)));
 for(const {polygon} of faces)for(const [x,y,z] of polygon)assert.ok(Math.abs(x)<=6.0001&&Math.abs(y)<=1.2501&&Math.abs(z)<=1.2501);
 assert.equal(changeCabinOpening(d,c,'a4',null).openings.length,5);
 assert.throws(()=>changeCabinOpening(d,c,'a4',{side:'back',offset:0}),/solapan/);
 const front=changeCabinOpening(d,changeCabinOpening(d,c,'a5',null),'a4',{side:'back',offset:0});
 assert.equal(front.openings[4].side,'back');
});
test('ZIP catalog validates the same records, deduplicates and rejects tampered data and paths',async()=>{
 const {encodeMaterialZip,readMaterialFile}=await import('../src/lib/proview/material-zip.js');
 const raw=library.export({packageId:'ev.proview.demo.mixed',title:'Catálogo',revision:1,refs:library.list().map(r=>r.material)});
 const zip=encodeMaterialZip(raw),data=await readMaterialFile(zip);
 assert.equal(new TextDecoder().decode(data),raw);
 const second=createMaterialLibrary(load('material-package.schema'));
 assert.equal(second.import(data).added,library.list().length);
 assert.equal(second.import(data).added,0);
 for(const offset of [31,103,zip.length-12]){const bad=zip.slice();bad[offset]^=1;await assert.rejects(()=>readMaterialFile(bad),/ZIP/)}
 await assert.rejects(()=>readMaterialFile(zip.subarray(0,11)),/ZIP/);
});
test('Mobility sample renders in bounds, then imports again without duplicate records',async()=>{
 const lib=createMaterialLibrary(load('material-package.schema'));
 const raw=JSON.stringify(load('bonaire-movilidad.evp-materials'));
 assert.equal(lib.import(raw).added,6);assert.equal(lib.import(raw).repeated,6);
 for(const {material:m} of lib.list()){
  const obj=objectFromMaterial(m,'model',{x:0,y:0,z:0}),faces=visualSurfaces(obj,m,true);
  assert.ok(visualSurfaces(obj,m).length<150);
  if(m.appearance.detail.style==='vehicleMotorcycle')assert.ok(faces.length>200);
  for(const f of faces)for(const p of f.polygon)for(const [i,k] of ['x','y','z'].entries())
   assert.ok(Math.abs(p[k])<=m.dimensions[['lengthM','widthM','heightM'][i]]/2+1e-6,m.id+' '+k);
 }
});
test('The renderer adds vehicle detail on approach, reuses it and respects low quality',async()=>{
 const {gpuDetailPlan,gpuMeshKey}=await import('../src/lib/proview/gpu-viewport.js');
 const m=get('civil.exterior.moto'),s=addObject(base,objectFromMaterial(m,'bike',{x:5,y:4,z:.6})),cache=new Map();
 function render(q,px){
  const plan=gpuDetailPlan(s,q,px);
  return {key:gpuMeshKey(s,library,new Set(),true,plan),stats:buildGpuMesh(s,library,new Set(),true,{cache,plan}).stats};
 }
 const far=render('auto',22),near=render('auto',120),again=render('auto',121),low=render('low',120);
 assert.ok(far.stats.faceCount<150&&near.stats.faceCount>200&&low.stats.faceCount<150);
 assert.notEqual(near.key,far.key);assert.equal(again.key,near.key);assert.equal(again.stats.cacheHits,1);
});
