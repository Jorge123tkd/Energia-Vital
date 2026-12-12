import {validateScene,objectVertices} from './geometry.js';
const rad=d=>d*Math.PI/180;
export function sunVector(azimuthDeg,elevationDeg){
 if(!Number.isFinite(azimuthDeg)||azimuthDeg<0||azimuthDeg>360||!Number.isFinite(elevationDeg)||elevationDeg< -90||elevationDeg>90)throw Error('Ángulo solar inválido');
 const a=rad(azimuthDeg),e=rad(elevationDeg);
 return {x:Math.cos(e)*Math.sin(a),y:Math.cos(e)*Math.cos(a),z:Math.sin(e)};
}
function hull(points){
 const p=[...points].sort((a,b)=>a.x-b.x||a.y-b.y),cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 function half(list){const h=[];for(const x of list){while(h.length>=2&&cross(h.at(-2),h.at(-1),x)<=0)h.pop();h.push(x)}return h.slice(0,-1)}
 return [...half(p),...half([...p].reverse())];
}
// Ground plane z=0, opaque bounding boxes only. No irradiance or electrical loss model.
export function groundShadows(scene,{azimuthDeg,elevationDeg}){
 const s=validateScene(scene),sun=sunVector(azimuthDeg,elevationDeg);
 if(elevationDeg<=0)return {status:'below-horizon',shadows:[],technicalApproval:false};
 if(elevationDeg<1)return {status:'near-horizon',shadows:[],technicalApproval:false};
 if(s.objects.length>1000)throw Error('Simulación visual limitada a 1000 objetos');
 const shadows=[],excluded=[];
 for(const o of s.objects){
  const vertices=objectVertices(o);
  if(vertices.some(p=>p.z< -1e-8)){excluded.push(o.id);continue}
  const projected=vertices.map(p=>({x:p.x-Math.max(0,p.z)*sun.x/sun.z,y:p.y-Math.max(0,p.z)*sun.y/sun.z}));
  shadows.push({objectId:o.id,polygon:hull(projected)});
 }
 return {status:'manual-ground-envelope',sun,shadows,excluded,technicalApproval:false,energyLossEvaluated:false};
}
