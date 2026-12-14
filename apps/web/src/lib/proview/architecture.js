// Wall segments with non-overlapping rectangular openings. No structural approval.
import {validateScene,objectFromMaterial,MAX_OBJECTS} from './geometry.js';
const must=(v,m)=>{if(!v)throw Error(m)};
const positive=v=>Number.isFinite(v)&&v>0&&v<=1000;
export function isBulkConstruction(m){return !!m&&['architecture','concrete'].includes(m.category)&&m.geometry==='box'&&m.unit==='m3'&&m.discipline!=='electrical'&&!m.pv&&!m.coverage&&m.dimensions.thicknessM===undefined}
export function planWall({lengthM,heightM,thicknessM,openings=[]}){
 must([lengthM,heightM,thicknessM].every(positive),'Dimensiones de pared inválidas');
 must(Array.isArray(openings)&&openings.length<=32,'Máximo 32 huecos por pared');
 for(const o of openings)must([o.x,o.z,o.widthM,o.heightM].every(Number.isFinite)&&o.x>=0&&o.z>=0&&positive(o.widthM)&&positive(o.heightM)&&o.x+o.widthM<=lengthM&&o.z+o.heightM<=heightM,'Hueco fuera de pared');
 for(let i=0;i<openings.length;i++)for(let j=i+1;j<openings.length;j++){const a=openings[i],b=openings[j];must(!(a.x<b.x+b.widthM&&b.x<a.x+a.widthM&&a.z<b.z+b.heightM&&b.z<a.z+a.heightM),'Huecos superpuestos')}
 const xs=[...new Set([0,lengthM,...openings.flatMap(o=>[o.x,o.x+o.widthM])])].sort((a,b)=>a-b),segments=[];
 for(let i=0;i<xs.length-1;i++){
  const x=xs[i],w=xs[i+1]-x,mid=x+w/2;
  const holes=openings.filter(o=>mid>o.x&&mid<o.x+o.widthM).sort((a,b)=>a.z-b.z);
  let z=0;
  for(const o of holes){if(o.z>z)segments.push({x,z,widthM:w,heightM:o.z-z});z=o.z+o.heightM}
  if(z<heightM)segments.push({x,z,widthM:w,heightM:heightM-z});
 }
 must(segments.length>0,'Pared sin material');
 return {segments,netAreaM2:segments.reduce((n,s)=>n+s.widthM*s.heightM,0),netVolumeM3:segments.reduce((n,s)=>n+s.widthM*s.heightM*thicknessM,0),technicalApproval:false};
}
export function buildWall(scene,material,options,ids){
 const s=validateScene(scene);must(isBulkConstruction(material),'Selecciona una ficha de material macizo de arquitectura u hormigón en m³');
 const plan=planWall(options),{originX=0,originY=0,baseZ=0,angleDeg=0,thicknessM}=options;
 must([originX,originY,baseZ,angleDeg].every(Number.isFinite)&&Math.abs(angleDeg)<=360,'Posición inválida');
 must(Array.isArray(ids)&&ids.length===plan.segments.length&&s.objects.length+ids.length<=MAX_OBJECTS,'Identificadores o capacidad inválidos');
 const a=angleDeg*Math.PI/180;
 const objects=plan.segments.map((p,i)=>{const x=p.x+p.widthM/2;return {...objectFromMaterial(material,ids[i],{x:originX+x*Math.cos(a),y:originY+x*Math.sin(a),z:baseZ+p.z+p.heightM/2}),dimensions:{lengthM:p.widthM,widthM:thicknessM,heightM:p.heightM},rotation:{x:0,y:0,z:angleDeg}}});
 return {scene:validateScene({...s,objects:[...s.objects,...objects]}),plan};
}
