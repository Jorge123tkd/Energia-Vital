import {validateScene,terrainVertices,objectVertices} from './geometry.js';
const rad=x=>x*Math.PI/180;
// Physical cross-section for rectangular hollow stock. Coordinates use the
// same X/Y/Z Euler convention as geometry.js. No invented wall thickness.
export function materialSurfaces(o){
 const {lengthM:L,widthM:W,heightM:H,thicknessM:T}=o.dimensions;
 const outer=[[-W/2,-H/2],[W/2,-H/2],[W/2,H/2],[-W/2,H/2]];
 const a=rad(o.rotation.x),b=rad(o.rotation.y),c=rad(o.rotation.z);
 const transform=([x,y,z])=>{const y1=y*Math.cos(a)-z*Math.sin(a),z1=y*Math.sin(a)+z*Math.cos(a),x2=x*Math.cos(b)+z1*Math.sin(b),z2=-x*Math.sin(b)+z1*Math.cos(b);return {x:x2*Math.cos(c)-y1*Math.sin(c)+o.position.x,y:x2*Math.sin(c)+y1*Math.cos(c)+o.position.y,z:z2+o.position.z}};
 if(o.geometry!=='hollowRect'){
  const v=objectVertices(o);return [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]].map(ids=>ids.map(i=>v[i]));
 }
 const inner=[[-W/2+T,-H/2+T],[W/2-T,-H/2+T],[W/2-T,H/2-T],[-W/2+T,H/2-T]];
 const p=(x,ring,i)=>[x,...ring[i]],faces=[];
 for(let i=0;i<4;i++){const j=(i+1)%4;
  faces.push([p(-L/2,outer,i),p(-L/2,outer,j),p(L/2,outer,j),p(L/2,outer,i)]);
  faces.push([p(-L/2,inner,j),p(-L/2,inner,i),p(L/2,inner,i),p(L/2,inner,j)]);
  faces.push([p(-L/2,outer,j),p(-L/2,outer,i),p(-L/2,inner,i),p(-L/2,inner,j)]);
  faces.push([p(L/2,outer,i),p(L/2,outer,j),p(L/2,inner,j),p(L/2,inner,i)]);
 }
 return faces.map(f=>f.map(transform));
}

export function projectAxonometric(scene,{azimuthDeg=135,elevationDeg=35}={}){
 const s=validateScene(scene);
 if(!Number.isFinite(azimuthDeg)||azimuthDeg<0||azimuthDeg>360||!Number.isFinite(elevationDeg)||elevationDeg<10||elevationDeg>85)throw Error('Cámara inválida');
 if(s.objects.length>1000)throw Error('Vista 3D preliminar limitada a 1000 objetos');
 const a=rad(azimuthDeg),e=rad(elevationDeg),ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
 const project=p=>({u:p.x*ca-p.y*sa,v:-se*(p.x*sa+p.y*ca)+ce*p.z,depth:ce*(p.x*sa+p.y*ca)+se*p.z});
 const faces=[];
 for(const o of s.objects){
  const surfaces=materialSurfaces(o);
  for(let i=0;i<surfaces.length;i++){
   const polygon=surfaces[i].map(project),[p,q,r]=polygon;
   const signed=(q.u-p.u)*(r.v-p.v)-(q.v-p.v)*(r.u-p.u);
   if(signed<=1e-10)continue;
   faces.push({objectId:o.id,face:i,color:o.color,polygon,depth:polygon.reduce((n,p)=>n+p.depth,0)/4});
  }
 }
 faces.sort((a,b)=>a.depth-b.depth||a.objectId.localeCompare(b.objectId)||a.face-b.face);
 return {terrain:terrainVertices(s.terrain).map(project),faces,method:'orthographic-axonometric-envelope',technicalApproval:false};
}
