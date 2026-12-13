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
  if(n===100||n===1000){assert.equal(limit,null);assert.ok(portableBytes>0)}
  else assert.match(limit,/1 MiB|complejo/);
  metrics.push({n,modelMs:Math.round(modelMs),fiveViewsMs:Math.round(viewMs),portableBytes,portableMs:portableMs===null?null:Math.round(portableMs),limit});
 }
 console.log('PROVIEW_SCALE '+JSON.stringify(metrics));
});
