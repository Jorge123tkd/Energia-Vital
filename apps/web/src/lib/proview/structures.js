import {validateScene,objectFromMaterial,MAX_OBJECTS} from './geometry.js';
import {planCuts} from './planning.js';
import {isLinearStock} from './spatial-tools.js';
const fail=m=>{throw Error(m)};
function measure(v){if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>1000||Math.abs(v*1000-Math.round(v*1000))>1e-6)fail('Medida positiva en metros, precisión de 1 mm');return v}
function profile(m){if(!isLinearStock(m))fail('Se requiere perfil civil de madera o acero');objectFromMaterial(m,'sample',{x:0,y:0,z:0});return m}
export function planRectangularFrame(scene,materials,{lengthM,widthM,heightM,bays=1,kerfM=.003,trimM=0}={}){
 const s=validateScene(scene);if(s.objects.length||s.terrain.vertices)fail('Se requiere terreno rectangular vacío');
 const l=measure(lengthM),w=measure(widthM),h=measure(heightM);
 if(!Number.isInteger(bays)||bays<1||bays>100)fail('Número de vanos inválido');
 const post=profile(materials?.post),beam=profile(materials?.beam),members=[],extras=[];
 const plate=materials.plate,roof=materials.roof;
 if(plate&&(plate.appearance?.detail?.style!=='basePlate'||plate.geometry!=='box'||plate.unit!=='ud'||plate.discipline==='electrical'))fail('Selecciona una placa base de cuatro pernos');
 if(roof&&(roof.appearance?.detail?.style!=='waveRoof'||roof.geometry!=='sheet'||roof.unit!=='ud'||roof.discipline==='electrical'))fail('Selecciona una teja ondulada');
 for(const m of [plate,roof].filter(Boolean))objectFromMaterial(m,'sample',{x:0,y:0,z:0});
 const pd=plate?.dimensions,base=pd?Math.min(pd.heightM*.6,.018):0;
 // Centreline layout only. No joints, foundations, bracing, loads or resistance calculations.
 const x0=(s.terrain.lengthM-l)/2,y0=(s.terrain.widthM-w)/2;
 if(x0<0||y0<0)fail('Estructura excede terreno');
 if(pd&&(pd.lengthM<post.dimensions.heightM||pd.widthM<post.dimensions.widthM||pd.lengthM>2*x0||pd.widthM>2*y0||pd.lengthM>l/bays||pd.widthM>w))fail('La placa no cabe bajo la columna, entre ejes o dentro del terreno');
 function member(id,m,length,position,rotation){
  const object={...objectFromMaterial(m,id,position),dimensions:{...m.dimensions,lengthM:length},rotation};
  members.push(object);
 }
 for(let i=0;i<=bays;i++){
  const x=x0+i*l/bays;
  for(const [j,y] of [y0,y0+w].entries()){
   member('post-'+i+'-'+j,post,h,{x,y,z:base+h/2},{x:0,y:-90,z:0});
   if(plate)extras.push(objectFromMaterial(plate,'plate-'+i+'-'+j,{x,y,z:pd.heightM/2}));
  }
  member('cross-'+i,beam,w,{x,y:y0+w/2,z:base+h},{x:0,y:0,z:90});
  if(i<bays)for(const [j,y] of [y0,y0+w].entries())member('rail-'+i+'-'+j,beam,l/bays,{x:x+l/(2*bays),y,z:base+h},{x:0,y:0,z:0});
 }
 if(roof){
  const rd=roof.dimensions,nx=Math.ceil(l/rd.lengthM),ny=Math.ceil(w/rd.widthM);
  if(!Number.isSafeInteger(nx*ny)||nx*ny+members.length+extras.length>MAX_OBJECTS)fail('Cubierta supera el límite de piezas');
  // Equal trimmed panels, edge to edge, with no assumed overlap or weather seal.
  const dx=l/nx,dy=w/ny,z=base+h+beam.dimensions.heightM/2+rd.heightM/2;
  if(dx<.001||dy<.001)fail('Pieza de cubierta demasiado pequeña');
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   const o=objectFromMaterial(roof,'roof-'+i+'-'+j,{x:x0+(i+.5)*dx,y:y0+(j+.5)*dy,z});
   extras.push({...o,dimensions:{...o.dimensions,lengthM:dx,widthM:dy}});
  }
 }
 const groups=new Map();
 for(const o of members){
  const r=o.materialRef,k=r.id+'@'+r.revision,m=o.id.startsWith('post-')?post:beam;
  if(!groups.has(k))groups.set(k,{material:m,pieces:[]});
  groups.get(k).pieces.push({id:o.id,lengthM:o.dimensions.lengthM});
 }
 const cuts=[...groups.values()].map(({material,pieces})=>({materialRef:{id:material.id,revision:material.revision},...planCuts({stockLengthM:material.dimensions.lengthM,kerfM,trimM,pieces})}));
 const candidate=validateScene({...s,objects:[...members,...extras]});
 return {scene:candidate,cuts,memberCount:candidate.objects.length,profileCount:members.length,plateCount:extras.filter(o=>o.id.startsWith('plate-')).length,roofCount:extras.filter(o=>o.id.startsWith('roof-')).length,technicalApproval:false,structuralAnalysis:false,warning:'Modelo de ejes preliminar: uniones, cimentación, arriostramiento, viento y cargas no calculados'+(roof?'; cubierta sin solapes, fijaciones, pendiente ni estanqueidad calculada':'')};
}
export function applyRectangularFrame(scene,materials,options,ids){
 const p=planRectangularFrame(scene,materials,options);
 if(!Array.isArray(ids)||ids.length!==p.memberCount||ids.length>MAX_OBJECTS)fail('Identificadores inválidos');
 const map=new Map(p.scene.objects.map((o,i)=>[o.id,ids[i]]));
 return {...p,scene:validateScene({...p.scene,objects:p.scene.objects.map(o=>({...o,id:map.get(o.id)}))}),cuts:p.cuts.map(c=>({...c,bars:c.bars.map(b=>({...b,pieces:b.pieces.map(q=>({...q,id:map.get(q.id)}))}))}))};
}
