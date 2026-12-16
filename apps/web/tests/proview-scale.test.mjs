import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createScene,objectFromMaterial,validateScene,projectScene,VIEWS} from '../src/lib/proview/geometry.js';
import {createMaterialLibrary} from '../src/lib/proview/material-library.js';
import {encodeScopedLocalProject,decodeScopedLocalProject} from '../src/lib/proview/local-scope.js';
const schema=JSON.parse(readFileSync(new URL('../../../docs/proview/material-package.schema.json',import.meta.url),'utf8'));
const starter=JSON.parse(readFileSync(new URL('../../../docs/proview/biblioteca-inicial.evp-materials.json',import.meta.url),'utf8'));
const scope={dossier:'qa-scale',project:'p1',generation:'g1',site:'s1'};
const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
const material=starter.materials[0];
function scene(n){return validateScene({...createScene('scale',200,200),objects:Array.from({length:n},(_,i)=>objectFromMaterial(material,'scale-'+i,{x:i%100*2,y:Math.floor(i/100)*2,z:1}))})}
test('geometry scale is separate from bounded portable project storage',()=>{
 const metrics=[];
 for(const n of [100,1000,10000]){
  const start=performance.now(),s=scene(n);
  const modelMs=performance.now()-start;
  const t=performance.now();
  for(const v of VIEWS)assert.equal(projectScene(s,v).length,n);
  const viewMs=performance.now()-t;
  let portableBytes=null,portableMs=null,limit=null;
  const p=performance.now();
  try{
   const raw=encodeScopedLocalProject(s,lib,scope);
   portableBytes=new TextEncoder().encode(raw).length;
   assert.equal(decodeScopedLocalProject(raw,schema,scope).scene.objects.length,n);
   portableMs=performance.now()-p;
  }catch(e){limit=e.message}
  assert.equal(limit,null);assert.ok(portableBytes>0);
  metrics.push({n,modelMs:Math.round(modelMs),fiveViewsMs:Math.round(viewMs),portableBytes,portableMs:portableMs===null?null:Math.round(portableMs),limit});
 }
 console.log('PROVIEW_SCALE '+JSON.stringify(metrics));
});

test('GPU detail plan and bounded surface cache preserve picking IDs and ignore reference image changes',async()=>{
 const {gpuDetailPlan,gpuMeshKey,buildGpuMesh}=await import('../src/lib/proview/gpu-viewport.js');
 const pack=JSON.parse(readFileSync(new URL('../../../docs/proview/paisajismo.evp-materials.json',import.meta.url),'utf8')),library=createMaterialLibrary(schema);library.import(JSON.stringify(pack));
 const m=pack.materials.find(m=>m.appearance.detail.style==='grassPatch');
 const s=validateScene({...createScene('gpu-scale',200,200),objects:Array.from({length:100},(_,i)=>objectFromMaterial(m,'grass-'+i,{x:i%10*5,y:Math.floor(i/10)*5,z:.06}))});
 const selection=new Set(),full=gpuDetailPlan(s,'detail',2),auto=gpuDetailPlan(s,'auto',2),low=gpuDetailPlan(s,'low',10),cache=new Map();
 assert.equal(full.simplified.size,0);assert.equal(auto.simplified.size,100);assert.equal(low.simplified.size,100);
 const detailed=buildGpuMesh(s,library,selection,true,{plan:full,cache});
 const reused=buildGpuMesh(s,library,selection,true,{plan:full,cache});
 assert.equal(reused.stats.cacheHits,100);assert.deepEqual(reused.vertices,detailed.vertices);assert.deepEqual(reused.surface,detailed.surface);
 assert.ok(reused.stats.cacheFaces<=30000);
 const simplified=buildGpuMesh(s,library,selection,true,{plan:auto,cache});
 assert.deepEqual(simplified.ids,detailed.ids);assert.ok(simplified.count<detailed.count);assert.equal(simplified.stats.simplifiedCount,100);
 assert.equal(gpuMeshKey(s,library,selection,true,full),gpuMeshKey({...s,references:{top:{data:'large-image'}}},library,selection,true,full));
 assert.notEqual(gpuMeshKey(s,library,selection,true,full),gpuMeshKey(s,library,selection,true,auto));
 assert.notEqual(gpuMeshKey(s,library,selection,true,full),gpuMeshKey(s,library,new Set(['grass-0']),true,full));
 console.log('PROVIEW_GPU_SCALE '+JSON.stringify({objects:s.objects.length,detailVertices:detailed.count,autoVertices:simplified.count,detailBufferBytes:detailed.vertices.byteLength+detailed.surface.byteLength,autoBufferBytes:simplified.vertices.byteLength+simplified.surface.byteLength,cacheHits:reused.stats.cacheHits}));
});
