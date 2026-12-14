import {validateLocalScope} from './local-scope.js';
import {proposeInventory} from './inventory-proposal.js';
import {applyScopedEdits} from '../studio-v2-editor.js';
const units={ud:'ud',m:'m',m2:'m²',m3:'m³',kg:'kg'};
// Prepare an additive proposal from validated geometry, never from arbitrary imported rows.
// Existing commercial prices, quantities and manually entered rows are not overwritten.
export function prepareInventoryTransfer({project,scope,scene,library,uuid=()=>crypto.randomUUID(),syncExisting=false}){
 if(typeof syncExisting!=='boolean')throw Error('Modo de sincronización inválido');
 const s=validateLocalScope(scope);
 if(project?.id!==s.project||project.companyId!==s.dossier)throw Error('Proyecto ajeno al contexto');
 const site=project.sites?.find(x=>x.id===s.site);
 if(!site||!Array.isArray(site.materials))throw Error('Inventario de instalación no disponible');
 const proposal=proposeInventory(scene,library),existing=site.materials,byKey=new Map(),ids=new Set(existing.map(r=>r.id));
 for(const row of existing){
  if(typeof row.proviewKey!=='string')continue;
  if(byKey.has(row.proviewKey))throw Error('Referencias ProView duplicadas en inventario');
  byKey.set(row.proviewKey,row);
 }
 const prefix=JSON.stringify([s.site,proposal.sceneId])+':',added=[],changed=[],unchanged=[],removed=[],updates=new Map();
 for(const item of proposal.items){
  const key=prefix+item.key,old=byKey.get(key),m=library.get(item.materialRef.id,item.materialRef.revision).material;
  const unit=units[item.unit];if(!unit||item.quantity>100000)throw Error('Cantidad fuera del alcance comercial');
  if(old){if(Number(old.qty)!==item.quantity||old.unit!==unit||old.name!==item.name||old.dataStatus==='Retirado del diseño'){changed.push({id:old.id,key,name:item.name,previousQty:old.qty,proposedQty:item.quantity,previousUnit:old.unit,proposedUnit:unit});if(syncExisting){if(old.unit!==unit)throw Error('Unidad comercial incompatible: '+item.name+'; revisa la partida antes de sincronizar');updates.set(old.id,{...old,qty:item.quantity,dataStatus:'Calculado preliminar'})}}else unchanged.push(old.id);continue}
  const id=uuid();if(typeof id!=='string'||ids.has(id))throw Error('Identificador duplicado');ids.add(id);
  added.push({id,name:item.name,unit,qty:item.quantity,discipline:m.discipline,dataStatus:'Calculado preliminar',proviewKey:key,proviewMaterialId:item.materialRef.id,proviewMaterialRevision:item.materialRef.revision});
 }
 const desired=new Set(proposal.items.map(i=>prefix+i.key));
 for(const [key,row] of byKey)if(key.startsWith(prefix)&&!desired.has(key)&&row.dataStatus!=='Retirado del diseño'){removed.push({id:row.id,key,name:row.name,previousQty:row.qty});if(syncExisting)updates.set(row.id,{...row,qty:0,dataStatus:'Retirado del diseño'})}
 const change={site:s.site,key:'materials',value:[...existing.map(row=>updates.get(row.id)??row),...added]};
 // Reuse current Studio validation, even though this is only a preview.
 applyScopedEdits(project,[change]);
 return {added,changed,unchanged,removed,change,requiresConfirmation:true,automaticRemoval:false,automaticPriceChange:false};
}
