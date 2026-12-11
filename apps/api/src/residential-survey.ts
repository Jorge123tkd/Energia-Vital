export type SurveyLine={name:string;kind:'material'|'labor';unit:string;required_milli:number;client_milli:number;warehouse_milli:number;sale_cents:number|null;warehouse_item_id?:string};
export type Survey={mode:'installation'|'partial'|'turnkey';site:string;notes:string;lines:SurveyLine[]};
const units=['unit','m','m2','kg','set','hour','visit','trip','service'];
const qty=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=100000000;
const cents=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=99999999999;
const isObj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function validateSurvey(input:unknown):Survey|null{
 if(!isObj(input)||Object.keys(input).sort().join(',')!=='lines,mode,notes,site'||!['installation','partial','turnkey'].includes(String(input.mode))||typeof input.site!=='string'||input.site.trim().length<3||input.site.length>240||typeof input.notes!=='string'||input.notes.length>1200||!Array.isArray(input.lines)||input.lines.length<1||input.lines.length>30)return null;
 const lines:SurveyLine[]=[];
 for(const r of input.lines){
  if(!isObj(r)||!['client_milli,kind,name,required_milli,sale_cents,unit,warehouse_item_id,warehouse_milli','client_milli,kind,name,required_milli,sale_cents,unit,warehouse_milli'].includes(Object.keys(r).sort().join(','))||typeof r.name!=='string'||r.name.trim().length<3||r.name.length>130||!['material','labor'].includes(String(r.kind))||typeof r.unit!=='string'||!units.includes(r.unit)||!qty(r.required_milli)||r.required_milli===0||!qty(r.client_milli)||!qty(r.warehouse_milli)||r.client_milli+r.warehouse_milli>r.required_milli||!(r.sale_cents===null||cents(r.sale_cents)))return null;
  if(r.warehouse_item_id!==undefined&&(r.kind!=='material'||typeof r.warehouse_item_id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(r.warehouse_item_id)||r.required_milli===r.client_milli))return null;
  if(r.kind==='labor'&&(r.client_milli!==0||r.warehouse_milli!==0))return null;
  if(r.kind==='material'&&((input.mode==='installation'&&r.client_milli!==r.required_milli)||(input.mode==='turnkey'&&r.client_milli!==0)))return null;
  if(['unit','set','visit','trip','service'].includes(r.unit)&&[r.required_milli,r.client_milli,r.warehouse_milli].some(n=>n%1000!==0))return null;
  lines.push({...r,name:r.name.trim()} as SurveyLine);
 }
 return {mode:input.mode as Survey['mode'],site:input.site.trim(),notes:input.notes.trim(),lines};
}
export function surveyQuote(s:Survey,revision:number){
 const items:{description:string;quantity:number;unit_price_usd_cents:number}[]=[];
 const missing:string[]=[],provided:string[]=[],planning:string[]=[];
 for(const l of s.lines){
  const billed=l.required_milli-l.client_milli;
  if(l.client_milli)provided.push(l.name+': '+l.client_milli/1000+' '+l.unit);
  if(l.kind==='material'&&billed)planning.push(l.name+': almacén previsto '+l.warehouse_milli/1000+'; proveedor '+(billed-l.warehouse_milli)/1000+' '+l.unit);
  if(billed){if(l.sale_cents===null)missing.push(l.name);else items.push({description:(l.name+' ('+l.unit+')').slice(0,180),quantity:billed/1000,unit_price_usd_cents:l.sale_cents});}
 }
 const stockNotes='Aportado por cliente: '+(provided.join('; ')||'Nada registrado')+'. Suministro de Bonaire según partidas cotizadas; disponibilidad por confirmar.';
 const planningNotes='Plan interno: '+(planning.join('; ')||'No aplica')+'. Sin reserva de almacén.';
 return {revision,items,missing,stockNotes,planningNotes,canImport:missing.length===0&&items.length>0&&stockNotes.length<=600};
}

/** Readiness classification only: the survey is not a physical inventory ledger. */
export function surveyMaterialPlan(s:Survey){
 const lines=s.lines.filter(l=>l.kind==='material').map(l=>({
  name:l.name,unit:l.unit,required_milli:l.required_milli,client_milli:l.client_milli,
  warehouse_milli:l.warehouse_milli,supplier_milli:l.required_milli-l.client_milli-l.warehouse_milli,
  ...(l.warehouse_item_id?{warehouse_item_id:l.warehouse_item_id}:{}),
  supply_milli:l.required_milli-l.client_milli
 }));
 return {mode:s.mode,lines,material_mode:lines.some(l=>l.supply_milli>0)?'warehouse':'customer_only'};
}

/** Match approved quantities by real inventory IDs, never by description or published catalog stock. */
export function checkSurveyCoverage(plan:ReturnType<typeof surveyMaterialPlan>,rows:{item_id:string;unit:string;required_milli:number;uncovered_milli:number}[],truncated=false){
 const issues:string[]=[],expected=new Map<string,{unit:string;qty:number}>();
 if(truncated)issues.push('Listado de necesidades incompleto.');
 for(const l of plan.lines){
  if(!l.supply_milli)continue;
  if(!l.warehouse_item_id){issues.push(l.name+': identifica el artículo de almacén en el levantamiento.');continue;}
  const previous=expected.get(l.warehouse_item_id);
  if(previous&&previous.unit!==l.unit){issues.push(l.name+': unidad incompatible.');continue;}
  expected.set(l.warehouse_item_id,{unit:l.unit,qty:(previous?.qty||0)+l.supply_milli});
 }
 const seen=new Set<string>();
 for(const r of rows){
  const e=expected.get(r.item_id);
  if(seen.has(r.item_id)||!e||e.unit!==r.unit||e.qty!==r.required_milli)issues.push(r.item_id+': necesidad aprobada no coincide con el levantamiento.');
  else if(r.uncovered_milli!==0)issues.push(r.item_id+': materiales sin cobertura.');
  seen.add(r.item_id);
 }
 for(const [id] of expected)if(!seen.has(id))issues.push(id+': falta registrar necesidad aprobada.');
 return {ready:issues.length===0,issues,expectedCount:expected.size};
}
