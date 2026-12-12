import {validateScene} from './geometry.js';
// Resolve exact revisions only. Never silently replace a historical or missing definition.
export function inspectSceneMaterials(scene,library){
 const model=validateScene(scene),groups=new Map(),missing=[],overrides=[];
 for(const o of model.objects){
  const ref=o.materialRef,k=ref.id+'@'+ref.revision,r=library.get(ref.id,ref.revision);
  if(!r){missing.push({objectId:o.id,materialRef:{...ref}});continue}
  const m=r.material,changes=[];
  if(o.geometry!==m.geometry)changes.push('geometry');
  if(o.layer!==m.discipline)changes.push('discipline');
  for(const key of new Set([...Object.keys(o.dimensions),...Object.keys(m.dimensions)]))if(o.dimensions[key]!==m.dimensions[key])changes.push('dimensions.'+key);
  if(changes.length)overrides.push({objectId:o.id,materialRef:{...ref},changes});
  let row=groups.get(k);
  if(!row){row={materialRef:{...ref},name:m.name,unit:m.unit,technicalStatus:m.technicalStatus,count:0,overridden:0,pvNominalW:0};groups.set(k,row)}
  row.count++;if(changes.length)row.overridden++;
  else if(m.pv)row.pvNominalW+=m.pv.stcPowerW;
 }
 return {groups:[...groups.values()],missing,overrides,complete:missing.length===0&&overrides.length===0};
}
