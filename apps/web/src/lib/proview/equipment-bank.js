import {validateScene,MAX_OBJECTS} from './geometry.js';
// A bank consists of separately counted equipment instances, not a decorative
// enclosure with hidden quantity. Local X across, local Z up (or Y on floor).
export function buildEquipmentBank(scene,sourceId,material,{rows,columns,gapM,layout},ids){
 const s=validateScene(scene),o=s.objects.find(x=>x.id===sourceId);
 if(!o||o.locked||!['inverter','battery'].includes(material?.appearance?.detail?.style)||o.materialRef.id!==material.id||o.materialRef.revision!==material.revision)throw Error('Selecciona una batería o inversor desbloqueado');
 if(!Number.isSafeInteger(rows)||!Number.isSafeInteger(columns)||rows<1||columns<1||rows*columns<2||rows*columns>100||!Number.isFinite(gapM)||gapM<0||gapM>2||!['wall','floor'].includes(layout))throw Error('Distribución del banco inválida (2–100 unidades)');
 if(!Array.isArray(ids)||ids.length!==rows*columns-1||s.objects.length+ids.length>MAX_OBJECTS)throw Error('Cantidad de piezas inválida');
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,[a,b,c]=['x','y','z'].map(k=>o.rotation[k]*Math.PI/180),ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c);
 const offset=(x,y,z)=>{const y1=y*ca-z*sa,z1=y*sa+z*ca,x2=x*cb+z1*sb,z2=-x*sb+z1*cb;return {x:o.position.x+x2*cc-y1*sc,y:o.position.y+x2*sc+y1*cc,z:o.position.z+z2}};
 const copies=[];let n=0;
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
  if(!row&&!col)continue;
  const x=col*(L+gapM),step=row*((layout==='floor'?W:H)+gapM);
  copies.push({...o,id:ids[n++],position:offset(x,layout==='floor'?step:0,layout==='wall'?step:0)});
 }
 return {scene:validateScene({...s,objects:[...s.objects,...copies]}),ids:[o.id,...ids],technicalApproval:false};
}
