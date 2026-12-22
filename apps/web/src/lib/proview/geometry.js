import {validateForm,layerName,modelVertices} from './modeling.js';
import {validateCabinOpenings} from './parametric-container.js';
import {validateObjectAppearance} from './object-appearance.js';
// EV ProView P1: pure geometry shared by all views; no DOM, network or dependencies.
// Local ENU metres. Object position = centre of its bounding volume.
// Euler rotations (degrees): apply X, then Y, then Z. Orthographic screen v points up.
// Four initial shapes use envelope vertices only; NOT solid/structural analysis.
export const VIEWS=Object.freeze(['top','front','back','left','right','bottom']);
export const MAX_OBJECTS=10000;
const MAX_COORD=100000;
const GEOMETRIES=['box','hollowRect','sheet','pvModule'];
const LAYERS=['civil','electrical','shared'];
const fail=message=>{throw new Error(message)};
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,required,optional=[]){
 if(!isRecord(v)||required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))fail('Campos inválidos');
}
function finite(v,max=MAX_COORD){if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>max)fail('Número fuera de rango');return v===0?0:v}
function positive(v){if(finite(v)<=0)fail('Dimensión no positiva');return v}
function identifier(v){if(typeof v!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(v))fail('Identificador inválido');return v}
function name(v){if(typeof v!=='string'||!v.trim()||v.length>160)fail('Nombre inválido');return v}
function vector(v,limit=MAX_COORD){fields(v,['x','y','z']);return {x:finite(v.x,limit),y:finite(v.y,limit),z:finite(v.z,limit)}}
function view(v){if(!VIEWS.includes(v))fail('Vista desconocida');return v}
function dimensions(d,shape){
 fields(d,['lengthM','widthM','heightM'],['thicknessM']);
 const result={lengthM:positive(d.lengthM),widthM:positive(d.widthM),heightM:positive(d.heightM)};
 if(Object.hasOwn(d,'thicknessM'))result.thicknessM=positive(d.thicknessM);
 if(shape==='hollowRect'&&(!(result.thicknessM>0)||result.thicknessM*2>=Math.min(result.widthM,result.heightM)))fail('Espesor de perfil inválido');
 if(shape==='sheet'&&result.thicknessM!==undefined&&result.thicknessM>result.heightM)fail('Espesor de lámina inválido');
 return result;
}
export function validateObject(o){
 fields(o,['id','name','materialRef','geometry','layer','dimensions','position','rotation','color','locked'],['visual','form','groupName','cabin']);
 if(!GEOMETRIES.includes(o.geometry)||!LAYERS.includes(o.layer))fail('Forma o capa inválida');
 fields(o.materialRef,['id','revision']);
 if(!Number.isSafeInteger(o.materialRef.revision)||o.materialRef.revision<1||o.materialRef.revision>2147483647)fail('Revisión inválida');
 if(typeof o.color!=='string'||!/^#[0-9a-f]{6}$/i.test(o.color)||typeof o.locked!=='boolean')fail('Apariencia o bloqueo inválido');
 const custom={};
 if(o.groupName!==undefined)custom.groupName=layerName(o.groupName);
 if(o.form!==undefined)custom.form=validateForm(o.form);
 if(o.cabin!==undefined){
  fields(o.cabin,['layout','side','offset'],['openings']);
  if(o.geometry!=='box'||!['standard','window','door','kiosk','office'].includes(o.cabin.layout)||!['left','right','front','back'].includes(o.cabin.side)||finite(o.cabin.offset,1)<0)fail('Abertura de contenedor inválida');
  custom.cabin={...o.cabin,...(o.cabin.openings!==undefined?{openings:validateCabinOpenings(dimensions(o.dimensions,o.geometry),o.cabin.openings)}:{})};
 }
 const visual=o.visual===undefined?{}:validateObjectAppearance(o.visual);
 return {...custom,id:identifier(o.id),name:name(o.name),materialRef:{id:identifier(o.materialRef.id),revision:o.materialRef.revision},geometry:o.geometry,layer:o.layer,dimensions:dimensions(o.dimensions,o.geometry),position:vector(o.position),rotation:vector(o.rotation,360),color:o.color.toLowerCase(),locked:o.locked,...(Object.keys(visual).length?{visual}:{})};
}
// P1 accepts selected geometry fields from the illustrative library.
// Full package validation and electrical/mechanical overrides belong to P2.
export function objectFromMaterial(material,id,position){
 if(!isRecord(material))fail('Material inválido');
 const style=({'ev.proview.taller.taquilla':'kiosk','ev.proview.taller.oficina':'office','ev.proview.taller.tecnico':'door'})[material.id];
 return validateObject({...(typeof style==='string'?{cabin:{layout:style,side:'right',offset:.5}}:{}),id,name:material.name,materialRef:{id:material.id,revision:material.revision},geometry:material.geometry,layer:material.discipline,dimensions:material.dimensions,position,rotation:{x:0,y:0,z:0},color:material.appearance?.color,locked:false});
}
// A simple planar boundary, no holes. Exact orientation in integer mm avoids
// floating-point false intersections, even at the coordinate limit.
export const MAX_TERRAIN_VERTICES=256;
function mm(v){
 const n=finite(v),scaled=n*1000,rounded=Math.round(scaled);
 if(Math.abs(scaled-rounded)>1e-6)fail('Vértice: precisión máxima de 1 mm');
 return rounded===0?0:rounded;
}
const orientation=(a,b,c)=>BigInt(b.x-a.x)*BigInt(c.y-a.y)-BigInt(b.y-a.y)*BigInt(c.x-a.x);
const onSegment=(a,b,c)=>c.x>=Math.min(a.x,b.x)&&c.x<=Math.max(a.x,b.x)&&c.y>=Math.min(a.y,b.y)&&c.y<=Math.max(a.y,b.y);
function intersects(a,b,c,d){
 const p=orientation(a,b,c),q=orientation(a,b,d),r=orientation(c,d,a),s=orientation(c,d,b);
 return (p===0n&&onSegment(a,b,c))||(q===0n&&onSegment(a,b,d))||(r===0n&&onSegment(c,d,a))||(s===0n&&onSegment(c,d,b))||((p>0n&&q<0n||p<0n&&q>0n)&&(r>0n&&s<0n||r<0n&&s>0n));
}
function polygon(verts){
 if(!Array.isArray(verts)||verts.length<3||verts.length>MAX_TERRAIN_VERTICES)fail('Terreno: entre 3 y 256 vértices');
 const p=verts.map(v=>{fields(v,['x','y']);return {x:mm(v.x),y:mm(v.y)}});
 const n=p.length,seen=new Set();
 for(let i=0;i<n;i++){
  const key=p[i].x+','+p[i].y;
  if(seen.has(key))fail('Vértice duplicado; no repitas el punto inicial');seen.add(key);
  if(orientation(p[(i+n-1)%n],p[i],p[(i+1)%n])===0n)fail('Vértices consecutivos colineales: elimina el punto redundante');
 }
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  if(j===i+1||(i===0&&j===n-1))continue;
  if(intersects(p[i],p[(i+1)%n],p[j],p[(j+1)%n]))fail('Contorno cruzado o en contacto consigo mismo');
 }
 let twice=0n;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];twice+=BigInt(a.x)*BigInt(b.y)-BigInt(a.y)*BigInt(b.x)}
 if(twice===0n)fail('Terreno sin área');
 return {vertices:p.map(v=>({x:v.x/1000,y:v.y/1000})),areaM2:Number(twice<0n?-twice:twice)/2000000};
}
export function validateTerrain(terrain){
 if(isRecord(terrain)&&Object.hasOwn(terrain,'vertices')){
  fields(terrain,['vertices']);return {vertices:polygon(terrain.vertices).vertices};
 }
 fields(terrain,['lengthM','widthM']);return {lengthM:positive(terrain.lengthM),widthM:positive(terrain.widthM)};
}
export function terrainVertices(terrain){
 const t=validateTerrain(terrain);
 return (t.vertices??[{x:0,y:0},{x:t.lengthM,y:0},{x:t.lengthM,y:t.widthM},{x:0,y:t.widthM}]).map(v=>({...v,z:0}));
}
export function terrainMetrics(terrain){
 const t=validateTerrain(terrain),pts=terrainVertices(t),xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
 const bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
 const sidesM=pts.map((p,i)=>{const q=pts[(i+1)%pts.length];return Math.hypot(p.x-q.x,p.y-q.y)});
 return {areaM2:t.vertices?polygon(t.vertices).areaM2:t.lengthM*t.widthM,perimeterM:sidesM.reduce((a,b)=>a+b,0),sidesM,bounds};
}
export function distanceM(a,b){
 const p=vector(a),q=vector(b);return Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
}
export function projectTerrain(terrain,v){view(v);return terrainVertices(terrain).map(p=>projectPoint(p,v))}
export function validateScene(scene){
 fields(scene,['format','schemaVersion','id','terrain','objects'],['reference','references','electricalRoutes','northDeg','solarSite']);
 if(scene.format!=='ev-proview-scene'||scene.schemaVersion!==1)fail('Formato de escena incompatible');
 const terrain=validateTerrain(scene.terrain);
 if(!Array.isArray(scene.objects)||scene.objects.length>MAX_OBJECTS)fail('Límite de objetos');
 const ids=new Set(),objects=scene.objects.map(o=>{const item=validateObject(o);if(ids.has(item.id))fail('Objeto duplicado');ids.add(item.id);return item});
 const result={format:'ev-proview-scene',schemaVersion:1,id:identifier(scene.id),terrain,objects};
 if(scene.northDeg!==undefined){
  const north=finite(scene.northDeg,360);if(north<0)fail('Norte inválido');
  if(north%360)result.northDeg=north;
 }
 if(scene.solarSite!==undefined){
  const v=scene.solarSite;fields(v,['latitude','longitude','date','mode']);
  if(!['utc','cuba'].includes(v.mode)||typeof v.date!=='string'||!/^20(?:[0-4]\d|50)-\d\d-\d\d$/.test(v.date)||!Number.isFinite(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date)fail('Fecha solar inválida');
  result.solarSite={latitude:finite(v.latitude,90),longitude:finite(v.longitude,180),date:v.date,mode:v.mode};
 }
 const refs=scene.references??(scene.reference!==undefined?{top:scene.reference}:undefined);
 if(scene.references!==undefined&&scene.reference!==undefined)fail('Referencias duplicadas');
 if(refs!==undefined){
  fields(refs,[],VIEWS);
  const valid={};let total=0;
  for(const [key,r] of Object.entries(refs)){
   fields(r,['data','x','y','widthM','heightM'],['opacity','rotation','locked']);
   if(typeof r.data!=='string'||r.data.length>1000000||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(r.data))fail('Imagen de referencia inválida o demasiado grande');
   total+=r.data.length;
   valid[key]={data:r.data,x:finite(r.x),y:finite(r.y),widthM:positive(r.widthM),heightM:positive(r.heightM)};
   if(Object.hasOwn(r,'opacity')){const opacity=finite(r.opacity,1);if(opacity<0)fail('Opacidad inválida');valid[key].opacity=opacity;}
   if(Object.hasOwn(r,'rotation'))valid[key].rotation=finite(r.rotation,360);
   if(Object.hasOwn(r,'locked')){if(typeof r.locked!=='boolean')fail('Bloqueo de referencia inválido');valid[key].locked=r.locked;}
  }
  if(total>3000000)fail('Las imágenes de referencia superan el límite conjunto');
  if(Object.keys(valid).length)result.references=valid;
 }
 // Keep broken links as reviewable records when a member is moved or removed.
 if(scene.electricalRoutes!==undefined){
  if(!Array.isArray(scene.electricalRoutes)||scene.electricalRoutes.length>500)fail('Límite de recorridos vinculados');
  const routeIds=new Set(),segmentIds=new Set(),faces=['+x','-x','+y','-y','+z','-z'];
  const endpoint=e=>{fields(e,['objectId','face']);if(!faces.includes(e.face))fail('Cara de referencia inválida');return {objectId:identifier(e.objectId),face:e.face}};
  const routes=scene.electricalRoutes.map(r=>{fields(r,['id','name','segments','from','to']);const id=identifier(r.id);if(routeIds.has(id))fail('Recorrido duplicado');routeIds.add(id);
   const from=endpoint(r.from),to=endpoint(r.to);if(from.objectId===to.objectId)fail('Selecciona equipos diferentes');
   if(!Array.isArray(r.segments)||!r.segments.length||r.segments.length>128)fail('Tramos inválidos');
   const segments=r.segments.map(v=>{const k=identifier(v);if(segmentIds.has(k)||k===from.objectId||k===to.objectId)fail('Tramo repetido o equipo incluido');segmentIds.add(k);return k});
   return {id,name:name(r.name),segments,from,to};
  });
  if(routes.length)result.electricalRoutes=routes;
 }
 return result;
}
export function createScene(id,lengthM,widthM){return validateScene({format:'ev-proview-scene',schemaVersion:1,id,terrain:{lengthM,widthM},objects:[]})}
export function encodeScene(scene){return JSON.stringify(validateScene(scene))}
export function decodeScene(text){
 if(typeof text!=='string'||text.length>8*1024*1024)fail('Escena demasiado grande');
 return validateScene(JSON.parse(text));
}
export function addObject(scene,object){
 const s=validateScene(scene);
 return validateScene({...s,objects:[...s.objects,validateObject(object)]});
}
export function editObject(scene,id,patch){
 const s=validateScene(scene);identifier(id);
 fields(patch,[],['name','dimensions','position','rotation','color','locked','visual','form','groupName','cabin']);
 const index=s.objects.findIndex(o=>o.id===id);if(index<0)fail('Objeto no encontrado');
 const original=s.objects[index];
 if(original.locked&&(Object.keys(patch).length!==1||patch.locked!==false))fail('Objeto bloqueado');
 s.objects[index]=validateObject({...original,...patch});return s;
}
export function removeObject(scene,id){
 const s=validateScene(scene),o=s.objects.find(v=>v.id===id);
 if(!o||o.locked)fail('Objeto no disponible para eliminar');
 return {...s,objects:s.objects.filter(v=>v.id!==id)};
}
const neg=v=>v===0?0:-v;
export function projectPoint(p,v){
 const {x,y,z}=vector(p,MAX_COORD*4);
 switch(view(v)){
 case 'top':return {u:x,v:y,depth:z};
 case 'bottom':return {u:x,v:neg(y),depth:neg(z)};
 case 'front':return {u:x,v:z,depth:neg(y)};
 case 'back':return {u:neg(x),v:z,depth:y};
 case 'left':return {u:neg(y),v:z,depth:neg(x)};
 case 'right':return {u:y,v:z,depth:x};
 }
}
// All selected objects are validated before any mutation; one operation = one history entry.
function selectedObjects(s,ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>MAX_OBJECTS||new Set(ids).size!==ids.length)fail('Selección inválida');
 const wanted=new Set(ids),objects=s.objects.filter(o=>wanted.has(o.id));
 if(objects.length!==ids.length||objects.some(o=>o.locked))fail('Selección contiene objetos no disponibles o bloqueados');
 return objects;
}
function shifted(p,v,du,dv){
 const next={...p};
 switch(view(v)){
 case 'top':next.x+=du;next.y+=dv;break;
 case 'bottom':next.x+=du;next.y-=dv;break;
 case 'front':next.x+=du;next.z+=dv;break;
 case 'back':next.x-=du;next.z+=dv;break;
 case 'left':next.y-=du;next.z+=dv;break;
 case 'right':next.y+=du;next.z+=dv;break;
 }
 return next;
}
export function snapDelta(delta,step=0){
 finite(delta,MAX_COORD*2);if(step===0)return delta;
 if(typeof step!=='number'||!Number.isFinite(step)||step<.001||step>1000)fail('Paso de ajuste inválido');
 return Math.round(delta/step)*step;
}
export function moveObjectsInView(scene,ids,v,du,dv){
 const s=validateScene(scene);view(v);finite(du,MAX_COORD*2);finite(dv,MAX_COORD*2);
 const objects=selectedObjects(s,ids),updates=new Map(objects.map(o=>[o.id,validateObject({...o,position:shifted(o.position,v,du,dv)})]));
 return {...s,objects:s.objects.map(o=>updates.get(o.id)??o)};
}
export function moveInView(scene,id,v,du,dv){return moveObjectsInView(scene,[id],v,du,dv)}
export function duplicateObjects(scene,ids,newIds,v,du,dv){
 const s=validateScene(scene);view(v);finite(du,MAX_COORD*2);finite(dv,MAX_COORD*2);
 const originals=selectedObjects(s,ids);
 if(!Array.isArray(newIds)||newIds.length!==ids.length||s.objects.length+ids.length>MAX_OBJECTS)fail('Copias fuera de límite');
 const byId=new Map(ids.map((id,i)=>[id,identifier(newIds[i])]));
 const copies=originals.map(o=>validateObject({...o,id:byId.get(o.id),position:shifted(o.position,v,du,dv)}));
 return validateScene({...s,objects:[...s.objects,...copies]});
}
// Matrix: original selection is cell (0,0); each other cell is translated
// in the active orthographic plane. Pitch is centre-to-centre/group offset,
// not a clearance. All new IDs supplied by caller, row-major, selection order.
export function arrayObjects(scene,ids,newIds,v,rows,columns,pitchU,pitchV){
 const s=validateScene(scene);view(v);const originals=selectedObjects(s,ids);
 if(!Number.isSafeInteger(rows)||!Number.isSafeInteger(columns)||rows<1||columns<1||rows>1000||columns>1000)fail('Filas o columnas inválidas');
 finite(pitchU);finite(pitchV);
 if((columns>1&&pitchU===0)||(rows>1&&pitchV===0))fail('Separación de centros no puede ser cero');
 const count=(rows*columns-1)*ids.length;
 if(count<1||s.objects.length+count>MAX_OBJECTS||!Array.isArray(newIds)||newIds.length!==count)fail('Matriz fuera de límite');
 const byId=new Map(originals.map(o=>[o.id,o])),copies=[];let n=0;
 for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
  if(row===0&&column===0)continue;
  for(const id of ids){const o=byId.get(id);copies.push(validateObject({...o,id:identifier(newIds[n++]),position:shifted(o.position,v,column*pitchU,row*pitchV)}))}
 }
 return validateScene({...s,objects:[...s.objects,...copies]});
}
export function distanceInView(a,b){
 fields(a,['u','v']);fields(b,['u','v']);
 return Math.hypot(finite(b.u,MAX_COORD*4)-finite(a.u,MAX_COORD*4),finite(b.v,MAX_COORD*4)-finite(a.v,MAX_COORD*4));
}
export function removeObjects(scene,ids){
 const s=validateScene(scene);selectedObjects(s,ids);const wanted=new Set(ids);
 return {...s,objects:s.objects.filter(o=>!wanted.has(o.id))};
}
const radians=a=>a*Math.PI/180;
function rotate(p,r){
 const [cx,sx,cy,sy,cz,sz]=[Math.cos(radians(r.x)),Math.sin(radians(r.x)),Math.cos(radians(r.y)),Math.sin(radians(r.y)),Math.cos(radians(r.z)),Math.sin(radians(r.z))];
 const y=p.y*cx-p.z*sx,z=p.y*sx+p.z*cx;
 const x2=p.x*cy+z*sy,z2=-p.x*sy+z*cy;
 return {x:x2*cz-y*sz,y:x2*sz+y*cz,z:z2};
}
export function objectVertices(object){
 const o=validateObject(object),{lengthM,widthM,heightM}=o.dimensions,points=[];
 if(o.form)return modelVertices(o);
 for(const x of [-lengthM/2,lengthM/2])for(const y of [-widthM/2,widthM/2])for(const z of [-heightM/2,heightM/2]){
  const p=rotate({x,y,z},o.rotation);
  points.push({x:p.x+o.position.x,y:p.y+o.position.y,z:p.z+o.position.z});
 }
 return points;
}
// Convex envelope, not occlusion or precise section geometry.
function hull(points){
 const sorted=[...points].sort((a,b)=>a.u-b.u||a.v-b.v);
 const cross=(a,b,c)=>(b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
 const half=list=>{const h=[];for(const p of list){while(h.length>=2&&cross(h[h.length-2],h[h.length-1],p)<=0)h.pop();h.push(p)}return h.slice(0,-1)};
 return [...half(sorted),...half([...sorted].reverse())].map(({u,v})=>({u,v}));
}
export function projectObject(o,v){
 view(v);const projected=objectVertices(o).map(p=>projectPoint(p,v));
 const us=projected.map(p=>p.u),vs=projected.map(p=>p.v),depths=projected.map(p=>p.depth);
 return {id:o.id,polygon:hull(projected),bounds:{minU:Math.min(...us),maxU:Math.max(...us),minV:Math.min(...vs),maxV:Math.max(...vs)},depth:(Math.min(...depths)+Math.max(...depths))/2};
}
export function projectScene(scene,v){
 view(v);const s=validateScene(scene);
 return s.objects.map(o=>projectObject(o,v)).sort((a,b)=>a.depth-b.depth||a.id.localeCompare(b.id));
}

// Place a library component on the selected support's local +Z face.
// A centre-to-centre placement, not structural, fastening or collision approval.
export function placeMaterialOnSupport(scene,material,id,supportId,{offsetX=0,offsetY=0,gapM=0}={}){
 const s=validateScene(scene),support=s.objects.find(o=>o.id===supportId);
 if(!support)fail('Selecciona un soporte existente');
 finite(offsetX);finite(offsetY);finite(gapM);if(gapM<0)fail('Separación negativa');
 const component=objectFromMaterial(material,id,{x:0,y:0,z:0});
 const d=component.dimensions,b=support.dimensions;
 const local={x:offsetX,y:offsetY,z:(b.heightM+d.heightM)/2+gapM};
 const p=rotate(local,support.rotation);
 return addObject(s,{...component,position:{x:support.position.x+p.x,y:support.position.y+p.y,z:support.position.z+p.z},rotation:{...support.rotation}});
}

// Snap projected corners and edge centres in the active orthographic plane.
// Hidden depth is unchanged; only visible candidate objects are considered.
export function snapSelectionInView(scene,ids,v,du,dv,tolerance,visibleIds){
 const s=validateScene(scene);view(v);finite(du,MAX_COORD*2);finite(dv,MAX_COORD*2);
 if(!Number.isFinite(tolerance)||tolerance<=0||tolerance>5)fail('Tolerancia magnética inválida');
 const moving=selectedObjects(s,ids),wanted=new Set(ids),visible=new Set(visibleIds??s.objects.map(o=>o.id));
 const targets=s.objects.filter(o=>!wanted.has(o.id)&&visible.has(o.id));
 if(moving.length*targets.length>25000)return {du,dv,snapped:false,limited:true};
 const anchors=o=>{const p=projectObject(o,v),a=p.polygon,b=p.bounds;return [...a,...a.map((q,i)=>({u:(q.u+a[(i+1)%a.length].u)/2,v:(q.v+a[(i+1)%a.length].v)/2})),{u:(b.minU+b.maxU)/2,v:(b.minV+b.maxV)/2}]};
 const source=moving.flatMap(anchors),dest=targets.flatMap(o=>anchors(o).map(p=>({...p,id:o.id})));
 let best=null;
 for(const a of source)for(const b of dest){
  const x=b.u-a.u-du,y=b.v-a.v-dv,d=Math.hypot(x,y);
  if(d<=tolerance&&(!best||d<best.d))best={d,x,y,b};
 }
 return best?{du:du+best.x,dv:dv+best.y,snapped:true,targetId:best.b.id,point:{u:best.b.u,v:best.b.v}}:{du,dv,snapped:false};
}
