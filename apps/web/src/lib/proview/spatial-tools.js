// World-space snapping, with explicit axis or screen-plane constraints.
import {objectVertices,validateScene} from './geometry.js';
const axes=['x','y','z'];
const dot=(a,b)=>axes.reduce((n,k)=>n+a[k]*b[k],0);
const sub=(a,b)=>Object.fromEntries(axes.map(k=>[k,a[k]-b[k]]));
const add=(a,b)=>Object.fromEntries(axes.map(k=>[k,a[k]+b[k]]));
const scale=(a,n)=>Object.fromEntries(axes.map(k=>[k,a[k]*n]));
const length=a=>Math.hypot(a.x,a.y,a.z);
export function localAxis(rotation,axis){
 const a=rotation.x*Math.PI/180,b=rotation.y*Math.PI/180,c=rotation.z*Math.PI/180;
 const x=axis==='x'?1:0,y=axis==='y'?1:0,z=axis==='z'?1:0;
 const y1=y*Math.cos(a)-z*Math.sin(a),z1=y*Math.sin(a)+z*Math.cos(a);
 const x2=x*Math.cos(b)+z1*Math.sin(b),z2=-x*Math.sin(b)+z1*Math.cos(b);
 return {x:x2*Math.cos(c)-y1*Math.sin(c),y:x2*Math.sin(c)+y1*Math.cos(c),z:z2};
}
export function spatialSnap(moving,targets,delta,tolerance,{axis=null,normal=null}={}){
 if(!Number.isFinite(tolerance)||tolerance<=0||tolerance>5)throw Error('Tolerancia inválida');
 const anchors=o=>[o.position,...objectVertices(o)];
 const source=anchors(moving).map(p=>add(p,delta));
 // Limit worst case; never snap to a hidden or unselected target supplied by caller.
 let best=null;
 for(const target of targets.slice(0,10000)){
  if(target.id===moving.id)continue;
  if(length(sub(add(moving.position,delta),target.position))>Math.hypot(...Object.values(moving.dimensions))+Math.hypot(...Object.values(target.dimensions))+tolerance)continue;
  for(const b of anchors(target))for(const a of source){
   const offset=sub(b,a),d=length(offset);
   if(d>tolerance||best&&d>=best.distance)continue;
   const correction=axis?scale(axis,dot(offset,axis)):normal?sub(offset,scale(normal,dot(offset,normal))):offset;
   // Do not advertise alignment if the constrained motion cannot reach the anchor.
   if(length(sub(offset,correction))>Math.min(.001,tolerance/10))continue;
   best={delta:add(delta,correction),point:b,targetId:target.id,distance:d};
  }
 }
 return best||{delta,point:null,targetId:null};
}
export function resizeAlongLocalAxis(object,axis,delta){
 const key={x:'lengthM',y:'widthM',z:'heightM'}[axis];
 if(!key||!Number.isFinite(delta))throw Error('Escala inválida');
 const minimum=object.geometry==='hollowRect'&&axis!=='x'?2*object.dimensions.thicknessM+.001:.001;
 return {...object.dimensions,[key]:Math.max(minimum,object.dimensions[key]+2*delta)};
}

export function rotateWorld(rotation,axis,degrees){
 const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const turn=p=>axis==='x'?{x:p.x,y:c*p.y-s*p.z,z:s*p.y+c*p.z}:axis==='y'?{x:c*p.x+s*p.z,y:p.y,z:-s*p.x+c*p.z}:{x:c*p.x-s*p.y,y:s*p.x+c*p.y,z:p.z};
 const [x,y,z]=axes.map(k=>turn(localAxis(rotation,k)));
 const b=Math.asin(Math.max(-1,Math.min(1,-x.z)));
 const pitch=Math.abs(Math.cos(b))>1e-8;
 const toDeg=n=>n*180/Math.PI;
 return {x:pitch?toDeg(Math.atan2(y.z,z.z)):0,y:toDeg(b),z:pitch?toDeg(Math.atan2(x.y,x.x)):toDeg(Math.atan2(-y.x,y.y))};
}

export function selectionPivot(objects){
 if(!Array.isArray(objects)||!objects.length||objects.some(o=>o.locked))return null;
 return Object.fromEntries(axes.map(k=>[k,objects.reduce((sum,o)=>sum+o.position[k],0)/objects.length]));
}
function selected(scene,ids){
 const s=validateScene(scene),wanted=new Set(ids),objects=s.objects.filter(o=>wanted.has(o.id));
 if(objects.length!==wanted.size||!selectionPivot(objects))throw Error('Selección inexistente o bloqueada');
 return {s,objects,wanted};
}
export function transformSelection(scene,ids,{delta,axis,degrees,pivot}){
 const {s,objects,wanted}=selected(scene,ids);
 const center=pivot??selectionPivot(objects);
 if(delta){
  if(!axes.every(k=>Number.isFinite(delta[k])))throw Error('Desplazamiento inválido');
  return validateScene({...s,objects:s.objects.map(o=>wanted.has(o.id)?{...o,position:add(o.position,delta)}:o)});
 }
 if(!axes.includes(axis)||!Number.isFinite(degrees)||!axes.every(k=>Number.isFinite(center[k])))throw Error('Rotación inválida');
 const t=degrees*Math.PI/180,c=Math.cos(t),n=Math.sin(t);
 const turn=p=>axis==='x'?{x:p.x,y:c*p.y-n*p.z,z:n*p.y+c*p.z}:axis==='y'?{x:c*p.x+n*p.z,y:p.y,z:-n*p.x+c*p.z}:{x:c*p.x-n*p.y,y:n*p.x+c*p.y,z:p.z};
 return validateScene({...s,objects:s.objects.map(o=>wanted.has(o.id)?{...o,position:add(center,turn(sub(o.position,center))),rotation:rotateWorld(o.rotation,axis,degrees)}:o)});
}
export function snapGroup(objects,targets,delta,tolerance,constraint){
 const chosen=new Set(objects.map(o=>o.id)),others=targets.filter(o=>!chosen.has(o.id));
 if(objects.length*others.length>25000)return {delta,point:null,targetId:null,limited:true};
 let best=null;
 for(const o of objects){const m=spatialSnap(o,others,delta,tolerance,constraint);if(m.targetId&&(!best||m.distance<best.distance))best=m}
 return best??{delta,point:null,targetId:null};
}

export function placementFromView(view,u,v,depth,heightM){
 if(![u,v,depth,heightM].every(Number.isFinite)||heightM<=0)throw Error('Coordenadas de colocación inválidas');
 switch(view){
 case 'top':return {x:u,y:v,z:depth+heightM/2};
 case 'front':return {x:u,y:depth,z:v};
 case 'back':return {x:-u,y:depth,z:v};
 case 'right':return {x:depth,y:u,z:v};
 case 'left':return {x:depth,y:-u,z:v};
 default:throw Error('Elige una orientación ortográfica para colocar una pieza');
 }
}
