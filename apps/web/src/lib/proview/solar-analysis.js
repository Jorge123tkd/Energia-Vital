import {validateScene,objectVertices} from './geometry.js';
import {sunVector} from './solar-shadows.js';
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const scale=(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k});
const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
function box(o){
 const v=objectVertices({...o,form:undefined}),origin=v[0],edges=[sub(v[4],origin),sub(v[2],origin),sub(v[1],origin)];
 const lengths=edges.map(e=>Math.sqrt(dot(e,e))),axes=edges.map((e,i)=>scale(e,1/lengths[i]));
 return {id:o.id,origin,axes,lengths};
}
function rayHits(p,d,b){
 const offset=sub(p,b.origin);let lo=1e-7,hi=Infinity;
 for(let i=0;i<3;i++){
  const a=dot(offset,b.axes[i]),v=dot(d,b.axes[i]),l=b.lengths[i];
  if(Math.abs(v)<1e-12){if(a<0||a>l)return false;continue}
  let x=-a/v,y=(l-a)/v;if(x>y)[x,y]=[y,x];lo=Math.max(lo,x);hi=Math.min(hi,y);if(lo>hi)return false;
 }
 return true;
}
export function samplePanelShading(scene,{azimuthDeg,elevationDeg,samplesPerAxis=5}){
 const s=validateScene(scene),d=sunVector(azimuthDeg,elevationDeg);
 if(!Number.isInteger(samplesPerAxis)||samplesPerAxis<2||samplesPerAxis>15)throw Error('Muestreo inválido');
 const panels=s.objects.filter(o=>o.geometry==='pvModule');
 if(panels.some(o=>o.form))throw Error('Restaura la forma plana de los paneles antes del muestreo técnico');
 if(s.objects.length>1000||panels.length*s.objects.length*samplesPerAxis**2>2000000)throw Error('Análisis supera límite de trabajo');
 if(elevationDeg<1)return {status:'no-direct-analysis',panels:[],technicalApproval:false};
 const boxes=s.objects.map(box),byId=new Map(boxes.map(b=>[b.id,b]));
 const rows=panels.map(o=>{
  const b=byId.get(o.id),normal=b.axes[2],incidenceCosine=dot(normal,d);
  if(incidenceCosine<=0)return {objectId:o.id,status:'back-facing',shadeFraction:null,incidenceCosine};
  let hits=0;const total=samplesPerAxis**2;
  for(let i=0;i<samplesPerAxis;i++)for(let j=0;j<samplesPerAxis;j++){
   let p=add(b.origin,scale(normal,b.lengths[2]+1e-7));
   p=add(p,scale(b.axes[0],b.lengths[0]*(i+.5)/samplesPerAxis));p=add(p,scale(b.axes[1],b.lengths[1]*(j+.5)/samplesPerAxis));
   if(boxes.some(x=>x.id!==o.id&&rayHits(p,d,x)))hits++;
  }
  return {objectId:o.id,status:'sampled',shadeFraction:hits/total,incidenceCosine,samples:total};
 });
 return {status:'geometric-direct-only',panels:rows,technicalApproval:false,electricalLossEvaluated:false};
}
export function estimateDailyEnergy({nominalW,hsp,performanceRatio}){
 for(const [n,min,max] of [[nominalW,0,1e9],[hsp,0,24],[performanceRatio,0,1]])if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)throw Error('Parámetro energético fuera de rango');
 return {nominalKW:nominalW/1000,hsp,performanceRatio,dailyKWh:nominalW/1000*hsp*performanceRatio,method:'manual-hsp-pr',shadingExplicitlyEvaluated:false,technicalApproval:false};
}

// Deterministic scenario, not a live weather service. Cloud size is time
// spent obscuring the hypothetical sun during a configurable five-hour window.
export function sampleWeather({mode='sunny',progress=50,cloudCount=4,cloudMinutes=20,cloudTransmission=.35,rainTransmission=.20}={}){
 if(!['normal','sunny','cloudy','rain','night'].includes(mode)||
 !Number.isInteger(cloudCount)||cloudCount<0||cloudCount>24||
 ![[progress,0,100],[cloudMinutes,1,300],[cloudTransmission,0,1],[rainTransmission,0,1]].every(([v,a,b])=>Number.isFinite(v)&&v>=a&&v<=b))throw Error('Meteorología inválida');
 const minute=progress*3;
 const obscured=mode==='cloudy'&&Array.from({length:cloudCount},(_,i)=>(i+.5)*300/cloudCount).some(center=>Math.abs(minute-center)<=cloudMinutes/2);
 return {mode,minute,obscured,transmission:mode==='night'?0:mode==='rain'?rainTransmission:obscured?cloudTransmission:1};
}
export function estimateInstantPv(scene,library,{azimuthDeg,elevationDeg,mode='sunny',dni=1000,performanceRatio=.97,weather={}}){
 if(!Number.isFinite(dni)||dni<0||dni>1200||!Number.isFinite(performanceRatio)||performanceRatio<0||performanceRatio>1)throw Error('Irradiancia o rendimiento inválido');
 sunVector(azimuthDeg,elevationDeg);
 const s=validateScene(scene),panels=s.objects.filter(o=>o.geometry==='pvModule'),w=sampleWeather({...weather,mode}),nominal=pvNominalByObject(s,library);
 const dark=mode==='night'||elevationDeg<1;
 const rows=dark?panels.map(o=>({objectId:o.id,incidenceCosine:0,shadeFraction:null,status:'no-direct-analysis'})):samplePanelShading(s,{azimuthDeg,elevationDeg,samplesPerAxis:3}).panels;
 const values=rows.map(row=>({...row,nominalW:nominal.get(row.objectId),watts:nominal.get(row.objectId)*Math.max(0,row.incidenceCosine)*(1-(row.shadeFraction??0))*dni/1000*performanceRatio*w.transmission}));
 return {panelCount:panels.length,nominalW:[...nominal.values()].reduce((a,b)=>a+b,0),watts:values.reduce((a,b)=>a+b.watts,0),panels:values,weather:w,method:'direct-scenario',technicalApproval:false};
}
function pvNominalByObject(s,library){
 const panels=s.objects.filter(o=>o.geometry==='pvModule'),nominal=new Map();
 for(const o of panels){
  const m=library.get(o.materialRef.id,o.materialRef.revision)?.material;
  if(!m?.pv||!Number.isFinite(m.pv.stcPowerW)||m.pv.stcPowerW<=0||o.form||['lengthM','widthM','heightM'].some(k=>Math.abs(o.dimensions[k]-m.dimensions[k])>1e-7))throw Error('Revisa la ficha y geometría del módulo '+o.name);
  nominal.set(o.id,m.pv.stcPowerW);
 }
 return nominal;
}
// Studio currently has a single per-module wattage field. Never average
// unlike modules or silently overwrite an existing electrical design.
export function scenePvCapacity(scene,library){
 const values=[...pvNominalByObject(validateScene(scene),library).values()],unique=[...new Set(values)];
 return {panels:values.length,nominalW:values.reduce((a,b)=>a+b,0),watts:unique.length===1?unique[0]:null,canSync:unique.length===1&&values.length>0};
}
