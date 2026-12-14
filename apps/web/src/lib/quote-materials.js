const disciplines={electrical:'Ingeniería eléctrica',civil:'Ingeniería civil',development:'Desarrollo de ingeniería',shared:'Compartido',unclassified:'Sin clasificar'};

export function civilTakeoffStale(site,row){
 if(typeof row?.civilTakeoffKey!=='string'||!row.civilTakeoffKey)return String(row?.dataStatus||'').startsWith('Desactualizado');
 const c=site?.civilTakeoff;if(!c||typeof c.source!=='string'||!c.source.trim()||site?.disciplineScope?.civil===false)return true;
 const valid=(k,max,integer=false)=>typeof c[k]==='number'&&Number.isFinite(c[k])&&c[k]>=0&&c[k]<=max&&(!integer||Number.isSafeInteger(c[k]));
 const reserve=c.reserve==null?0:valid('reserve',100)?c.reserve:null;if(reserve===null)return true;
 let unit,base;
 if(row.civilTakeoffKey==='profiles'){unit='m';base=valid('profileCount',1000000,true)&&valid('profileLength',1000)?c.profileCount*c.profileLength:null}
 else if(row.civilTakeoffKey==='supports'){unit='ud';base=valid('supportCount',1000000,true)?c.supportCount:null}
 else if(row.civilTakeoffKey==='anchors'){unit='ud';base=valid('supportCount',1000000,true)&&valid('anchorsPerSupport',1000000,true)?c.supportCount*c.anchorsPerSupport:null}
 else if(row.civilTakeoffKey==='concrete'){unit='m³';base=['concreteLength','concreteWidth','concreteDepth'].every((k,i)=>valid(k,[10000,10000,100][i]))&&valid('concreteCount',1000000,true)?c.concreteLength*c.concreteWidth*c.concreteDepth*c.concreteCount:null}
 else return true;
 const raw=base===null?null:base*(1+reserve/100);if(raw===null||!Number.isFinite(raw)||raw>1e9)return true;
 const qty=unit==='ud'?Math.ceil(raw-Number.EPSILON*Math.max(1,raw)*2):Math.ceil(raw*1000-Number.EPSILON*Math.max(1,raw*1000)*2)/1000;
 const matches=(Array.isArray(site.materials)?site.materials:[]).filter(m=>m?.civilTakeoffKey===row.civilTakeoffKey);
 return qty<=0||matches.length!==1||row.unit!==unit||Number(row.qty)!==qty;
}
export function projectMaterialChoices(project){
 const out=[];
 for(const site of Array.isArray(project?.sites)?project.sites:[]){
  for(const [i,row] of (Array.isArray(site?.materials)?site.materials:[]).entries()){
   const name=typeof row?.name==='string'?row.name.trim():'';
   if(!name||row.dataStatus==='Incompatible'||row.dataStatus==='Retirado del diseño')continue;
   const stale=civilTakeoffStale(site,row);
   const qty=row.qty===''||row.qty==null?null:Number(row.qty);
   const quantity=!stale&&Number.isFinite(qty)&&qty>0&&qty<=100000&&Math.round(qty*1000)/1000>0?Math.round(qty*1000)/1000:null;
   const text=[name,row.brand,row.model,row.unit?'('+row.unit+')':''].filter(x=>typeof x==='string'&&x.trim()).join(' · ').slice(0,180);
   out.push({id:JSON.stringify([site.id||'',i,row.id||'']),site:String(site.name||'Instalación'),description:text,quantity,source:[row.proviewKey?'Diseño ProView':row.suggestionKey?'Sugerencia seleccionada':row.catalogId?'Catálogo técnico':'Manual',Object.hasOwn(disciplines,row.discipline)?disciplines[row.discipline]:disciplines.unclassified, stale?'Desactualizado · recalcular':row.dataStatus==='Calculado preliminar'?'Cantidad preliminar · revisar':null].filter(Boolean).join(' · '),quantityNote:stale?'Despiece desactualizado · recalcular':null});
  }
 }
 return out;
}
export function selectedQuoteMaterials(rows,ids,limit){
 const selected=new Set(ids);
 const entries=rows.filter(r=>selected.has(r.id));
 if(!entries.length||entries.length>limit||entries.some(r=>r.quantity==null))throw Error('Selecciona partidas con cantidad válida, sin superar el límite de 60 partidas.');
 return entries.map(r=>({description:r.description,quantity:r.quantity}));
}
