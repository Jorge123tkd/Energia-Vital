import {isProfileStyle,profileArea} from './profile-surfaces.js';
import {validateScene} from './geometry.js';
import {isElectricalLinear} from './spatial-tools.js';
import {isBulkConstruction} from './architecture.js';
export const SCENE_FAMILIES=Object.freeze({terrain:'Terreno',architecture:'Arquitectura',structure:'Estructuras',roof:'Cubiertas',solar:'Fotovoltaica',electrical:'Electricidad',complements:'Complementos',unresolved:'Sin ficha'});
export function materialFamily(m){
 if(!m)return 'unresolved';
 if(['wood','steel','concrete'].includes(m.category))return 'structure';
 if(['electrical','storage','charging'].includes(m.category))return 'electrical';
 if(['terrain','architecture','roof','solar'].includes(m.category))return m.category;
 return 'complements';
}
export function objectFamily(o,library){return materialFamily(library.get(o.materialRef.id,o.materialRef.revision)?.material)}
export function sceneFamilyCounts(scene,library){
 const counts=Object.fromEntries(Object.keys(SCENE_FAMILIES).map(k=>[k,0]));
 for(const o of scene.objects)counts[objectFamily(o,library)]++;
 return counts;
}
// Resolve exact revisions only. Never silently replace a historical or missing definition.
export function inspectSceneMaterials(scene,library){
 const model=validateScene(scene),groups=new Map(),missing=[],overrides=[],cuts=[],bulkPieces=[];
 for(const o of model.objects){
  const ref=o.materialRef,k=ref.id+'@'+ref.revision,r=library.get(ref.id,ref.revision);
  if(!r){missing.push({objectId:o.id,materialRef:{...ref}});continue}
  const m=r.material,changes=[];
  if(o.form)changes.push('forma libre');
  if(o.geometry!==m.geometry)changes.push('geometry');
  if(o.layer!==m.discipline)changes.push('discipline');
  for(const key of new Set([...Object.keys(o.dimensions),...Object.keys(m.dimensions)]))if(o.dimensions[key]!==m.dimensions[key])changes.push('dimensions.'+key);
  // A shorter linear stock piece with unchanged section is a legitimate cut.
  // Other changes still require a reviewed material variant.
  const cut=changes.length===1&&changes[0]==='dimensions.lengthM'&&m.unit==='m'&&['steel','wood'].includes(m.category)&&['box','hollowRect'].includes(m.geometry)&&o.dimensions.lengthM<m.dimensions.lengthM;
  const linear=changes.length===1&&changes[0]==='dimensions.lengthM'&&isElectricalLinear(m)&&o.dimensions.lengthM<m.dimensions.lengthM;
  const bulk=changes.length>0&&isBulkConstruction(m)&&changes.every(k=>['dimensions.lengthM','dimensions.widthM','dimensions.heightM'].includes(k));
  if(bulk)bulkPieces.push({objectId:o.id,materialRef:{...ref},volumeM3:o.dimensions.lengthM*o.dimensions.widthM*o.dimensions.heightM});
  if(cut)cuts.push({objectId:o.id,materialRef:{...ref},lengthM:o.dimensions.lengthM,stockLengthM:m.dimensions.lengthM});
  else if(changes.length&&!bulk&&!linear)overrides.push({objectId:o.id,materialRef:{...ref},changes});
  let row=groups.get(k);
  if(!row){row={materialRef:{...ref},name:m.name,unit:m.unit,technicalStatus:m.technicalStatus,count:0,cutCount:0,installedLengthM:0,overridden:0,pvNominalW:0,nominalLengthM:0,nominalFaceM2:0,nominalVolumeM3:0,knownMassKg:0,unknownMassCount:0,usableCoverageM2:0};groups.set(k,row)}
  row.count++;if(cut)row.cutCount++;
  if(changes.length&&!cut&&!bulk&&!linear)row.overridden++;
  else {
   const d=cut||bulk||linear?o.dimensions:m.dimensions;
   row.installedLengthM+=d.lengthM;
   row.nominalLengthM+=d.lengthM;
   row.nominalFaceM2+=d.lengthM*d.widthM;
   const section=isProfileStyle(m.appearance?.detail?.style)?profileArea(m.appearance.detail.style,d):m.geometry==='hollowRect'?d.widthM*d.heightM-(d.widthM-2*d.thicknessM)*(d.heightM-2*d.thicknessM):d.widthM*d.heightM;
   row.nominalVolumeM3+=section*d.lengthM;
   if(isBulkConstruction(m)&&m.densityKgM3!=null)row.knownMassKg+=section*d.lengthM*m.densityKgM3;else if(m.massKg!=null&&!bulk)row.knownMassKg+=m.massKg*(cut||linear?d.lengthM/m.dimensions.lengthM:1);else row.unknownMassCount++;
   if(m.coverage)row.usableCoverageM2+=m.coverage.usableWidthM*m.coverage.usableLengthM;
   if(m.pv)row.pvNominalW+=m.pv.stcPowerW;
  }
 }
 return {groups:[...groups.values()],missing,overrides,cuts,bulkPieces,complete:missing.length===0&&overrides.length===0,nominalPvW:[...groups.values()].reduce((sum,row)=>sum+row.pvNominalW,0),technicalApproval:false};
}
