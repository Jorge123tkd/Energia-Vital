// Every grip is defined in the local axes of the selected object. A corner
// scales proportionally about its opposite corner, regardless of camera angle.
import {localAxis} from './spatial-tools.js';
import {validateScene,objectVertices} from './geometry.js';
const keys=['lengthM','widthM','heightM'],axes=['x','y','z'];
function frame(objects){
 if(objects.length===1)return objects[0];
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity);
 for(const o of objects)for(const v of objectVertices(o))axes.forEach((k,i)=>{lo[i]=Math.min(lo[i],v[k]);hi[i]=Math.max(hi[i],v[k])});
 return {position:Object.fromEntries(axes.map((k,i)=>[k,(hi[i]+lo[i])/2])),dimensions:Object.fromEntries(keys.map((k,i)=>[k,hi[i]-lo[i]])),rotation:{x:0,y:0,z:0}};
}
export function scaleHandles(objects){
 if(!objects.length||objects.some(o=>o.locked))return [];
 const o=frame(objects),basis=axes.map(a=>localAxis(o.rotation,a));
 const grips=Array.from({length:8},(_,i)=>axes.map((_,j)=>i&(4>>j)?1:-1));
 if(objects.length===1)for(let i=0;i<3;i++)for(const sign of [-1,1])grips.push(axes.map((_,j)=>j===i?sign:0));
 return grips.map((signs,i)=>{
  const p=sign=>Object.fromEntries(axes.map(k=>[k,o.position[k]+sign*keys.reduce((a,key,j)=>a+signs[j]*o.dimensions[key]*basis[j][k]/2,0)]));
  return {index:i,point:p(1),pivot:p(-1),axis:i<8?-1:Math.floor((i-8)/2)};
 });
}
export function dragScale(scene,ids,handle,factor){
 if(!Number.isFinite(factor)||factor<=0||factor>10000)throw Error('Escala fuera de rango');
 const wanted=new Set(ids),targets=scene.objects.filter(o=>wanted.has(o.id));
 const grip=scaleHandles(targets)[handle];
 if(!grip||targets.length!==wanted.size)throw Error('Selección de escala no disponible');
 const objects=scene.objects.map(o=>{
  if(!wanted.has(o.id))return o;
  const dimensions={...o.dimensions},position={...o.position};
  keys.forEach((key,i)=>{
   if(grip.axis===-1||grip.axis===i)dimensions[key]*=factor;
   if(dimensions[key]<.001)throw Error('La dimensión mínima es 1 mm');
  });
  if(grip.axis===-1&&dimensions.thicknessM)dimensions.thicknessM*=factor;
  for(const k of axes)position[k]+=(factor-1)*(grip.axis===-1?o.position[k]-grip.pivot[k]:(grip.point[k]-grip.pivot[k])/2);
  return {...o,dimensions,position};
 });
 return validateScene({...scene,objects});
}

// Very short projections are common when looking along the diagonal of a box.
// Preserve the grab direction while keeping a normal pointer movement controllable.
export function projectedScaleFactor(spanX,spanY,dx,dy){
 const span=Math.hypot(spanX,spanY);
 if(![span,dx,dy].every(Number.isFinite)||span<1)throw Error('Gira la cámara para ver este eje');
 const change=(dx*spanX+dy*spanY)/(span*Math.max(112,span));
 // Follow the pointer 1:1 on a large projection until the last quarter.
 // Ease out on the way to the anchor instead of collapsing or reflecting the part.
 return change>=-.75?1+change:.25/(1+4*(-.75-change));
}
