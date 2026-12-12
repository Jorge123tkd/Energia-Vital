// EV ProView P1: pure geometry shared by all views; no DOM, network or dependencies.
// Local ENU metres. Object position = centre of its bounding volume.
// Euler rotations (degrees): apply X, then Y, then Z. Orthographic screen v points up.
// Four initial shapes use envelope vertices only; NOT solid/structural analysis.
export const VIEWS=Object.freeze(['top','front','back','left','right']);
export const MAX_OBJECTS=10000;
const MAX_COORD=100000;
const GEOMETRIES=['box','hollowRect','sheet','pvModule'];
const LAYERS=['civil','electrical','shared'];
const fail=message=>{throw new Error(message)};
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,required,optional=[]){
 if(!isRecord(v)||required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))fail('Campos inválidos');
}
function finite(v,max=MAX_COORD){if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>max)fail('Número fuera de rango');return v}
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
 fields(o,['id','name','materialRef','geometry','layer','dimensions','position','rotation','color','locked']);
 if(!GEOMETRIES.includes(o.geometry)||!LAYERS.includes(o.layer))fail('Forma o capa inválida');
 fields(o.materialRef,['id','revision']);
 if(!Number.isSafeInteger(o.materialRef.revision)||o.materialRef.revision<1||o.materialRef.revision>2147483647)fail('Revisión inválida');
 if(typeof o.color!=='string'||!/^#[0-9a-f]{6}$/i.test(o.color)||typeof o.locked!=='boolean')fail('Apariencia o bloqueo inválido');
 return {id:identifier(o.id),name:name(o.name),materialRef:{id:identifier(o.materialRef.id),revision:o.materialRef.revision},geometry:o.geometry,layer:o.layer,dimensions:dimensions(o.dimensions,o.geometry),position:vector(o.position),rotation:vector(o.rotation,360),color:o.color.toLowerCase(),locked:o.locked};
}
// P1 accepts selected geometry fields from the illustrative library.
// Full package validation and electrical/mechanical overrides belong to P2.
export function objectFromMaterial(material,id,position){
 if(!isRecord(material))fail('Material inválido');
 return validateObject({id,name:material.name,materialRef:{id:material.id,revision:material.revision},geometry:material.geometry,layer:material.discipline,dimensions:material.dimensions,position,rotation:{x:0,y:0,z:0},color:material.appearance?.color,locked:false});
}
export function validateScene(scene){
 fields(scene,['format','schemaVersion','id','terrain','objects']);
 if(scene.format!=='ev-proview-scene'||scene.schemaVersion!==1)fail('Formato de escena incompatible');
 fields(scene.terrain,['lengthM','widthM']);
 if(!Array.isArray(scene.objects)||scene.objects.length>MAX_OBJECTS)fail('Límite de objetos');
 const ids=new Set(),objects=scene.objects.map(o=>{const item=validateObject(o);if(ids.has(item.id))fail('Objeto duplicado');ids.add(item.id);return item});
 return {format:'ev-proview-scene',schemaVersion:1,id:identifier(scene.id),terrain:{lengthM:positive(scene.terrain.lengthM),widthM:positive(scene.terrain.widthM)},objects};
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
 fields(patch,[],['name','dimensions','position','rotation','color','locked']);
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
export function projectPoint(p,v){
 const {x,y,z}=vector(p,MAX_COORD*4);
 switch(view(v)){
 case 'top':return {u:x,v:y,depth:z};
 case 'front':return {u:x,v:z,depth:-y};
 case 'back':return {u:-x,v:z,depth:y};
 case 'left':return {u:-y,v:z,depth:-x};
 case 'right':return {u:y,v:z,depth:x};
 }
}
export function moveInView(scene,id,v,du,dv){
 const s=validateScene(scene),o=s.objects.find(item=>item.id===id);
 if(!o)fail('Objeto no encontrado');finite(du);finite(dv);
 const p={...o.position};
 switch(view(v)){
 case 'top':p.x+=du;p.y+=dv;break;
 case 'front':p.x+=du;p.z+=dv;break;
 case 'back':p.x-=du;p.z+=dv;break;
 case 'left':p.y-=du;p.z+=dv;break;
 case 'right':p.y+=du;p.z+=dv;break;
 }
 return editObject(s,id,{position:p});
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
