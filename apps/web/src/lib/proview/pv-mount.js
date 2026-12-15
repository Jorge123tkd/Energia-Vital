// Preliminary visual rack. Real independent stock pieces; no inferred loads,
// fastening specification, wind certification or automatic engineering approval.
import {validateScene,validateObject,objectVertices,MAX_OBJECTS} from './geometry.js';
import {localAxis,isLinearStock,profileBetween} from './spatial-tools.js';
export function buildPvMount(scene,panelId,stock,ids,{baseZ=0,clearanceM=.8}={}){
 const s=validateScene(scene),original=s.objects.find(o=>o.id===panelId);
 if(!original||original.locked||original.geometry!=='pvModule')throw Error('Selecciona un módulo FV desbloqueado');
 if(!isLinearStock(stock)||stock.category!=='steel')throw Error('Selecciona un perfil de acero lineal');
 if(!Number.isFinite(baseZ)||!Number.isFinite(clearanceM)||clearanceM<.1||clearanceM>10)throw Error('Altura de soporte inválida');
 if(!Array.isArray(ids)||ids.length!==6||new Set(ids).size!==6||ids.some(id=>s.objects.some(o=>o.id===id))||s.objects.length+6>MAX_OBJECTS)throw Error('Identificadores de soporte inválidos');
 const {lengthM:L,widthM:W,heightM:H}=original.dimensions,railHeight=stock.dimensions.heightM;
 const normal=localAxis(original.rotation,'z'),ux=localAxis(original.rotation,'x'),uy=localAxis(original.rotation,'y');
 if(normal.z<.3||L<.4||W<.3||stock.dimensions.widthM>W/3||railHeight>clearanceM*.8||L>stock.dimensions.lengthM)throw Error('Geometría fuera del rango visual de este soporte');
 // Preserve orientation and horizontal placement. Only lift when requested
 // minimum clearance cannot otherwise be achieved.
 const low=Math.min(...objectVertices(original).map(p=>p.z));
 const lift=Math.max(0,baseZ+clearanceM-low);
 const panel=validateObject({...original,position:{...original.position,z:original.position.z+lift}});
 const p=(x,y,z)=>Object.fromEntries(['x','y','z'].map(k=>[k,panel.position[k]+x*ux[k]+y*uy[k]+z*normal[k]]));
 const parts=[];
 for(const y of [-W*.28,W*.28]){
  const center=p(0,y,-(H+railHeight)/2);
  const rail=validateObject({...profileBetween(stock,ids[parts.length],p(-L/2,y,-(H+railHeight)/2),p(L/2,y,-(H+railHeight)/2)),position:center,rotation:panel.rotation});
  parts.push(rail);
  for(const x of [-L*.34,L*.34]){
   const top=p(x,y,-H/2-railHeight);
   if(top.z-baseZ<.001)throw Error('El soporte atraviesa el plano de base');
   parts.push(profileBetween(stock,ids[parts.length],{x:top.x,y:top.y,z:baseZ},top));
  }
 }
 return {scene:validateScene({...s,objects:[...s.objects.map(o=>o.id===panelId?panel:o),...parts]}),parts,liftM:lift,technicalApproval:false,warning:'Soporte conceptual: dos largueros y cuatro patas. Sin cálculo de resistencia, anclajes ni uniones.'};
}
