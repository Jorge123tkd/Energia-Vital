import {checkedFaces,meshSurfaces,dissolveVertices} from './mesh-edit.js';
// Local normalized points keep later dimension edits proportional. Coordinate
// order for a cage matches objectVertices (z changes fastest).
const axes=['x','y','z'],dims=['lengthM','widthM','heightM'];
const size=o=>dims.map(k=>o.dimensions[k]);
const fail=m=>{throw Error(m)};
export function templatePoints(kind='cage'){
 if(kind==='cage')return Array.from({length:8},(_,i)=>[i>>2,(i>>1)&1,i&1]);
 if(!['half','round','cone'].includes(kind))fail('Forma libre desconocida');
 const half=kind==='half',ring=Array.from({length:half?13:24},(_,i)=>{
  const a=i*Math.PI/12;
  return [.5+.5*Math.cos(a),half?Math.sin(a):.5+.5*Math.sin(a),0];
 });
 return ring.concat(kind==='cone'?[[.5,.5,1]]:ring.map(([x,y])=>[x,y,1]));
}
export function validateForm(form){
 const mesh=form?.kind==='mesh';
 if(!form||Object.keys(form).sort().join()!==(mesh?'faces,kind,points':'kind,points')||!Array.isArray(form.points)||form.points.length>512||!mesh&&form.points.length!==templatePoints(form.kind).length||typeof form.kind!=='string')fail('Forma libre inválida');
 const points=form.points.map(p=>{
  if(!Array.isArray(p)||p.length!==3||!p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))fail('Vértice inválido');
  return [...p];
 });
 for(let k=0;k<3;k++){
  const values=points.map(p=>p[k]);
  if(Math.min(...values)>1e-7||Math.max(...values)<1-1e-7)fail('Extensión de vértices incoherente');
 }
 return {kind:form.kind,points,...(mesh?{faces:checkedFaces(form.faces,points.length)}:{})};
}
export function localPoints(o){
 const dimensions=size(o);
 return (o.form?.points??templatePoints()).map(p=>p.map((x,i)=>(x-.5)*dimensions[i]));
}
function basis(o){
 const [a,b,c]=axes.map(k=>o.rotation[k]*Math.PI/180);
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c);
 return [[cc*cb,sc*cb,-sb],[cc*sb*sa-sc*ca,sc*sb*sa+cc*ca,cb*sa],[cc*sb*ca+sc*sa,sc*sb*ca-cc*sa,cb*ca]];
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function place(o,frame,p){
 return Object.fromEntries(axes.map((k,i)=>[k,o.position[k]+frame[0][i]*p[0]+frame[1][i]*p[1]+frame[2][i]*p[2]]));
}
export function modelVertices(o){
 const frame=basis(o);
 return localPoints(o).map(p=>place(o,frame,p));
}
function normalize(o,points,kind){
 const lo=axes.map((_,i)=>Math.min(...points.map(p=>p[i]))),span=lo.map((v,i)=>Math.max(...points.map(p=>p[i]))-v);
 if(span.some(n=>!Number.isFinite(n)||n<.00001))fail('La forma no puede quedar plana');
 const position=place(o,basis(o),lo.map((v,i)=>v+span[i]/2));
 const dimensions={...o.dimensions,...Object.fromEntries(dims.map((k,i)=>[k,span[i]]))};
 return {position,dimensions,form:validateForm({kind,...(kind==='mesh'?{faces:o.form.faces}:{}),points:points.map(p=>p.map((v,i)=>(v-lo[i])/span[i]))})};
}
export function removeFormVertices(o,selection){
 if(o.locked)fail('Objeto bloqueado');
 const source=o.form??{kind:'cage',points:templatePoints()};
 const next=dissolveVertices(source,selection),dim=size(o);
 return normalize({...o,form:next},next.points.map(p=>p.map((v,i)=>(v-.5)*dim[i])),'mesh');
}
export function moveVertex(o,index,delta,group='point',selection=[]){
 if(o.locked)fail('Objeto bloqueado');
 const kind=o.form?.kind??'cage',points=localPoints(o),original=kind==='mesh'?o.form.points:templatePoints(kind);
 if(!Number.isInteger(index)||!points[index]||!['point','level','edge','faceX','faceY'].includes(group))fail('Selecciona un vértice');
 if(group.startsWith('face')&&kind!=='cage'||group==='edge'&&kind==='cone')fail('El grupo no está disponible para esta forma');
 // Follow the identities in the template even after a previous deformation.
 const anchor=original[index];
 const follows=i=>{
  const p=original[i];
  if(group==='edge')return p[0]===anchor[0]&&p[1]===anchor[1];
  if(group==='point')return i===index||selection.includes(i);
  const axis=group==='faceX'?0:group==='faceY'?1:2;
  return p[axis]===anchor[axis];
 };
 const local=basis(o).map(v=>dot(v,axes.map(k=>delta[k])));
 return normalize(o,points.map((p,i)=>follows(i)?p.map((v,j)=>v+local[j]):p),kind);
}
export function widenLevel(o,level,factor){
 if(o.locked||![0,1].includes(level)||!Number.isFinite(factor)||factor<=0)fail('Escala de cara inválida');
 const kind=o.form?.kind??'cage',original=kind==='mesh'?o.form.points:templatePoints(kind);
 return normalize(o,localPoints(o).map(([x,y,z],i)=>original[i][2]===level?[x*factor,y*factor,z]:[x,y,z]),kind);
}
// Trilinear interpolation deforms all the original details, not just a proxy box.
export function deformSurfaces(o,surfaces){
 const frame=basis(o),corners=localPoints(o),d=size(o);
 function warp(p){
  const rel=axes.map(k=>p[k]-o.position[k]);
  const [x,y,z]=frame.map((v,i)=>dot(rel,v)/d[i]+.5);
  const q=[0,0,0];
  for(let i=0;i<8;i++){
   const w=(i&4?x:1-x)*(i&2?y:1-y)*(i&1?z:1-z);
   for(let j=0;j<3;j++)q[j]+=w*corners[i][j];
  }
  return place(o,frame,q);
 }
 return surfaces.flatMap(f=>{
  const verts=f.polygon.map(warp);
  return verts.slice(2).map((v,i)=>({...f,polygon:[verts[0],verts[i+1],v]}));
 });
}
export function curvedSurfaces(o,color){
 if(o.form.kind==='mesh')return meshSurfaces(modelVertices(o),o.form.faces,color);
 const v=modelVertices(o),cone=o.form.kind==='cone',n=cone?v.length-1:v.length/2,out=[];
 const tri=(a,b,c)=>out.push({polygon:[a,b,c],color});
 // Each ring is counter-clockwise when viewed from +Z.
 for(let i=1;i<n-1;i++){tri(v[0],v[i+1],v[i]);if(!cone)tri(v[n],v[n+i],v[n+i+1])}
 for(let i=0;i<n;i++){
  const j=(i+1)%n;
  tri(v[i],v[j],v[cone?n:n+j]);if(!cone)tri(v[i],v[n+j],v[n+i]);
 }
 return out;
}
export function layerName(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>64||/[\x00-\x1f\x7f]/.test(raw))fail('Usa un nombre de capa de 1 a 64 caracteres');
 return raw.trim();
}
export function assignLayer(scene,ids,name){
 const wanted=new Set(ids),value=name==null?undefined:layerName(name);
 if(!wanted.size)fail('Selecciona al menos un objeto');
 const objects=scene.objects.map(o=>{
  if(!wanted.delete(o.id))return o;
  if(o.locked)fail('Desbloquea los objetos para cambiar su capa');
  const next={...o};if(value)next.groupName=value;else delete next.groupName;
  return next;
 });
 if(wanted.size)fail('La selección cambió');
 return {...scene,objects};
}
