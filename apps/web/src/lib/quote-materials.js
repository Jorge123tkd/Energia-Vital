const disciplines={electrical:'Ingeniería eléctrica',civil:'Ingeniería civil',development:'Desarrollo de ingeniería',shared:'Compartido',unclassified:'Sin clasificar'};
export function projectMaterialChoices(project){
 const out=[];
 for(const site of Array.isArray(project?.sites)?project.sites:[]){
  for(const [i,row] of (Array.isArray(site?.materials)?site.materials:[]).entries()){
   const name=typeof row?.name==='string'?row.name.trim():'';
   if(!name||row.dataStatus==='Incompatible')continue;
   const qty=row.qty===''||row.qty==null?null:Number(row.qty);
   const quantity=Number.isFinite(qty)&&qty>0&&qty<=100000&&Math.round(qty*1000)/1000>0?Math.round(qty*1000)/1000:null;
   const text=[name,row.brand,row.model,row.unit?'('+row.unit+')':''].filter(x=>typeof x==='string'&&x.trim()).join(' · ').slice(0,180);
   out.push({id:JSON.stringify([site.id||'',i,row.id||'']),site:String(site.name||'Instalación'),description:text,quantity,source:[row.suggestionKey?'Sugerencia seleccionada':row.catalogId?'Catálogo técnico':'Manual',Object.hasOwn(disciplines,row.discipline)?disciplines[row.discipline]:disciplines.unclassified, row.dataStatus==='Calculado preliminar'?'Cantidad preliminar · revisar':null].filter(Boolean).join(' · ')});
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
