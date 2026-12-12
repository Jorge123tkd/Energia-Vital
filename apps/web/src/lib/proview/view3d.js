import {validateScene,terrainVertices,objectVertices} from './geometry.js';
const rad=x=>x*Math.PI/180;
export function projectAxonometric(scene,{azimuthDeg=135,elevationDeg=35}={}){
 const s=validateScene(scene);
 if(!Number.isFinite(azimuthDeg)||azimuthDeg<0||azimuthDeg>360||!Number.isFinite(elevationDeg)||elevationDeg<10||elevationDeg>85)throw Error('Cámara inválida');
 if(s.objects.length>1000)throw Error('Vista 3D preliminar limitada a 1000 objetos');
 const a=rad(azimuthDeg),e=rad(elevationDeg),ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
 const project=p=>({u:p.x*ca-p.y*sa,v:-se*(p.x*sa+p.y*ca)+ce*p.z,depth:ce*(p.x*sa+p.y*ca)+se*p.z});
 const faces=[],indices=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
 for(const o of s.objects){
  const vertices=objectVertices(o).map(project);
  for(let i=0;i<indices.length;i++){
   const polygon=indices[i].map(k=>vertices[k]),[p,q,r]=polygon;
   const signed=(q.u-p.u)*(r.v-p.v)-(q.v-p.v)*(r.u-p.u);
   if(signed<=1e-10)continue;
   faces.push({objectId:o.id,face:i,color:o.color,polygon,depth:polygon.reduce((n,p)=>n+p.depth,0)/4});
  }
 }
 faces.sort((a,b)=>a.depth-b.depth||a.objectId.localeCompare(b.objectId)||a.face-b.face);
 return {terrain:terrainVertices(s.terrain).map(project),faces,method:'orthographic-axonometric-envelope',technicalApproval:false};
}
