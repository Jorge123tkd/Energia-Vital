import {validateScene} from './geometry.js';
import {inspectSceneMaterials} from './scene-materials.js';
// Neutral proposal contract. Not a Studio write or a commercial approval.
export function proposeInventory(scene,library){
 const s=validateScene(scene),report=inspectSceneMaterials(s,library);
 if(!report.complete)throw Error('Resolver fichas ausentes y modificaciones antes de transferir cantidades');
 const items=report.groups.map(g=>{
  const ref=g.materialRef,m=library.get(ref.id,ref.revision).material;
  const quantities={ud:g.count,m:g.nominalLengthM,m2:m.coverage?g.usableCoverageM2:g.nominalFaceM2,m3:g.nominalVolumeM3,kg:g.unknownMassCount?null:g.knownMassKg};
  const quantity=quantities[m.unit];
  if(typeof quantity!=='number'||!Number.isFinite(quantity)||quantity<=0)throw Error('Cantidad no verificable: '+m.name);
  return {key:s.id+'@'+ref.id+'@'+ref.revision+'@'+m.unit,materialRef:ref,name:m.name,unit:m.unit,quantity,technicalStatus:m.technicalStatus};
 }).sort((a,b)=>a.key.localeCompare(b.key));
 return {format:'ev-proview-inventory-proposal',schemaVersion:1,sceneId:s.id,items,technicalApproval:false};
}
export function compareInventoryProposals(previous,next){
 if(previous?.format!==next?.format||previous?.sceneId!==next?.sceneId||previous?.schemaVersion!==1||next?.schemaVersion!==1)throw Error('Propuestas incompatibles');
 const index=p=>{if(!Array.isArray(p.items)||p.items.length>10000)throw Error('Partidas inválidas');const out=new Map();for(const item of p.items){if(typeof item.key!=='string'||out.has(item.key)||!Number.isFinite(item.quantity)||item.quantity<=0)throw Error('Partida inválida');out.set(item.key,item)}return out};
 const a=index(previous),b=index(next),added=[],changed=[],unchanged=[],removed=[];
 for(const [key,item] of b){const old=a.get(key);if(!old)added.push(item);else if(old.quantity!==item.quantity||old.unit!==item.unit||old.name!==item.name)changed.push({before:old,after:item});else unchanged.push(item)}
 for(const [key,item] of a)if(!b.has(key))removed.push(item);
 return {added,changed,unchanged,removed,requiresConfirmation:true};
}
