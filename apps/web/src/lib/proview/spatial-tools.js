// World-space snapping, with explicit axis or screen-plane constraints.
import {objectVertices} from './geometry.js';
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
