// World-space snapping, with explicit axis or screen-plane constraints.
import {objectVertices,validateScene,objectFromMaterial,validateObject,terrainMetrics} from './geometry.js';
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
 const anchors=o=>{const v=objectVertices(o),out=[o.position,...v];if(v.length!==8)return out;for(let i=0;i<8;i++)for(const bit of [1,2,4]){const j=i^bit;if(j>i)out.push(scale(add(v[i],v[j]),.5))}for(const face of [[0,1,2,3],[4,5,6,7],[0,1,4,5],[2,3,6,7],[0,2,4,6],[1,3,5,7]])out.push(scale(face.reduce((sum,i)=>add(sum,v[i]),{x:0,y:0,z:0}),.25));return out};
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

// Anchored envelope editing. No shear, taper, arbitrary mesh or material mutation.
export function canEditEnvelope(o,m){
 return !!o&&!!m&&!o.locked&&!o.form&&o.materialRef.id===m.id&&o.materialRef.revision===m.revision&&o.geometry===m.geometry&&['box','sheet'].includes(o.geometry)&&!isLinearStock(m)&&!isElectricalLinear(m)&&!m.appearance?.detail&&!m.pv&&!m.coverage&&m.discipline!=='electrical';
}
export function envelopeCorners(object){
 const o=validateObject(object),keys=['lengthM','widthM','heightM'];
 return Array.from({length:8},(_,i)=>{
  const signs=axes.map((_,j)=>i&(4>>j)?1:-1);
  const point=axes.reduce((p,k,j)=>add(p,scale(localAxis(o.rotation,k),signs[j]*o.dimensions[keys[j]]/2)),{...o.position});
  return {index:i,signs,point};
 });
}
export function resizeEnvelopeCorner(scene,id,material,corner,axis,delta){
 const s=validateScene(scene),o=s.objects.find(x=>x.id===id),idx=axes.indexOf(axis),keys=['lengthM','widthM','heightM'];
 if(!canEditEnvelope(o,material)||!Number.isInteger(corner)||corner<0||corner>7||idx<0||!Number.isFinite(delta)||o.geometry==='sheet'&&axis==='z')throw Error('Edición de esquina no disponible');
 const sign=corner&(4>>idx)?1:-1,key=keys[idx],next=o.dimensions[key]+sign*delta;
 if(next<.001||next>100000)throw Error('Dimensión de esquina fuera de rango');
 const dimensions={...o.dimensions,[key]:next},position=add(o.position,scale(localAxis(o.rotation,axis),delta/2));
 return validateScene({...s,objects:s.objects.map(v=>v.id===id?validateObject({...o,dimensions,position}):v)});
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
 if(objects.length*others.length>8000)return {delta,point:null,targetId:null,limited:true};
 let best=null;
 for(const o of objects){const m=spatialSnap(o,others,delta,tolerance,constraint);if(m.targetId&&(!best||m.distance<best.distance))best=m}
 return best??{delta,point:null,targetId:null};
}

export function placementFromView(view,u,v,depth,heightM){
 if(![u,v,depth,heightM].every(Number.isFinite)||heightM<=0)throw Error('Coordenadas de colocación inválidas');
 switch(view){
 case 'top':return {x:u,y:v,z:depth+heightM/2};
 case 'bottom':return {x:u,y:-v,z:depth-heightM/2};
 case 'front':return {x:u,y:depth,z:v};
 case 'back':return {x:-u,y:depth,z:v};
 case 'right':return {x:depth,y:u,z:v};
 case 'left':return {x:depth,y:-u,z:v};
 default:throw Error('Elige una orientación ortográfica para colocar una pieza');
 }
}

 // Selection uses projected world bounding vertices, never pixel colors or hidden objects.
 // Left-to-right requires containment; right-to-left selects crossing envelopes.
export function boxSelection(objects,project,start,end,{crossing=end.u<start.u}={}){
 if(![start.u,start.v,end.u,end.v].every(Number.isFinite))throw Error('Recuadro inválido');
 const left=Math.min(start.u,end.u),right=Math.max(start.u,end.u),bottom=Math.min(start.v,end.v),top=Math.max(start.v,end.v);
 return objects.filter(o=>{
  const p=objectVertices(o).map(project),u=p.map(p=>p.u),v=p.map(p=>p.v);
  const x0=Math.min(...u),x1=Math.max(...u),y0=Math.min(...v),y1=Math.max(...v);
  return crossing?x1>=left&&x0<=right&&y1>=bottom&&y0<=top:x0>=left&&x1<=right&&y0>=bottom&&y1<=top;
 }).map(o=>o.id);
}
// Uniform scale about first measured point keeps the reference registered there.
export function calibrateReference(reference,a,b,realDistance){
 const current=Math.hypot(b.u-a.u,b.v-a.v);
 if(!Number.isFinite(realDistance)||realDistance<=0||!Number.isFinite(current)||current<1e-6)throw Error('Marca dos puntos distintos y una distancia positiva');
 const scale=realDistance/current;
 if(!Number.isFinite(scale)||scale<.00001||scale>100000)throw Error('Escala fuera de rango');
 return {...reference,x:a.u+(reference.x-a.u)*scale,y:a.v+(reference.y-a.v)*scale,widthM:reference.widthM*scale,heightM:reference.heightM*scale};
}

export function isLinearStock(m){
 return !!m&&['wood','steel'].includes(m.category)&&['box','hollowRect'].includes(m.geometry)&&m.unit==='m'&&m.discipline!=='electrical';
}
// Editable centerline endpoints of an existing profile, in world metres.
// Keep the same material revision, cross section, cosmetic overrides and ID.
export function profileEndpoints(object){
 const o=validateObject(object),half=scale(localAxis(o.rotation,'x'),o.dimensions.lengthM/2);
 return {a:sub(o.position,half),b:add(o.position,half)};
}
export function editProfileEndpoints(scene,id,material,a,b){
 const s=validateScene(scene),o=s.objects.find(x=>x.id===id);
 if(!o||o.locked||!(isLinearStock(material)||isElectricalLinear(material))||o.materialRef.id!==material.id||o.materialRef.revision!==material.revision||o.geometry!==material.geometry)throw Error('Selecciona un perfil lineal desbloqueado con su ficha original');
 for(const p of [a,b])if(!p||!axes.every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=100000))throw Error('Extremos inválidos');
 const d=sub(b,a),len=length(d),stock=material.dimensions.lengthM;
 if(len<.001-1e-10||len>stock+1e-8)throw Error('Longitud fuera del rango comercial del perfil (mínimo 1 mm)');
 const horizontal=Math.hypot(d.x,d.y);
 const rotation={x:o.rotation.x,y:-Math.atan2(d.z,horizontal)*180/Math.PI,z:horizontal<1e-12?o.rotation.z:Math.atan2(d.y,d.x)*180/Math.PI};
 const updated=validateObject({...o,position:scale(add(a,b),.5),rotation,dimensions:{...o.dimensions,lengthM:Math.min(stock,Math.max(.001,len))}});
 return validateScene({...s,objects:s.objects.map(x=>x.id===id?updated:x)});
}

// Snap a moving centerline endpoint to an actual visible profile endpoint.
// True 3D distance avoids false connections between screen-overlapping objects.
export function snapProfileEndpoint(point,targets,tolerance){
 if(!point||!axes.every(k=>Number.isFinite(point[k]))||!Array.isArray(targets)||!Number.isFinite(tolerance)||tolerance<0||tolerance>5)throw Error('Imán de extremos inválido');
 let best=null;
 for(const target of targets){
  for(const [end,p] of Object.entries(profileEndpoints(target))){
   const distance=length(sub(p,point));
   if(distance<=tolerance&&(!best||distance<best.distance))best={point:p,objectId:target.id,end,distance};
  }
 }
 return best??{point:{...point},objectId:null,end:null,distance:null};
}
// Endpoints describe the centerline, not exterior faces. No automatic splices.
export function profileBetween(material,id,a,b){
 if(!isLinearStock(material))throw Error('Selecciona un perfil lineal de acero o madera en metros');
 return linearBetween(material,id,a,b);
}
function linearBetween(material,id,a,b){
 if(!axes.every(k=>Number.isFinite(a[k])&&Number.isFinite(b[k])))throw Error('Extremos inválidos');
 const d=sub(b,a),len=length(d),stock=material.dimensions.lengthM;
 if(len<.001)throw Error('Longitud inferior a 1 mm');
 if(len>stock+1e-8)throw Error('El tramo supera el largo comercial de la pieza; divide el tramo o elige otro perfil');
 const rotation={x:0,y:-Math.atan2(d.z,Math.hypot(d.x,d.y))*180/Math.PI,z:Math.atan2(d.y,d.x)*180/Math.PI};
 return validateObject({...objectFromMaterial(material,id,scale(add(a,b),.5)),dimensions:{...material.dimensions,lengthM:Math.min(len,stock)},rotation});
}

export function isElectricalLinear(m){return !!m&&m.category==='electrical'&&m.discipline==='electrical'&&m.unit==='m'&&['box','hollowRect'].includes(m.geometry)&&!m.pv&&!m.coverage}
// Route is a preliminary centerline takeoff, not a circuit or a splice schedule.
// Each displayed segment retains the same material revision. A route may not
// exceed the supplied stock length; installation allowances are separate.
export function buildElectricalRoute(scene,material,points,ids){
 const s=validateScene(scene);
 if(!isElectricalLinear(material))throw Error('Selecciona un material eléctrico lineal en metros');
 if(!Array.isArray(points)||points.length<2||points.length>129||!Array.isArray(ids)||ids.length!==points.length-1)throw Error('Recorrido inválido: 2 a 129 puntos');
 const objects=ids.map((id,i)=>linearBetween(material,id,points[i],points[i+1]));
 const lengthM=objects.reduce((sum,o)=>sum+o.dimensions.lengthM,0);
 if(lengthM>material.dimensions.lengthM+1e-8)throw Error('El recorrido supera la longitud comercial disponible');
 return {scene:validateScene({...s,objects:[...s.objects,...objects]}),lengthM,segmentCount:objects.length,technicalApproval:false};
}

// Invert the screen projection of a world-axis plane. The third world axis
// remains exactly zero, even if the view is oblique. Reject edge-on planes.
export function planarDragDelta(plane,basis,dx,dy,step=0){
 if(!['xy','xz','yz'].includes(plane)||!Array.isArray(basis)||basis.length!==2||!basis.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y))||![dx,dy,step].every(Number.isFinite)||step<0)throw Error('Desplazamiento por plano inválido');
 const [a,b]=basis,det=a.x*b.y-a.y*b.x,scale=Math.hypot(a.x,a.y)*Math.hypot(b.x,b.y);
 if(scale<1e-8||Math.abs(det)/scale<.08)throw Error('Plano de canto: cambia la orientación de cámara');
 const snap=v=>step?Math.round(v/step)*step:v;
 const delta={x:0,y:0,z:0};
 delta[plane[0]]=snap((dx*b.y-dy*b.x)/det);
 delta[plane[1]]=snap((a.x*dy-a.y*dx)/det);
 return delta;
}

// Measurements are in the active orthographic projection, never inferred
// distances through depth. Area uses the same simple-polygon checks as terrain.
export function projectedMeasurement(kind,points){
 if(!Array.isArray(points)||points.length>256||!points.every(p=>Number.isFinite(p.u)&&Number.isFinite(p.v)))throw Error('Puntos de medición inválidos');
 if(kind==='path'&&points.length>=2){
  const segments=points.slice(1).map((b,i)=>Math.hypot(b.u-points[i].u,b.v-points[i].v));
  return {segments,distanceM:segments.reduce((a,b)=>a+b,0)};
 }
 if(kind==='distance'&&points.length===2)return {distanceM:Math.hypot(points[1].u-points[0].u,points[1].v-points[0].v)};
 if(kind==='angle'&&points.length===3){
  const [a,b,c]=points,ux=a.u-b.u,uy=a.v-b.v,vx=c.u-b.u,vy=c.v-b.v,n=Math.hypot(ux,uy)*Math.hypot(vx,vy);
  if(n<1e-12)throw Error('Los lados del ángulo deben tener longitud');
  return {degrees:Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/n)))*180/Math.PI};
 }
 if(kind==='area'&&points.length>=3){
  const o=points[0],vertices=points.map(p=>({x:Math.round((p.u-o.u)*1000)/1000,y:Math.round((p.v-o.v)*1000)/1000}));
  const {areaM2,perimeterM}=terrainMetrics({vertices});return {areaM2,perimeterM};
 }
 throw Error('Completa los puntos de la medición');
}
