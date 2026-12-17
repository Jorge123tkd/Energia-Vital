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
