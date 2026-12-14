import {localAxis} from './spatial-tools.js';
import {validateScene,objectFromMaterial,objectVertices,MAX_OBJECTS} from './geometry.js';
const fail=m=>{throw Error(m)};
function mm(n,allowZero=false){if(typeof n!=='number'||!Number.isFinite(n)||n<0||(!allowZero&&n===0)||n>100000||Math.abs(n*1000-Math.round(n*1000))>1e-6)fail('Medida inválida: precisión de 1 mm');return Math.round(n*1000)}
// First-fit decreasing, not a proof of global optimality. Conservative kerf per piece.
export function planCuts({stockLengthM,kerfM=0,trimM=0,pieces}){
 const stock=mm(stockLengthM),kerf=mm(kerfM,true),trim=mm(trimM,true),capacity=stock-2*trim;
 if(capacity<=0||!Array.isArray(pieces)||!pieces.length||pieces.length>2000)fail('Solicitud de corte inválida');
 const ids=new Set(),items=pieces.map(p=>{if(typeof p.id!=='string'||!p.id||ids.has(p.id))fail('ID de corte inválido');ids.add(p.id);const length=mm(p.lengthM);if(length+kerf>capacity)fail('Pieza no cabe en barra');return {id:p.id,length}}).sort((a,b)=>b.length-a.length||a.id.localeCompare(b.id));
 const bars=[];
 for(const p of items){const need=p.length+kerf;let bar=bars.find(b=>b.remaining>=need);if(!bar){bar={remaining:capacity,pieces:[]};bars.push(bar)}bar.remaining-=need;bar.pieces.push({id:p.id,lengthM:p.length/1000})}
 const used=items.reduce((n,p)=>n+p.length,0);
 return {method:'first-fit-decreasing',optimalityProven:false,stockCount:bars.length,stockLengthM,kerfM,trimM,pieceLengthM:used/1000,kerfLossM:items.length*kerf/1000,trimLossM:bars.length*2*trim/1000,remainingM:bars.reduce((n,b)=>n+b.remaining,0)/1000,bars:bars.map(b=>({pieces:b.pieces,remainingM:b.remaining/1000}))};
}
// Axis-aligned horizontal module envelopes. Rectangle only; no shading/structural approval.
export function planPvRectangle({lengthM,widthM,moduleLengthM,moduleWidthM,gapM=0,marginM=0,orientation='auto'}){
 const l=mm(lengthM),w=mm(widthM),a=mm(moduleLengthM),b=mm(moduleWidthM),g=mm(gapM,true),m=mm(marginM,true);
 if(!['auto','longitudinal','transversal'].includes(orientation))fail('Orientación inválida');
 const fit=(x,y,mode)=>{const columns=Math.max(0,Math.floor((l-2*m+g)/(x+g))),rows=Math.max(0,Math.floor((w-2*m+g)/(y+g)));return {orientation:mode,columns,rows,count:columns*rows,stepX:(x+g)/1000,stepY:(y+g)/1000,firstX:(m+x/2)/1000,firstY:(m+y/2)/1000}};
 const normal=fit(a,b,'longitudinal'),turned=fit(b,a,'transversal'),chosen=orientation==='longitudinal'?normal:orientation==='transversal'?turned:normal.count>=turned.count?normal:turned;
 if(chosen.count>MAX_OBJECTS)fail('Distribución supera límite de objetos');
 return {...chosen,alternatives:[normal,turned],technicalApproval:false};
}
export function applyPvRectangle(scene,material,options,ids){
 const s=validateScene(scene);
 if(s.terrain.vertices)fail('Distribución automática requiere terreno rectangular');
 if(material?.geometry!=='pvModule'||!material.pv)fail('Selecciona módulo fotovoltaico');
 const plan=planPvRectangle({...options,lengthM:s.terrain.lengthM,widthM:s.terrain.widthM,moduleLengthM:material.dimensions.lengthM,moduleWidthM:material.dimensions.widthM});
 if(!plan.count||!Array.isArray(ids)||ids.length!==plan.count||s.objects.length+ids.length>MAX_OBJECTS)fail('Cantidad de módulos inválida');
 // Require empty scene: no silent overlap with existing equipment.
 if(s.objects.length)fail('Distribución requiere una escena vacía');
 const objects=ids.map((id,i)=>({...objectFromMaterial(material,id,{x:plan.firstX+i%plan.columns*plan.stepX,y:plan.firstY+Math.floor(i/plan.columns)*plan.stepY,z:material.dimensions.heightM/2}),rotation:{x:0,y:0,z:plan.orientation==='transversal'?90:0}}));
 return {scene:validateScene({...s,objects}),plan};
}
// Broad-phase envelope overlap, not solid collision. Bounded comparison count.
export function inspectEnvelopeOverlaps(scene){
 const s=validateScene(scene);if(s.objects.length>1000)fail('Inspección preliminar limitada a 1000 objetos');
 const bounds=s.objects.map(o=>{const p=objectVertices(o),r={id:o.id};for(const k of ['x','y','z']){r[k+'0']=Math.min(...p.map(v=>v[k]));r[k+'1']=Math.max(...p.map(v=>v[k]))}return r}).sort((a,b)=>a.x0-b.x0);
 const pairs=[];let truncated=false;
 outer:for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length&&bounds[j].x0<bounds[i].x1-1e-9;j++){const a=bounds[i],b=bounds[j];if(['y','z'].every(k=>Math.min(a[k+'1'],b[k+'1'])-Math.max(a[k+'0'],b[k+'0'])>1e-9)){if(pairs.length===2000){truncated=true;break outer}pairs.push([a.id,b.id])}}
 return {pairs,truncated,method:'axis-aligned-envelope',technicalApproval:false};
}

const xyz=['x','y','z'];
const dot3=(a,b)=>xyz.reduce((n,k)=>n+a[k]*b[k],0);
const cross3=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const minus3=(a,b)=>Object.fromEntries(xyz.map(k=>[k,a[k]-b[k]]));
function obb(o){return {center:o.position,basis:xyz.map(k=>localAxis(o.rotation,k)),half:[o.dimensions.lengthM/2,o.dimensions.widthM/2,o.dimensions.heightM/2]}}
function intersectsBox(a,b){
 const delta=minus3(b.center,a.center);
 const axes=[...a.basis,...b.basis,...a.basis.flatMap(u=>b.basis.map(v=>cross3(u,v)))];
 return axes.every(axis=>{const n=Math.hypot(axis.x,axis.y,axis.z);if(n<1e-9)return true;const extent=o=>o.half.reduce((s,h,i)=>s+h*Math.abs(dot3(o.basis[i],axis)),0);return Math.abs(dot3(delta,axis))<extent(a)+extent(b)-1e-7*n});
}
function quarterTurn(r){
 const x=localAxis(r,'y'),u=localAxis(r,'x'),y={x:-u.x,y:-u.y,z:-u.z},z=localAxis(r,'z'),b=Math.asin(Math.max(-1,Math.min(1,-x.z))),d=180/Math.PI;
 return {x:Math.abs(Math.cos(b))>1e-8?Math.atan2(y.z,z.z)*d:0,y:b*d,z:Math.abs(Math.cos(b))>1e-8?Math.atan2(x.y,x.x)*d:Math.atan2(-y.x,y.y)*d};
}
// Layout on one explicitly selected rectangular face, in local support coordinates.
// Contact is allowed, interpenetration of conservative oriented envelopes is not.
export function planPvSupport(scene,material,supportId,{gapM=0,marginM=0,clearanceM=0,orientation='auto'}={}){
 const s=validateScene(scene),support=s.objects.find(o=>o.id===supportId);
 if(!support||!['box','sheet'].includes(support.geometry)||support.layer==='electrical')fail('Selecciona una superficie rectangular de cubierta o arquitectura');
 if(material?.geometry!=='pvModule'||!material.pv)fail('Selecciona un módulo fotovoltaico de la biblioteca');
 if(!Number.isFinite(clearanceM)||clearanceM<0||clearanceM>100)fail('Separación vertical inválida');
 const d=support.dimensions,m=material.dimensions;
 // Round support inward and module outward to preserve actual margin.
 const floorMm=x=>Math.floor(x*1000+1e-8)/1000,ceilMm=x=>Math.ceil(x*1000-1e-8)/1000;
 const p=planPvRectangle({lengthM:floorMm(d.lengthM),widthM:floorMm(d.widthM),moduleLengthM:ceilMm(m.lengthM),moduleWidthM:ceilMm(m.widthM),gapM,marginM,orientation});
 if(p.count+s.objects.length>MAX_OBJECTS||p.count*Math.max(1,s.objects.length)>250000)fail('Distribución demasiado grande para comprobar interferencias; divide la cubierta');
 const basis=xyz.map(k=>localAxis(support.rotation,k)),rot=p.orientation==='transversal'?quarterTurn(support.rotation):{...support.rotation},candidates=[];
 const usedX=p.columns*(p.orientation==='transversal'?ceilMm(m.widthM):ceilMm(m.lengthM))+Math.max(0,p.columns-1)*gapM;
 const usedY=p.rows*(p.orientation==='transversal'?ceilMm(m.lengthM):ceilMm(m.widthM))+Math.max(0,p.rows-1)*gapM;
 const firstX=-usedX/2+(p.orientation==='transversal'?ceilMm(m.widthM):ceilMm(m.lengthM))/2,firstY=-usedY/2+(p.orientation==='transversal'?ceilMm(m.lengthM):ceilMm(m.widthM))/2;
 const obstacles=s.objects.filter(o=>o.id!==supportId).map(obb);
 for(let i=0;i<p.count;i++){
  const local=[firstX+i%p.columns*p.stepX,firstY+Math.floor(i/p.columns)*p.stepY,(d.heightM+m.heightM)/2+clearanceM];
  const position=Object.fromEntries(xyz.map(k=>[k,support.position[k]+basis.reduce((sum,a,j)=>sum+a[k]*local[j],0)]));
  const candidate={...objectFromMaterial(material,'pv-candidate-'+i,position),rotation:rot};
  if(!obstacles.some(b=>intersectsBox(obb(candidate),b)))candidates.push(candidate);
 }
 return {...p,candidates,availableCount:candidates.length,blockedCount:p.count-candidates.length,nominalPowerW:candidates.length*material.pv.stcPowerW,technicalApproval:false};
}
export function applyPvSupport(scene,material,supportId,options,ids){
 const s=validateScene(scene),plan=planPvSupport(s,material,supportId,options);
 if(!plan.availableCount||!Array.isArray(ids)||ids.length!==plan.availableCount)fail('Cantidad de módulos disponibles inválida');
 return {scene:validateScene({...s,objects:[...s.objects,...plan.candidates.map((o,i)=>({...o,id:ids[i]}))]}),plan};
}
