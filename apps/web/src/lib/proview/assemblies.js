// Portable assemblies reuse the existing validated scene and material format.
import {validateScene,createScene,MAX_OBJECTS} from './geometry.js';
import {encodeProject,decodeProject} from './project-package.js';
import {createMaterialLibrary} from './material-library.js';
export function exportAssembly(scene,library,ids){
 const s=validateScene(scene),wanted=new Set(ids),objects=s.objects.filter(o=>wanted.has(o.id));
 if(!objects.length||objects.length!==wanted.size)throw Error('Selecciona piezas existentes');
 const anchor=objects[0].position;
 return encodeProject(validateScene({...createScene('assembly',1,1),objects:objects.map(o=>({...o,position:{x:o.position.x-anchor.x,y:o.position.y-anchor.y,z:o.position.z-anchor.z}}))}),library);
}
export function importAssembly(scene,library,raw,schema,position,newIds){
 const s=validateScene(scene),incoming=decodeProject(raw,schema);
 if(incoming.scene.id!=='assembly'||!incoming.scene.objects.length||s.objects.length+incoming.scene.objects.length>MAX_OBJECTS)throw Error('Conjunto inválido o fuera de límite');
 if(newIds.length!==incoming.scene.objects.length)throw Error('Identificadores de conjunto inválidos');
 const merged=createMaterialLibrary(schema);
 for(const lib of [library,incoming.library])for(const r of lib.list({allRevisions:true})){
  const m=r.material;
  merged.import(lib.export({packageId:'ev.proview.assembly.material',revision:m.revision,title:'Ficha de conjunto',refs:[{id:m.id,revision:m.revision}]}));
 }
 const objects=incoming.scene.objects.map((o,i)=>({...o,id:newIds[i],position:{x:position.x+o.position.x,y:position.y+o.position.y,z:position.z+o.position.z}}));
 return {scene:validateScene({...s,objects:[...s.objects,...objects]}),library:merged,ids:newIds};
}
