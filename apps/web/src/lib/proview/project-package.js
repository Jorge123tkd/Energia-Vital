import {validateScene} from './geometry.js';
import {createMaterialLibrary,parsePackageJSON,MAX_PACKAGE_BYTES} from './material-library.js';
import {inspectSceneMaterials} from './scene-materials.js';
const fail=m=>{throw Error(m)};
export function encodeProject(scene,library){
 const s=validateScene(scene),refs=new Map();
 for(const o of s.objects){const r=o.materialRef;refs.set(r.id+'@'+r.revision,r)}
 const packages=[];
 for(const r of refs.values()){
  if(!library.get(r.id,r.revision))fail('Falta ficha '+r.id+' r'+r.revision);
  packages.push(JSON.parse(library.export({packageId:'ev.proview.project.material',revision:r.revision,title:'Material de proyecto',refs:[r]})));
 }
 const raw=JSON.stringify({format:'ev-proview-project',schemaVersion:1,scene:s,packages});
 if(new TextEncoder().encode(raw).byteLength>MAX_PACKAGE_BYTES)fail('Proyecto portátil supera 1 MiB');
 // Apply the same parser complexity limits used when restoring.
 parsePackageJSON(raw);
 return raw;
}
export function decodeProject(raw,schema){
 const p=parsePackageJSON(raw);
 if(!p||Object.keys(p).sort().join(',')!=='format,packages,scene,schemaVersion'||p.format!=='ev-proview-project'||p.schemaVersion!==1||!Array.isArray(p.packages)||p.packages.length>10000)fail('Paquete de proyecto incompatible');
 const scene=validateScene(p.scene),library=createMaterialLibrary(schema),seen=new Set();
 const needed=new Set(scene.objects.map(o=>o.materialRef.id+'@'+o.materialRef.revision));
 for(const pack of p.packages){
  if(!Array.isArray(pack?.materials)||pack.materials.length!==1)fail('Se requiere una ficha por paquete');
  const m=pack.materials[0],key=m.id+'@'+m.revision;
  if(seen.has(key)||!needed.has(key))fail('Ficha duplicada o ajena al proyecto');
  library.import(JSON.stringify(pack));seen.add(key);
 }
 if(inspectSceneMaterials(scene,library).missing.length)fail('Proyecto incompleto: faltan referencias');
 return {scene,library};
}
