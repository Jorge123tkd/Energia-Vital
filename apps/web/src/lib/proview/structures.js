import {validateScene,objectFromMaterial,objectVertices,MAX_OBJECTS} from './geometry.js';
import {planCuts} from './planning.js';
import {isLinearStock,localAxis,profileEndpoints,profileBetween} from './spatial-tools.js';
const fail=m=>{throw Error(m)};
function measure(v){if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>1000||Math.abs(v*1000-Math.round(v*1000))>1e-6)fail('Medida positiva en metros, precisión de 1 mm');return v}
function profile(m){if(!isLinearStock(m))fail('Se requiere perfil civil de madera o acero');objectFromMaterial(m,'sample',{x:0,y:0,z:0});return m}
export function planRectangularFrame(scene,materials,{lengthM,widthM,heightM,bays=1,kerfM=.003,trimM=0,roofType='flat',slopeDeg=0}={}){
 const s=validateScene(scene);if(s.objects.length||s.terrain.vertices)fail('Se requiere terreno rectangular vacío');
 const l=measure(lengthM),w=measure(widthM),h=measure(heightM);
 if(!['flat','shed','gable'].includes(roofType)||!Number.isFinite(slopeDeg)||slopeDeg<0||slopeDeg>45||(roofType==='flat'?slopeDeg!==0:slopeDeg<1))fail('Pendiente inválida: horizontal 0°, inclinada 1–45°');
 const angle=slopeDeg*Math.PI/180,grade=Math.tan(angle),rise=(roofType==='gable'?w/2:w)*grade;
 const heightAt=y=>roofType==='gable'?h+Math.min(y,w-y)*grade:h+y*grade;
 const spans=roofType==='gable'?[{start:0,end:w/2,angle},{start:w/2,end:w,angle:-angle}]:[{start:0,end:w,angle}];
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
   const postHeight=heightAt(j*w);
   member('post-'+i+'-'+j,post,postHeight,{x,y,z:base+postHeight/2},{x:0,y:-90,z:0});
   if(plate)extras.push(objectFromMaterial(plate,'plate-'+i+'-'+j,{x,y,z:pd.heightM/2}));
  }
  for(const [j,span] of spans.entries()){
   const middle=(span.start+span.end)/2;
   member(j===0?'cross-'+i:'cross-'+i+'-'+j,beam,(span.end-span.start)/Math.cos(span.angle),{x,y:y0+middle,z:base+heightAt(middle)},{x:0,y:-span.angle*180/Math.PI,z:90});
  }
  if(i<bays){
   const rails=roofType==='gable'?[0,w,w/2]:[0,w];
   for(const [j,y] of rails.entries())member('rail-'+i+'-'+j,beam,l/bays,{x:x+l/(2*bays),y:y0+y,z:base+heightAt(y)},{x:0,y:0,z:0});
  }
 }
 if(roof&&roofType==='flat'){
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
 if(roof&&roofType!=='flat'){
  // Local X follows the slope; local Y runs along the length of the building.
  // The sheet's lower face rests on the conceptual upper plane of the rafters.
  const rd=roof.dimensions,nx=Math.ceil(l/rd.widthM),normalOffset=(beam.dimensions.heightM+rd.heightM)/2;
  for(const [side,span] of spans.entries()){
   const run=span.end-span.start,sloped=run/Math.cos(span.angle),ny=Math.ceil(sloped/rd.lengthM),count=nx*ny;
   if(!Number.isSafeInteger(count)||count+members.length+extras.length>MAX_OBJECTS)fail('Cubierta supera el límite de piezas');
   const sheetL=sloped/ny,sheetW=l/nx;
   if(sheetL<.001||sheetW<.001)fail('Pieza de cubierta demasiado pequeña');
   for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const y=span.start+(j+.5)*run/ny;
    const o=objectFromMaterial(roof,'roof-'+side+'-'+i+'-'+j,{x:x0+(i+.5)*sheetW,y:y0+y-normalOffset*Math.sin(span.angle),z:base+heightAt(y)+normalOffset*Math.cos(span.angle)});
    extras.push({...o,dimensions:{...o.dimensions,lengthM:sheetL,widthM:sheetW},rotation:{x:0,y:-span.angle*180/Math.PI,z:90}});
   }
  }
 }
 const groups=new Map();
 for(const o of members){
  const r=o.materialRef,k=r.id+'@'+r.revision,m=o.id.startsWith('post-')?post:beam;
  if(!groups.has(k))groups.set(k,{material:m,pieces:[]});
  // Round cut requirements UP to whole millimetres; geometry stays exact.
  groups.get(k).pieces.push({id:o.id,lengthM:Math.ceil(o.dimensions.lengthM*1000-1e-8)/1000});
 }
 const cuts=[...groups.values()].map(({material,pieces})=>({materialRef:{id:material.id,revision:material.revision},...planCuts({stockLengthM:material.dimensions.lengthM,kerfM,trimM,pieces})}));
 const candidate=validateScene({...s,objects:[...members,...extras]});
 return {scene:candidate,cuts,memberCount:candidate.objects.length,profileCount:members.length,plateCount:extras.filter(o=>o.id.startsWith('plate-')).length,roofCount:extras.filter(o=>o.id.startsWith('roof-')).length,roofType,slopeDeg,riseM:rise,roofAreaM2:roof?l*w/Math.cos(angle):0,technicalApproval:false,structuralAnalysis:false,warning:'Modelo de ejes preliminar: uniones, cimentación, arriostramiento, viento y cargas no calculados; cortes redondeados hacia arriba al mm'+(roof?'; cubierta sin solapes, cumbrera, correas adicionales, fijaciones ni estanqueidad calculada':'')};
}
export function applyRectangularFrame(scene,materials,options,ids){
 const p=planRectangularFrame(scene,materials,options);
 if(!Array.isArray(ids)||ids.length!==p.memberCount||ids.length>MAX_OBJECTS)fail('Identificadores inválidos');
 const map=new Map(p.scene.objects.map((o,i)=>[o.id,ids[i]]));
 return {...p,scene:validateScene({...p.scene,objects:p.scene.objects.map(o=>({...o,id:map.get(o.id)}))}),cuts:p.cuts.map(c=>({...c,bars:c.bars.map(b=>({...b,pieces:b.pieces.map(q=>({...q,id:map.get(q.id)}))}))}))};
}


 // Add independent plates under existing vertical profiles, without changing their
 // material references. Optional lift is explicit; no connected beams are moved.
export function addColumnPlates(scene,columns,plate,ids,{lift=false,existingPlateIds=[]}={}){
 const s=validateScene(scene);
 if(!Array.isArray(columns)||!columns.length||columns.length>100||new Set(columns.map(c=>c.id)).size!==columns.length||!Array.isArray(ids)||ids.length!==columns.length||s.objects.length+ids.length>MAX_OBJECTS||typeof lift!=='boolean')fail('Selección de columnas inválida');
 if(plate?.appearance?.detail?.style!=='basePlate'||plate.geometry!=='box'||plate.unit!=='ud'||plate.discipline==='electrical')fail('Selecciona una placa base de cuatro pernos');
 const pd=objectFromMaterial(plate,'sample',{x:0,y:0,z:0}).dimensions,thick=Math.min(pd.heightM*.6,.018);
 const changes=new Map(),added=[],bounds=o=>{const v=objectVertices(o);return Object.fromEntries(['x','y','z'].map(k=>[k,[Math.min(...v.map(p=>p[k])),Math.max(...v.map(p=>p[k]))]]))};
 const overlaps=(a,b)=>['x','y','z'].every(k=>Math.min(a[k][1],b[k][1])-Math.max(a[k][0],b[k][0])>1e-7);
 const plateIds=new Set(existingPlateIds),occupied=s.objects.filter(o=>o.materialRef.id===plate.id||plateIds.has(o.materialRef.id)).map(bounds);
 for(const [i,{id,material}] of columns.entries()){
  const o=s.objects.find(v=>v.id===id);
  if(!o||o.locked||!isLinearStock(material)||o.materialRef.id!==material.id||o.materialRef.revision!==material.revision||o.geometry!==material.geometry)fail('Selecciona únicamente perfiles desbloqueados con su ficha original');
  const axis=localAxis(o.rotation,'x');
  if(Math.hypot(axis.x,axis.y)>1e-7)fail('La placa requiere una columna vertical');
  const b=bounds(o),bottom=b.z[0];
  if(b.x[1]-b.x[0]>pd.lengthM+1e-8||b.y[1]-b.y[0]>pd.widthM+1e-8)fail('La sección de la columna supera la placa');
  const raise=Math.max(0,thick-bottom);
  if(raise>1e-8&&!lift)fail('No hay espacio bajo la columna; autoriza elevarla o cambia su altura');
  const z=bottom+raise-thick+pd.heightM/2;
  const p=objectFromMaterial(plate,ids[i],{x:o.position.x,y:o.position.y,z}),pb=bounds(p);
  if([...occupied,...added.map(bounds)].some(other=>overlaps(pb,other)))fail('Ya existe una placa en esa posición o las placas se superponen');
  if(raise>1e-8)changes.set(id,{...o,position:{...o.position,z:o.position.z+raise}});
  added.push(p);
 }
 return {scene:validateScene({...s,objects:[...s.objects.map(o=>changes.get(o.id)??o),...added]}),ids:added.map(o=>o.id),liftedCount:changes.size,technicalApproval:false};
}


// Conceptual horizontal beam supported on two existing column tops.
// Does not mutate the columns or infer welds, bolts, bearing or capacity.
export function addBeamBetweenColumns(scene,columns,beam,id){
 const s=validateScene(scene);
 if(!Array.isArray(columns)||columns.length!==2||columns[0].id===columns[1].id||!isLinearStock(beam))fail('Selecciona dos columnas y un perfil lineal');
 const ends=columns.map(({id,material})=>{
  const o=s.objects.find(v=>v.id===id);
  if(!o||o.locked||!isLinearStock(material)||o.materialRef.id!==material.id||o.materialRef.revision!==material.revision||o.geometry!==material.geometry)fail('Columna o ficha inválida');
  const axis=localAxis(o.rotation,'x');
  if(Math.hypot(axis.x,axis.y)>1e-7)fail('Los dos apoyos deben ser columnas verticales');
  return {x:o.position.x,y:o.position.y,z:o.position.z+o.dimensions.lengthM/2};
 });
 if(Math.abs(ends[0].z-ends[1].z)>1e-6)fail('Las columnas deben tener la misma altura superior');
 const z=(ends[0].z+ends[1].z)/2+beam.dimensions.heightM/2;
 const a={...ends[0],z},b={...ends[1],z},o=profileBetween(beam,id,a,b);
 const close=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-6;
 for(const item of s.objects){
  if(!['box','hollowRect'].includes(item.geometry))continue;
  const e=profileEndpoints(item);
  if(close(a,e.a)&&close(b,e.b)||close(a,e.b)&&close(b,e.a))fail('Ya existe una pieza sobre ese mismo eje');
 }
 return {scene:validateScene({...s,objects:[...s.objects,o]}),id:o.id,technicalApproval:false};
}

// Independent brace or crosspiece between explicitly chosen points on two
// existing profile axes. Fractions follow local X, from A (0) to B (1).
export function addProfileCrosspiece(scene,supports,material,id){
 const s=validateScene(scene);
 if(!Array.isArray(supports)||supports.length!==2||supports[0]?.id===supports[1]?.id||!isLinearStock(material))fail('Selecciona dos perfiles distintos y una ficha lineal');
 const [a,b]=supports.map(v=>{
  const o=s.objects.find(x=>x.id===v?.id),m=v?.material,t=v?.fraction;
  if(!o||!isLinearStock(m)||o.materialRef.id!==m.id||o.materialRef.revision!==m.revision||o.geometry!==m.geometry||!Number.isFinite(t)||t<0||t>1)fail('Apoyo o punto del eje inválido');
  const e=profileEndpoints(o);
  return Object.fromEntries(['x','y','z'].map(k=>[k,e.a[k]+t*(e.b[k]-e.a[k])]));
 });
 const piece=profileBetween(material,id,a,b),near=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-6;
 for(const o of s.objects){
  if(!['box','hollowRect'].includes(o.geometry))continue;
  const e=profileEndpoints(o);
  if(near(a,e.a)&&near(b,e.b)||near(a,e.b)&&near(b,e.a))fail('Ya existe una pieza sobre ese mismo eje');
 }
 return {scene:validateScene({...s,objects:[...s.objects,piece]}),id:piece.id,lengthM:piece.dimensions.lengthM,technicalApproval:false};
}
