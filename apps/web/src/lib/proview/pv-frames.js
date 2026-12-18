// Mounts are independent quantities. Coordinates are relative to the aluminium frame.
import {localAxis} from './spatial-tools.js';
import {objectFromMaterial} from './geometry.js';
const keys=['x','y','z'],xyz=f=>Object.fromEntries(keys.map(k=>[k,f(k)]));
const sub=(a,b)=>xyz(k=>a[k]-b[k]),dot=(a,b)=>keys.reduce((v,k)=>v+a[k]*b[k],0);
const norm=v=>Math.hypot(v.x,v.y,v.z);
const isPanel=o=>o?.geometry==='pvModule'&&!o.form;
const parallel=(a,b)=>isPanel(b)&&a.id!==b.id&&keys.every(k=>dot(localAxis(a.rotation,k),localAxis(b.rotation,k))>.99999999);
const half=(o,a)=>o.dimensions[a==='x'?'lengthM':'widthM']/2;
function basis(a,edge){
 if(!isPanel(a)||!['+x','-x','+y','-y'].includes(edge))throw Error('Selecciona el borde de un módulo rectangular');
 const axis=edge[1],along=axis==='x'?'y':'x',sign=edge[0]==='+'?1:-1;
 const x=localAxis(a.rotation,axis),y=localAxis(a.rotation,along),z=localAxis(a.rotation,'z');
 const point=(u,v,h)=>xyz(k=>a.position[k]+sign*x[k]*u+y[k]*v+z[k]*h);
 return {axis,along,point,x,y,z,sign};
}
export function adjacentPanel(a,objects,edge,gap,id){
 if(!Number.isFinite(gap)||gap<0||gap>.2)throw Error('Separación de 0 a 200 mm');
 const {axis,point,x,y,z,along}=basis(a,edge);
 const position=point(2*half(a,axis)+gap,0,0);
 if(objects.some(b=>{
  if(!parallel(a,b))return false;
  const v=sub(position,b.position);
  return Math.abs(dot(v,x))<half(a,axis)+half(b,axis)-1e-6&&Math.abs(dot(v,y))<half(a,along)+half(b,along)-1e-6&&Math.abs(dot(v,z))<(a.dimensions.heightM+b.dimensions.heightM)/2-1e-6;
 }))throw Error('Este borde ya tiene un panel');
 return {...a,id,position,locked:false};
}
// Only take a snap if its correction respects the active motion constraint.
export function frameSnap(o,objects,delta,gap,tolerance,allowed=()=>true){
 if(!isPanel(o)||!(gap>=0&&gap<=.2))return null;
 let best=null,limit=Math.min(.22,tolerance);
 for(const a of objects){
  if(!parallel(o,a))continue;
  const v=sub(xyz(k=>o.position[k]+delta[k]),a.position);
  if(norm(v)>Math.hypot(half(a,'x')+half(o,'x'),half(a,'y')+half(o,'y'))+gap+limit)continue;
  for(const edge of ['+x','-x','+y','-y']){
   const {axis,along,point,y}=basis(a,edge),t=dot(v,y);
   if(Math.abs(t)>half(a,along)+half(o,along)-.015)continue;
   const target=point(half(a,axis)+half(o,axis)+gap,Math.abs(t)<limit?0:t,(a.dimensions.heightM-o.dimensions.heightM)/2);
   const move=sub(target,o.position),correction=sub(move,delta),d=norm(correction);
   if(d<=limit&&allowed(correction)){best=move;limit=d}
  }
 }
 return best;
}
export function frameClamp(a,objects,edge,ratio,material,id){
 const {axis,along,point,x,y,z,sign}=basis(a,edge),middle=material.id.endsWith('.media');
 const across=half(a,axis),side=half(a,along),halfSpan=material.dimensions.widthM/2;
 if(!Number.isFinite(ratio)||ratio<0||ratio>1||side<halfSpan)throw Error('Posición de presilla inválida');
 const v=(ratio*2-1)*(side-halfSpan);
 let gap=null;
 for(const b of objects){
  if(!parallel(a,b))continue;
  const d=sub(b.position,a.position),g=sign*dot(d,x)-across-half(b,axis);
  if(g>=-1e-6&&g<=.05&&Math.abs(dot(d,z)+(b.dimensions.heightM-a.dimensions.heightM)/2)<.002&&Math.abs(dot(d,y)-v)+halfSpan<=half(b,along)+1e-6)gap=Math.min(g,gap??Infinity);
 }
 if(middle&&(gap===null||gap<.00999||gap>.03001))throw Error('La intermedia necesita otro marco a la misma altura y entre 10 y 30 mm de separación');
 if(!middle&&gap!==null)throw Error('Usa la intermedia entre dos marcos');
 const h=material.dimensions.heightM;
 const center=point(across+(middle?gap/2:0),v,a.dimensions.heightM/2-h/2+.012);
 if(objects.some(b=>b.materialRef.id.includes('.presilla.')&&norm(sub(center,b.position))<material.dimensions.widthM-1e-6))throw Error('Ya hay una presilla en ese punto');
 const clamp=objectFromMaterial(material,id,center);
 // Compose the panel orientation with a quarter-turn about its local normal.
 const ex=xyz(k=>sign*x[k]),ey=xyz(k=>(axis==='x'?sign:-sign)*y[k]);
 const pitch=Math.asin(Math.max(-1,Math.min(1,-ex.z))),deg=180/Math.PI;
 clamp.rotation=Math.abs(Math.cos(pitch))>1e-8?{x:Math.atan2(ey.z,z.z)*deg,y:pitch*deg,z:Math.atan2(ex.y,ex.x)*deg}:{x:0,y:pitch*deg,z:Math.atan2(-ey.x,ey.y)*deg};
 if(a.groupName)clamp.groupName=a.groupName;
 return clamp;
}
