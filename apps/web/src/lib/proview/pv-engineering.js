import {validateScene,terrainVertices,objectFromMaterial,objectVertices,MAX_OBJECTS} from './geometry.js';
const fail=m=>{throw Error(m)};
const num=(x,min,max)=>{if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max)fail('Parámetro fuera de rango');return x};
const pointInside=(p,poly)=>{let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside}return inside};
// Reject any polygon edge entering the clearance rectangle, including concave notches.
function edgeHits(a,b,r){
 let lo=0,hi=1;
 for(const [k,min,max] of [['x',r.x0,r.x1],['y',r.y0,r.y1]]){
  const d=b[k]-a[k];if(Math.abs(d)<1e-12){if(a[k]<min||a[k]>max)return false;continue}
  let t=(min-a[k])/d,u=(max-a[k])/d;if(t>u)[t,u]=[u,t];lo=Math.max(lo,t);hi=Math.min(hi,u);if(lo>hi)return false;
 }return true;
}
export function planPvTerrain(scene,material,{gapM=.05,marginM=.2,tiltDeg=0,orientation='auto',baseHeightM=0}={}){
 const s=validateScene(scene);if(s.objects.length)fail('Se requiere escena vacía');
 if(material?.geometry!=='pvModule'||!material.pv)fail('Se requiere módulo FV');
 num(gapM,0,100);num(marginM,0,100);num(tiltDeg,0,80);num(baseHeightM,0,1000);
 if(!['auto','longitudinal','transversal'].includes(orientation))fail('Orientación inválida');
 const poly=terrainVertices(s.terrain),xs=poly.map(p=>p.x),ys=poly.map(p=>p.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 function fit(mode){
  const rotation={x:0,y:tiltDeg,z:mode==='transversal'?90:0};
  const sample={...objectFromMaterial(material,'sample',{x:0,y:0,z:0}),rotation},v=objectVertices(sample);
  const extent=k=>Math.max(...v.map(p=>p[k]))-Math.min(...v.map(p=>p[k]));
  const dx=extent('x'),dy=extent('y'),dz=extent('z'),pad=Math.max(marginM,1e-7);
  const cols=Math.max(0,Math.floor((maxX-minX-2*pad+gapM)/(dx+gapM))),rows=Math.max(0,Math.floor((maxY-minY-2*pad+gapM)/(dy+gapM)));
  if(cols*rows>20000||cols*rows*poly.length>2000000)fail('Superficie supera límite de planificación');
  const positions=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const x=minX+pad+dx/2+i*(dx+gapM),y=minY+pad+dy/2+j*(dy+gapM);
   const r={x0:x-dx/2-pad+1e-9,x1:x+dx/2+pad-1e-9,y0:y-dy/2-pad+1e-9,y1:y+dy/2+pad-1e-9};
   const corners=[{x:r.x0,y:r.y0},{x:r.x0,y:r.y1},{x:r.x1,y:r.y0},{x:r.x1,y:r.y1}];
   if(corners.every(p=>pointInside(p,poly))&&!poly.some((p,k)=>edgeHits(p,poly[(k+1)%poly.length],r)))positions.push({x,y,z:baseHeightM+dz/2});
  }
  return {orientation:mode,rotation,positions,count:positions.length,projectedLengthM:dx,projectedWidthM:dy};
 }
 const candidates=(orientation==='auto'?['longitudinal','transversal']:[orientation]).map(fit),chosen=candidates.reduce((a,b)=>a.count>=b.count?a:b);
 if(chosen.count>MAX_OBJECTS)fail('Demasiados módulos');
 return {...chosen,alternatives:candidates.map(p=>({orientation:p.orientation,count:p.count})),nominalW:chosen.count*material.pv.stcPowerW,technicalApproval:false,shadingEvaluated:false};
}
export function applyPvTerrain(scene,material,options,ids){
 const s=validateScene(scene),p=planPvTerrain(s,material,options);
 if(!p.count||!Array.isArray(ids)||ids.length!==p.count)fail('Identificadores de módulos inválidos');
 return {scene:validateScene({...s,objects:p.positions.map((pos,i)=>({...objectFromMaterial(material,ids[i],pos),rotation:p.rotation}))}),plan:p};
}
// Conservative screening only: no approval, MPPT current/power or protection design.
export function screenStrings({pv,moduleCount,minCellC,maxCellC,maxDcV,mpptMinV,mpptMaxV}){
 num(moduleCount,1,10000);if(!Number.isInteger(moduleCount))fail('Cantidad entera requerida');
 num(minCellC,-100,25);num(maxCellC,25,150);num(maxDcV,1,100000);num(mpptMinV,1,maxDcV);num(mpptMaxV,mpptMinV,maxDcV);
 if(!pv||![pv.vocV,pv.vmpV,pv.tempCoeffVocPctPerC,pv.tempCoeffVmpPctPerC].every(Number.isFinite))return {status:'incomplete',reason:'Se requieren Voc, Vmp y coeficientes de temperatura específicos de Voc y Vmp; no sustituir por Pmax',technicalApproval:false};
 if(pv.vocV<pv.vmpV||pv.vmpV<=0||pv.tempCoeffVocPctPerC>=0||pv.tempCoeffVmpPctPerC>=0)fail('Ficha eléctrica incompatible');
 const vocCold=pv.vocV*(1+pv.tempCoeffVocPctPerC/100*(minCellC-25)),vmpHot=pv.vmpV*(1+pv.tempCoeffVmpPctPerC/100*(maxCellC-25)),vmpCold=pv.vmpV*(1+pv.tempCoeffVmpPctPerC/100*(minCellC-25));
 if(vmpHot<=0||vmpCold<=0||vocCold<=0)fail('Modelo térmico inválido');
 const limit=pv.maxSystemVoltageV==null?maxDcV:Math.min(maxDcV,num(pv.maxSystemVoltageV,1,100000));
 const minSeries=Math.max(1,Math.ceil(mpptMinV/vmpHot)),maxSeries=Math.min(moduleCount,Math.floor(limit/vocCold),Math.floor(mpptMaxV/vmpCold));
 const exactOptions=[];for(let n=minSeries;n<=maxSeries;n++)if(moduleCount%n===0)exactOptions.push({series:n,parallelStrings:moduleCount/n,vocColdV:n*vocCold,vmpHotV:n*vmpHot,vmpColdV:n*vmpCold});
 return {status:exactOptions.length?'voltage-screen-only':'no-equal-string-option',minSeries,maxSeries,exactOptions,technicalApproval:false,currentAndPowerEvaluated:false};
}
