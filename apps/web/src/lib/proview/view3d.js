import {isFixture,fixtureSurfaces} from './fixtures.js';
import {roomLights,litColor} from './ambient-view.js';
import {curvedSurfaces,deformSurfaces} from './modeling.js';
import {validateScene,terrainVertices,objectVertices} from './geometry.js';
import {containerSurfaces,isContainerStyle} from './parametric-container.js';
import {isEquipmentStyle,equipmentSurfaces} from './equipment-surfaces.js';
import {isStructuralStyle,structuralSurfaces} from './structural-surfaces.js';
import {isProfileStyle,profileSurfaces} from './profile-surfaces.js';
import {isFacadeStyle,facadeSurfaces} from './facade-surfaces.js';
import {isRoadStyle,roadSurfaces} from './road-surfaces.js';
import {isExteriorStyle,exteriorSurfaces} from './exterior-surfaces.js';
import {isLandscapeStyle,landscapeSurfaces} from './landscape-surfaces.js';
import {finishColor,partColor} from './object-appearance.js';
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

// Display-only detailed surfaces. The original material identity, dimensions
// and inventory remain unchanged. No inferred manufacturer data.
export function visualSurfaces(o,material,closeUp=false){
 if(!o.form)return originalSurfaces(o,material,closeUp);
 if(o.form.kind!=='cage')return curvedSurfaces(o,partColor(o,'body',finishColor(o)));
 const {form,...source}=o;
 return deformSurfaces(o,originalSurfaces(source,material,closeUp));
}
function originalSurfaces(o,material,closeUp){
 const color=finishColor(o),parts=o.visual?.parts??{},base=materialSurfaces(o).map(polygon=>({polygon,color:partColor(o,'body',color)}));
 const d=material?.appearance?.detail??(material?.geometry==='pvModule'?{style:'pv',frameWidthM:.025,cellRows:6,cellColumns:10}:null);
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions;
 const a=rad(o.rotation.x),b=rad(o.rotation.y),c=rad(o.rotation.z);
 const world=([x,y,z])=>{const y1=y*Math.cos(a)-z*Math.sin(a),z1=y*Math.sin(a)+z*Math.cos(a),x2=x*Math.cos(b)+z1*Math.sin(b),z2=-x*Math.sin(b)+z1*Math.cos(b);return {x:x2*Math.cos(c)-y1*Math.sin(c)+o.position.x,y:x2*Math.sin(c)+y1*Math.cos(c)+o.position.y,z:z2+o.position.z}};
 if(isFixture(o))return fixtureSurfaces(o,world,color);
 if(o.materialRef.id.startsWith('ev.proview.taller.presilla.')&&o.geometry==='box'){
  const mid=o.materialRef.id.endsWith('.media'),faces=[];
  function prism(ring,b,t,c){
   const bottom=ring.map(([x,y])=>world([x*L,y*W,b*H])),top=ring.map(([x,y])=>world([x*L,y*W,t*H]));
   faces.push({polygon:top,color:c},{polygon:bottom.slice().reverse(),color:c});
   ring.forEach((_,i)=>{const j=(i+1)%ring.length;faces.push({polygon:[bottom[i],bottom[j],top[j],top[i]],color:c})});
  }
  const bar=(l,r,b,t)=>prism([[l,-.5],[r,-.5],[r,.5],[l,.5]],b,t,color);
  bar(-.5,mid?.5:.13,.22,.34);bar(mid?-.08:.02,mid?.08:.13,-.5,.22);
  if(!mid)bar(.13,.5,-.5,-.4);
  const hex=radius=>Array.from({length:6},(_,i)=>[(mid?0:.02)+radius*Math.cos(i*Math.PI/3),radius*L/W*Math.sin(i*Math.PI/3)]);
  prism(hex(.122),.34,.495,'#858f9c');prism(hex(.06),.495,.5,'#303c49');
  return faces;
 }
 if(!d||o.geometry!==material.geometry)return base;
 if(!isContainerStyle(d.style)&&!isStructuralStyle(d.style)&&!isProfileStyle(d.style)&&!isFacadeStyle(d.style)&&!isRoadStyle(d.style)&&!isExteriorStyle(d.style)&&!isLandscapeStyle(d.style)&&!isEquipmentStyle(d.style)&&!['pv','door','window'].includes(d.style)&&Object.keys(o.dimensions).some(k=>o.dimensions[k]!==material.dimensions[k]))return base;
 if(isContainerStyle(d.style))return containerSurfaces(o.dimensions,d.style,color,d,world,parts,o.visual?.pump,o.cabin,d.interior===true)??base;
 if(isEquipmentStyle(d.style))return equipmentSurfaces(o,d,world,color,parts)??base;
 if(isLandscapeStyle(d.style))return landscapeSurfaces(o,d.style,world,color,parts)??base;
 if(isExteriorStyle(d.style))return exteriorSurfaces(o,d.style,world,color,parts,closeUp)??base;
 if(isRoadStyle(d.style))return roadSurfaces(o,d.style,world,color,parts)??base;
 if(isFacadeStyle(d.style))return facadeSurfaces(o,d.style,world,color,parts)??base;
 if(isProfileStyle(d.style))return profileSurfaces(o,d.style,world,partColor(o,'body',color))??base;
 if(isStructuralStyle(d.style))return structuralSurfaces(o,d,world,color,parts)??base;
 const out=[],add=(p,color=partColor(o,'body',finishColor(o)))=>out.push({polygon:p.map(world),color});
 if(d.style==='corrugated'){
  const pitch=d.pitchM,h=d.ribHeightM;if(!(pitch>0&&h>0&&h<=H&&pitch<=W&&W/pitch<=128))return base;
  const ys=[-W/2,W/2];for(let y=-W/2;y<W/2;y+=pitch){if(y>-W/2)ys.push(y);if(y+pitch/2<W/2)ys.push(y+pitch/2)}
  ys.sort((a,b)=>a-b);
  const z=y=>H/2-h+h*(1-Math.abs(2*((y+W/2)/pitch%1)-1)),bottom=-H/2;
  for(let i=0;i<ys.length-1;i++){const y=ys[i],q=ys[i+1],p=z(y),r=z(q);
   add([[-L/2,y,p],[L/2,y,p],[L/2,q,r],[-L/2,q,r]]);
   add([[-L/2,y,bottom],[-L/2,y,p],[-L/2,q,r],[-L/2,q,bottom]]);
   add([[L/2,y,bottom],[L/2,q,bottom],[L/2,q,r],[L/2,y,p]]);
  }
  add([[-L/2,-W/2,bottom],[L/2,-W/2,bottom],[L/2,-W/2,z(-W/2)],[-L/2,-W/2,z(-W/2)]]);
  add([[-L/2,W/2,bottom],[-L/2,W/2,z(W/2)],[L/2,W/2,z(W/2)],[L/2,W/2,bottom]]);
  add([[-L/2,-W/2,bottom],[-L/2,W/2,bottom],[L/2,W/2,bottom],[L/2,-W/2,bottom]]);
  return out;
 }
 const pv=d.style==='pv',opening=['door','window'].includes(d.style),f=d.frameWidthM,B=pv?W:H;
 if(!(pv||opening)||!(f>0&&2*f<Math.min(L,B)))return base;
 const frame=partColor(o,'frame',d.frameColor??'#b7c2ca'),infill=partColor(o,pv?'cells':'infill',o.visual?.finish?color:o.color!==material.appearance.color?o.color:(d.infillColor??o.color));
 // Replace the original visible face rather than layering coplanar polygons.
 out.push(...base.map((face,i)=>pv?{...face,color:i===4?partColor(o,'backsheet','#697981'):frame}:face).filter((_,i)=>pv?i!==5:i!==2&&i!==3));
 const rect=(x,y,w,h,color)=>{
  const start=out.length;
  if(pv)add([[x,y,H/2],[x+w,y,H/2],[x+w,y+h,H/2],[x,y+h,H/2]],color);
  else{add([[x,-W/2,y],[x+w,-W/2,y],[x+w,-W/2,y+h],[x,-W/2,y+h]],color);add([[x,W/2,y],[x,W/2,y+h],[x+w,W/2,y+h],[x+w,W/2,y]],color)}
  if(!o.visual?.finish&&(pv||d.style==='window'))for(let i=start;i<out.length;i++)out[i].finish=color===frame?'aluminum':'glass';
 };
 rect(-L/2,-B/2,L,f,frame);rect(-L/2,B/2-f,L,f,frame);
 rect(-L/2,-B/2+f,f,B-2*f,frame);rect(L/2-f,-B/2+f,f,B-2*f,frame);
 const rows=pv?d.cellRows:1,cols=pv?d.cellColumns:1;
 if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||rows*cols>256)return base;
 const w=(L-2*f)/cols,h=(B-2*f)/rows;
 if(pv){
  // Glass/backplane and separated cell faces. A tiny inset gives both GPU and
  // SVG a distinct grid without painting lines or changing technical data.
  const gap=Math.min(.003,w*.06,h*.06),z=H/2-Math.min(.0002,H*.01);
  add([[-L/2+f,-B/2+f,z],[L/2-f,-B/2+f,z],[L/2-f,B/2-f,z],[-L/2+f,B/2-f,z]],'#172732');
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)rect(-L/2+f+i*w+gap,-B/2+f+j*h+gap,w-2*gap,h-2*gap,infill);
 }else rect(-L/2+f,-B/2+f,L-2*f,B-2*f,infill);
 return out;
}
export function projectAxonometric(scene,{azimuthDeg=135,elevationDeg=35,library}={}){
 const s=validateScene(scene);
 if(!Number.isFinite(azimuthDeg)||azimuthDeg<0||azimuthDeg>360||!Number.isFinite(elevationDeg)||elevationDeg< -90||elevationDeg>90)throw Error('Cámara inválida');
 if(s.objects.length>1000)throw Error('Vista 3D preliminar limitada a 1000 objetos');
 const a=rad(azimuthDeg),e=rad(elevationDeg),ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
 const project=p=>({u:p.x*ca+p.y*sa,v:se*(-p.x*sa+p.y*ca)+ce*p.z,depth:ce*(p.x*sa-p.y*ca)+se*p.z});
 const faces=[],lit=roomLights(s,library);
 for(const o of s.objects){
  const material=s.objects.length<=150||o.cabin||o.id===library?.interiorId?library?.get(o.materialRef.id,o.materialRef.revision,o.id)?.material:null;
  const surfaces=visualSurfaces(o,material,s.objects.length<=24);
  for(let i=0;i<surfaces.length;i++){
   const polygon=surfaces[i].polygon.map(project),[p,q,r]=polygon;
   const signed=(q.u-p.u)*(r.v-p.v)-(q.v-p.v)*(r.u-p.u);
   // Right-handed camera: outward near faces have positive signed area.
   if(signed<=1e-10)continue;
   const glow=surfaces[i].emissive?o.visual?.light:surfaces[i].windowPane?lit.get(o.id):null;
   faces.push({objectId:o.id,face:i,color:surfaces[i].color,...(glow?.intensity?{glow:litColor(glow)}:{}),emissive:surfaces[i].emissive===true&&glow?.intensity!==0,litWindow:!!surfaces[i].windowPane&&lit.has(o.id),polygon,depth:polygon.reduce((n,p)=>n+p.depth,0)/polygon.length});
  }
 }
 faces.sort((a,b)=>a.depth-b.depth||a.objectId.localeCompare(b.objectId)||a.face-b.face);
 return {terrain:terrainVertices(s.terrain).map(project),faces,method:'orthographic-axonometric-envelope',technicalApproval:false};
}
