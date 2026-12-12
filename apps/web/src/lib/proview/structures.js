import {validateScene,objectFromMaterial,MAX_OBJECTS} from './geometry.js';
import {planCuts} from './planning.js';
const fail=m=>{throw Error(m)};
function measure(v){if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>1000||Math.abs(v*1000-Math.round(v*1000))>1e-6)fail('Medida positiva en metros, precisión de 1 mm');return v}
function profile(m){if(!m||!['steel','wood'].includes(m.category)||!['box','hollowRect'].includes(m.geometry)||m.discipline==='electrical')fail('Se requiere perfil civil de madera o acero');objectFromMaterial(m,'sample',{x:0,y:0,z:0});return m}
export function planRectangularFrame(scene,materials,{lengthM,widthM,heightM,bays=1,kerfM=.003,trimM=0}={}){
 const s=validateScene(scene);if(s.objects.length||s.terrain.vertices)fail('Se requiere terreno rectangular vacío');
 const l=measure(lengthM),w=measure(widthM),h=measure(heightM);
 if(!Number.isInteger(bays)||bays<1||bays>100)fail('Número de vanos inválido');
 const post=profile(materials?.post),beam=profile(materials?.beam),members=[];
 // Centreline layout only. No joints, foundations, bracing, loads or resistance calculations.
 const x0=(s.terrain.lengthM-l)/2,y0=(s.terrain.widthM-w)/2;
 if(x0<0||y0<0)fail('Estructura excede terreno');
 function member(id,m,length,position,rotation){
  const object={...objectFromMaterial(m,id,position),dimensions:{...m.dimensions,lengthM:length},rotation};
  members.push(object);
 }
 for(let i=0;i<=bays;i++){
  const x=x0+i*l/bays;
  for(const [j,y] of [y0,y0+w].entries())member('post-'+i+'-'+j,post,h,{x,y,z:h/2},{x:0,y:-90,z:0});
  member('cross-'+i,beam,w,{x,y:y0+w/2,z:h},{x:0,y:0,z:90});
  if(i<bays)for(const [j,y] of [y0,y0+w].entries())member('rail-'+i+'-'+j,beam,l/bays,{x:x+l/(2*bays),y,z:h},{x:0,y:0,z:0});
 }
 const groups=new Map();
 for(const o of members){
  const r=o.materialRef,k=r.id+'@'+r.revision,m=o.id.startsWith('post-')?post:beam;
  if(!groups.has(k))groups.set(k,{material:m,pieces:[]});
  groups.get(k).pieces.push({id:o.id,lengthM:o.dimensions.lengthM});
 }
 const cuts=[...groups.values()].map(({material,pieces})=>({materialRef:{id:material.id,revision:material.revision},...planCuts({stockLengthM:material.dimensions.lengthM,kerfM,trimM,pieces})}));
 const candidate=validateScene({...s,objects:members});
 return {scene:candidate,cuts,memberCount:members.length,technicalApproval:false,structuralAnalysis:false,warning:'Modelo de ejes preliminar: uniones, cimentación, arriostramiento, viento y cargas no calculados'};
}
export function applyRectangularFrame(scene,materials,options,ids){
 const p=planRectangularFrame(scene,materials,options);
 if(!Array.isArray(ids)||ids.length!==p.memberCount||ids.length>MAX_OBJECTS)fail('Identificadores inválidos');
 const map=new Map(p.scene.objects.map((o,i)=>[o.id,ids[i]]));
 return {...p,scene:validateScene({...p.scene,objects:p.scene.objects.map(o=>({...o,id:map.get(o.id)}))}),cuts:p.cuts.map(c=>({...c,bars:c.bars.map(b=>({...b,pieces:b.pieces.map(q=>({...q,id:map.get(q.id)}))}))}))};
}
