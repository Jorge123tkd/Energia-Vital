// Geometric associations only. Faces are provisional attachment references,
// never manufacturer terminal definitions, electrical nets or safety approvals.
import {validateScene} from './geometry.js';
import {localAxis,isElectricalLinear} from './spatial-tools.js';
const keys=['x','y','z'];
const distance=(a,b)=>Math.hypot(...keys.map(k=>a[k]-b[k]));
function facePoint(o,face){
 const axis=face[1],v=localAxis(o.rotation,axis),d=o.dimensions[{x:'lengthM',y:'widthM',z:'heightM'}[axis]]/2*(face[0]==='+'?1:-1);
 return Object.fromEntries(keys.map(k=>[k,o.position[k]+v[k]*d]));
}
const material=(o,library)=>o&&library.get(o.materialRef.id,o.materialRef.revision)?.material;
export function isRouteEquipment(o,library){
 const m=material(o,library);return !!m&&m.discipline==='electrical'&&['solar','electrical','storage','charging'].includes(m.category)&&m.unit==='ud';
}
export function inspectElectricalLinks(scene,library){
 const s=validateScene(scene),byId=new Map(s.objects.map(o=>[o.id,o]));
 return (s.electricalRoutes??[]).map(r=>{
  const a=byId.get(r.from.objectId),b=byId.get(r.to.objectId),parts=r.segments.map(id=>byId.get(id)),missing=[r.from.objectId,r.to.objectId,...r.segments].filter(id=>!byId.has(id));
  const row={...r,fromName:a?.name??r.from.objectId,toName:b?.name??r.to.objectId,missing,lengthM:parts.reduce((n,o)=>n+(o?.dimensions.lengthM??0),0),maxGapM:null,status:'incomplete',technicalApproval:false};
  if(missing.length)return row;
  if(!isRouteEquipment(a,library)||!isRouteEquipment(b,library)||parts.some(o=>!isElectricalLinear(material(o,library))))return {...row,status:'invalid-material'};
  // Route segments are ordered in the original trace direction. Choose the
  // smaller gap endpoint for each segment; report any separation, not connectivity.
  let last=facePoint(a,r.from.face),maxGap=0;
  for(const o of parts){
   const ends=[facePoint(o,'-x'),facePoint(o,'+x')];
   const near=distance(last,ends[0])<=distance(last,ends[1])?0:1;
   maxGap=Math.max(maxGap,distance(last,ends[near]));last=ends[1-near];
  }
  maxGap=Math.max(maxGap,distance(last,facePoint(b,r.to.face)));
  return {...row,maxGapM:maxGap,status:maxGap<=.01?'aligned':'gap'};
 });
}
export function associateElectricalRoute(scene,library,route){
 const s=validateScene(scene),ids=new Set(route.segments),objects=s.objects.filter(o=>ids.has(o.id));
 if(objects.length!==ids.size||!objects.length||objects.some(o=>!isElectricalLinear(material(o,library))))throw Error('Selecciona exclusivamente tramos eléctricos existentes');
 if(!isRouteEquipment(s.objects.find(o=>o.id===route.from.objectId),library)||!isRouteEquipment(s.objects.find(o=>o.id===route.to.objectId),library))throw Error('Selecciona dos equipos eléctricos existentes');
 return validateScene({...s,electricalRoutes:[...(s.electricalRoutes??[]),route]});
}
export function removeElectricalLink(scene,id){
 const s=validateScene(scene);
 return validateScene({...s,electricalRoutes:(s.electricalRoutes??[]).filter(r=>r.id!==id)});
}
