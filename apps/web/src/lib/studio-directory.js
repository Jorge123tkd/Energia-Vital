// Read-only directory. Do not pass this projection to the engineering write API.
export function buildDirectory(snapshot){
 if(snapshot===null)return [];
 if(!snapshot||!Array.isArray(snapshot.companies)||!Array.isArray(snapshot.projects))throw Error('Estructura de expedientes inválida.');
 const rows=[],byId=new Map();
 for(const c of snapshot.companies){
  if(typeof c?.id!=='string'||typeof c.name!=='string'||byId.has(c.id))throw Error('Identidad de expediente inválida o duplicada.');
  const row={id:c.id,name:c.name,type:String(c.type||''),projects:[]};rows.push(row);byId.set(c.id,row);
 }
 for(const p of snapshot.projects){
  if(typeof p?.id!=='string'||typeof p.name!=='string')throw Error('Identidad de proyecto inválida.');
  const row=byId.get(p.companyId);if(row)row.projects.push({id:p.id,name:p.name,status:String(p.status||'')});
 }
 return rows;
}
export function directoryPage(rows,query='',offset=0,limit=50){
 const q=query.trim().toLocaleLowerCase('es');const found=q?rows.filter(r=>[r.id,r.name,r.type].some(v=>v.toLocaleLowerCase('es').includes(q))||r.projects.some(p=>p.name.toLocaleLowerCase('es').includes(q))):rows;
 return {total:found.length,items:found.slice(Math.max(0,offset),Math.max(0,offset)+Math.min(50,Math.max(1,limit)))};
}
