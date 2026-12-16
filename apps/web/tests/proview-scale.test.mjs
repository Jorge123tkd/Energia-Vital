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

// Synthetic design using exact historical catalog records (blob 6fc2e0acaa9ea2caca224ded9c3a348898883611, commit db80125d8bf1e5d3868e20c9f2e149e351dc479c).
const legacyProject={
  "format": "ev-proview-project",
  "schemaVersion": 1,
  "scene": {
    "format": "ev-proview-scene",
    "schemaVersion": 1,
    "id": "legacy-fixture",
    "terrain": {
      "lengthM": 20,
      "widthM": 12
    },
    "objects": [
      {
        "id": "old-0",
        "name": "Madera rectangular genérica",
        "materialRef": {
          "id": "ev.proview.civil.madera.rectangular",
          "revision": 1
        },
        "geometry": "box",
        "layer": "civil",
        "dimensions": {
          "lengthM": 3,
          "widthM": 0.1,
          "heightM": 0.05
        },
        "position": {
          "x": 2,
          "y": 4,
          "z": 0.025
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        },
        "color": "#ad8155",
        "locked": true
      },
      {
        "id": "old-1",
        "name": "Perfil tubular rectangular genérico",
        "materialRef": {
          "id": "ev.proview.civil.perfil.rectangular",
          "revision": 1
        },
        "geometry": "hollowRect",
        "layer": "civil",
        "dimensions": {
          "lengthM": 6,
          "widthM": 0.1,
          "heightM": 0.05,
          "thicknessM": 0.003
        },
        "position": {
          "x": 6,
          "y": 4,
          "z": 0.025
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        },
        "color": "#82949b",
        "locked": false
      },
      {
        "id": "old-2",
        "name": "Lámina de cubierta genérica",
        "materialRef": {
          "id": "ev.proview.civil.teja.lamina",
          "revision": 1
        },
        "geometry": "sheet",
        "layer": "civil",
        "dimensions": {
          "lengthM": 3,
          "widthM": 1,
          "heightM": 0.03,
          "thicknessM": 0.0005
        },
        "position": {
          "x": 10,
          "y": 4,
          "z": 0.015
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        },
        "color": "#9aabb2",
        "locked": false
      },
      {
        "id": "old-3",
        "name": "Módulo FV 320 W de ejemplo",
        "materialRef": {
          "id": "ev.proview.solar.fv.320.demo",
          "revision": 1
        },
        "geometry": "pvModule",
        "layer": "electrical",
        "dimensions": {
          "lengthM": 1.7,
          "widthM": 1,
          "heightM": 0.035
        },
        "position": {
          "x": 14,
          "y": 4,
          "z": 0.0175
        },
        "rotation": {
          "x": 0,
          "y": 0,
          "z": 0
        },
        "color": "#275b8e",
        "locked": false
      }
    ]
  },
  "packages": [
    {
      "format": "ev-proview-materials",
      "schemaVersion": 1,
      "packageId": "ev.proview.project.material",
      "revision": 1,
      "title": "Material de proyecto",
      "license": "CC0-1.0",
      "materials": [
        {
          "id": "ev.proview.civil.madera.rectangular",
          "revision": 1,
          "name": "Madera rectangular genérica",
          "category": "wood",
          "discipline": "civil",
          "geometry": "box",
          "dimensions": {
            "lengthM": 3,
            "widthM": 0.1,
            "heightM": 0.05
          },
          "unit": "m",
          "appearance": {
            "color": "#ad8155"
          },
          "technicalStatus": "illustrative",
          "source": "Ejemplo sintético para desarrollo; no ficha de fabricante"
        }
      ]
    },
    {
      "format": "ev-proview-materials",
      "schemaVersion": 1,
      "packageId": "ev.proview.project.material",
      "revision": 1,
      "title": "Material de proyecto",
      "license": "CC0-1.0",
      "materials": [
        {
          "id": "ev.proview.civil.perfil.rectangular",
          "revision": 1,
          "name": "Perfil tubular rectangular genérico",
          "category": "steel",
          "discipline": "civil",
          "geometry": "hollowRect",
          "dimensions": {
            "lengthM": 6,
            "widthM": 0.1,
            "heightM": 0.05,
            "thicknessM": 0.003
          },
          "unit": "m",
          "appearance": {
            "color": "#82949b"
          },
          "technicalStatus": "illustrative",
          "source": "Ejemplo sintético para desarrollo; no ficha de fabricante"
        }
      ]
    },
    {
      "format": "ev-proview-materials",
      "schemaVersion": 1,
      "packageId": "ev.proview.project.material",
      "revision": 1,
      "title": "Material de proyecto",
      "license": "CC0-1.0",
      "materials": [
        {
          "id": "ev.proview.civil.teja.lamina",
          "revision": 1,
          "name": "Lámina de cubierta genérica",
          "category": "roof",
          "discipline": "civil",
          "geometry": "sheet",
          "dimensions": {
            "lengthM": 3,
            "widthM": 1,
            "heightM": 0.03,
            "thicknessM": 0.0005
          },
          "unit": "ud",
          "appearance": {
            "color": "#9aabb2"
          },
          "technicalStatus": "illustrative",
          "source": "Ejemplo sintético para desarrollo; no ficha de fabricante",
          "coverage": {
            "usableWidthM": 0.9,
            "usableLengthM": 2.9
          }
        }
      ]
    },
    {
      "format": "ev-proview-materials",
      "schemaVersion": 1,
      "packageId": "ev.proview.project.material",
      "revision": 1,
      "title": "Material de proyecto",
      "license": "CC0-1.0",
      "materials": [
        {
          "id": "ev.proview.solar.fv.320.demo",
          "revision": 1,
          "name": "Módulo FV 320 W de ejemplo",
          "category": "solar",
          "discipline": "electrical",
          "geometry": "pvModule",
          "dimensions": {
            "lengthM": 1.7,
            "widthM": 1,
            "heightM": 0.035
          },
          "unit": "ud",
          "appearance": {
            "color": "#275b8e"
          },
          "technicalStatus": "illustrative",
          "source": "Ejemplo sintético para desarrollo; no ficha de fabricante",
          "pv": {
            "stcPowerW": 320,
            "vmpV": 32,
            "impA": 10,
            "vocV": 40,
            "iscA": 10.5,
            "tempCoeffPmaxPctPerC": null,
            "tempCoeffVocPctPerC": null,
            "tempCoeffIscPctPerC": null,
            "maxSystemVoltageV": null,
            "bifaciality": null
          }
        }
      ]
    }
  ]
};
test('historical v1 project retains pinned materials, geometry and locked state after upgrade and re-export',async()=>{
 const {decodeProject,encodeProject}=await import('../src/lib/proview/project-package.js');
 const {addObject}=await import('../src/lib/proview/geometry.js');
 const original=JSON.stringify(legacyProject),restored=decodeProject(original,schema);
 assert.deepEqual(restored.scene,legacyProject.scene);
 for(const p of legacyProject.packages){const m=p.materials[0];assert.deepEqual(restored.library.get(m.id,m.revision).material,m)}
 const urban=JSON.parse(readFileSync(new URL('../../../docs/proview/urbanizacion.evp-materials.json',import.meta.url),'utf8'));restored.library.import(JSON.stringify(urban));
 const m=urban.materials[0],combined=addObject(restored.scene,objectFromMaterial(m,'new-road',{x:10,y:8,z:m.dimensions.heightM/2}));
 const roundtrip=decodeProject(encodeProject(combined,restored.library),schema);
 assert.deepEqual(roundtrip.scene,combined);assert.deepEqual(roundtrip.scene.objects.slice(0,4),legacyProject.scene.objects);
 const scoped=decodeScopedLocalProject(encodeScopedLocalProject(combined,restored.library,scope),schema,scope);
 assert.deepEqual(scoped.scene,combined);assert.equal(JSON.stringify(legacyProject),original);
 console.log('PASS historical catalog v1 synthetic project compatibility and scope roundtrip');
});
