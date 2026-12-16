import {isLandscapeStyle} from './landscape-surfaces.js';
import {isExteriorStyle} from './exterior-surfaces.js';
import {isRoadStyle} from './road-surfaces.js';
import {isFacadeStyle} from './facade-surfaces.js';
import {isProfileStyle} from './profile-surfaces.js';
// ProView P2: strict local library. No network, dependencies, or executable imports.
// The bundled schema is trusted application code, never supplied by a material package.
export const MAX_PACKAGE_BYTES=1024*1024;
export const MAX_LIBRARY_RECORDS=10000;
const own=(o,k)=>Object.hasOwn(o,k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const fail=m=>{throw Error(m)};
const clone=x=>JSON.parse(JSON.stringify(x));
const key=(id,revision)=>id+'@'+revision;
// RFC 8259 grammar, reject duplicate decoded keys and excessive nesting before JSON.parse.
// Only plain JSON text allowed; no permissive comments, trailing commas or nonfinite numbers.
// Separate bounded profiles: importing materials never inherits the larger design allowance.
import {MAX_DESIGN_BYTES,MAX_SCOPED_DESIGN_BYTES} from './design-capacity.js';
import {containerDimensionsValid} from './parametric-container.js';
export {MAX_DESIGN_BYTES,MAX_SCOPED_DESIGN_BYTES};
export function parsePackageJSON(input){return strictJSON(input,MAX_PACKAGE_BYTES,100000,'Paquete supera 1 MiB')}
export function parseDesignJSON(input,{scoped=false}={}){
 return strictJSON(input,scoped?MAX_SCOPED_DESIGN_BYTES:MAX_DESIGN_BYTES,500000,scoped?'Paquete vinculado supera 8 MiB':'Proyecto portátil supera 6 MiB');
}
function strictJSON(input,maxBytes,maxNodes,sizeError){
 let text;
 if(input instanceof Uint8Array){if(input.byteLength>maxBytes)fail(sizeError);text=new TextDecoder('utf-8',{fatal:true}).decode(input)}
 else if(typeof input==='string'){if(input.length>maxBytes||new TextEncoder().encode(input).byteLength>maxBytes)fail(sizeError);text=input}
 else fail('Se requiere JSON UTF-8');
 const token=/(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}\[\]:,])/y;
 let pos=0,nodes=0;
 // Scan strings linearly rather than using a repeated regex over multi-MiB escaped design envelopes.
 function next(){
  while(pos<text.length&&/[ \t\r\n]/.test(text[pos]))pos++;
  if(text[pos]==='"'){
   const start=pos++;
   while(pos<text.length){
    const code=text.charCodeAt(pos++);
    if(code===34){const raw=text.slice(start,pos);JSON.parse(raw);return [raw,raw]}
    if(code<32)fail('Control JSON inválido');
    if(code===92){if(pos>=text.length)fail('Escape JSON incompleto');pos++}
   }
   fail('Cadena JSON incompleta');
  }
  token.lastIndex=pos;const m=token.exec(text);if(!m)fail('JSON inválido en posición '+pos);pos=token.lastIndex;return [m[0],undefined,m[1],m[2],m[3]];
 }
 function value(depth,m=next()){
  if(depth>24||++nodes>maxNodes)fail('JSON demasiado complejo');
  if(m[1])return;
  if(m[2]){if(!Number.isFinite(Number(m[2])))fail('Número no finito');return}
  if(m[3])return;
  if(m[4]==='{'){
   const keys=new Set();let k=next();if(k[4]==='}')return;
   while(true){if(!k[1])fail('Clave JSON inválida');const decoded=JSON.parse(k[1]);if(keys.has(decoded))fail('Clave JSON duplicada: '+decoded);keys.add(decoded);if(next()[4]!==':')fail('Falta dos puntos');value(depth+1);const delimiter=next()[4];if(delimiter==='}')return;if(delimiter!==',')fail('Separador JSON inválido');k=next()}
  }
  if(m[4]==='['){let k=next();if(k[4]===']')return;while(true){value(depth+1,k);const delimiter=next()[4];if(delimiter===']')return;if(delimiter!==',')fail('Separador JSON inválido');k=next()}}
  fail('Valor JSON inválido');
 }
 value(0);if(!/^[ \t\r\n]*$/.test(text.slice(pos)))fail('Contenido extra después del JSON');
 return JSON.parse(text);
}
// Deliberately restricted evaluator for the checked-in v1 schema; NOT a general JSON Schema implementation.
// Compile all branches first, so an unsupported future keyword cannot be ignored in a conditional.
const supported=new Set(['$schema','$id','title','$defs','$ref','type','const','enum','required','properties','additionalProperties','items','minItems','maxItems','minLength','maxLength','pattern','minimum','maximum','exclusiveMinimum','anyOf','allOf','if','then','else','not']);
const types={object:record,array:Array.isArray,string:v=>typeof v==='string',number:v=>typeof v==='number'&&Number.isFinite(v),integer:Number.isSafeInteger,null:v=>v===null};
function compile(root){
 if(!record(root)||root.$id!=='urn:evproview:materials:1')fail('Esquema interno incompatible');
 const seen=new Set();
 function inspect(s){
  if(!record(s)||Object.keys(s).some(k=>!supported.has(k)))fail('Palabra de esquema no soportada');
  if(seen.has(s))return;seen.add(s);
  if(s.type&&!own(types,s.type))fail('Tipo de esquema no soportado');
  if(own(s,'additionalProperties')&&s.additionalProperties!==false)fail('Regla de propiedades no soportada');
  if(s.$ref){const m=/^#\/\$defs\/([a-zA-Z0-9]+)$/.exec(s.$ref);if(!m||!own(root.$defs??{},m[1]))fail('Referencia interna inválida')}
  if(s.pattern)new RegExp(s.pattern,'u');
  for(const key of ['$defs','properties'])for(const child of Object.values(s[key]??{}))inspect(child);
  for(const key of ['items','if','then','else','not'])if(own(s,key))inspect(s[key]);
  for(const key of ['anyOf','allOf'])for(const child of s[key]??[])inspect(child);
 }
 inspect(root);
 function error(s,v,p,depth=0){
  if(depth>64)fail('Esquema interno recursivo');
  const sub=(ss,vv=v,pp=p)=>error(ss,vv,pp,depth+1);
  if(s.$ref){const e=sub(root.$defs[s.$ref.split('/').pop()]);if(e)return e}
  if(s.type&&!types[s.type](v))return p+': tipo '+s.type+' requerido';
  if(own(s,'const')&&v!==s.const)return p+': valor no admitido';
  if(s.enum&&!s.enum.includes(v))return p+': valor no admitido';
  if(record(v)){
   for(const k of s.required??[])if(!own(v,k))return p+'.'+k+': obligatorio';
   for(const [k,x] of Object.entries(v)){if(own(s.properties??{},k)){const e=sub(s.properties[k],x,p+'.'+k);if(e)return e}else if(s.additionalProperties===false)return p+'.'+k+': campo desconocido'}
  }
  if(Array.isArray(v)){
   if(v.length<(s.minItems??0)||v.length>(s.maxItems??Infinity))return p+': cantidad fuera de límite';
   if(s.items)for(let i=0;i<v.length;i++){const e=sub(s.items,v[i],p+'['+i+']');if(e)return e}
  }
  if(typeof v==='string'){
   const length=[...v].length;if(length<(s.minLength??0)||length>(s.maxLength??Infinity)||s.pattern&&!new RegExp(s.pattern,'u').test(v))return p+': texto inválido';
  }
  if(typeof v==='number'&&(!Number.isFinite(v)||v<(s.minimum??-Infinity)||v>(s.maximum??Infinity)||v<=(s.exclusiveMinimum??-Infinity)))return p+': número fuera de rango';
  if(s.anyOf&&!s.anyOf.some(child=>!sub(child)))return p+': valor no admite ninguna alternativa';
  for(const child of s.allOf??[]){const e=sub(child);if(e)return e}
  if(s.if){const branch=sub(s.if)?s.else:s.then;if(branch){const e=sub(branch);if(e)return e}}
  if(s.not&&!sub(s.not))return p+': combinación no permitida';
  return null;
 }
 return (s,v,p='$')=>{const e=error(s,v,p);if(e)fail(e)};
}
// Stable local comparison; not a cryptographic digest or an implementation of RFC 8785.
function canonical(v){if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(record(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';return JSON.stringify(v)}
function semantic(m){
 const d=m.dimensions,w=[];
 for(const v of [m.name,m.source])if(!v.trim())fail(m.id+': texto vacío');
 if(!m.id.startsWith('ev.proview.'))fail(m.id+': namespace requerido ev.proview.');
 if(m.geometry==='hollowRect'&&d.thicknessM*2>=Math.min(d.widthM,d.heightM))fail(m.id+': espesor de perfil inválido');
 if(m.geometry==='sheet'&&d.thicknessM!==undefined&&d.thicknessM>d.heightM)fail(m.id+': espesor de lámina inválido');
 if(m.coverage&&(m.coverage.usableWidthM>d.widthM||m.coverage.usableLengthM>d.lengthM))fail(m.id+': cobertura excede dimensiones');
 if(m.pv){const p=m.pv;
  if(p.vocV!==null&&p.vmpV!==null&&p.vocV<p.vmpV)fail(m.id+': Voc inferior a Vmp');
  if(p.iscA!==null&&p.impA!==null&&p.iscA<p.impA)fail(m.id+': Isc inferior a Imp');
  if(p.vmpV!==null&&p.impA!==null&&Math.abs(p.vmpV*p.impA-p.stcPowerW)/p.stcPowerW>.05)w.push('Pmax difiere más de 5% de Vmp×Imp; revisar ficha');
  if([p.vmpV,p.impA,p.vocV,p.iscA].some(x=>x===null))w.push('Datos eléctricos incompletos');
 }
 const detail=m.appearance.detail;
 if(detail){
  const style=detail.style,pv=style==='pv',opening=style==='door'||style==='window',roof=style==='corrugated';
  if(pv&&m.geometry!=='pvModule'||opening&&(m.category!=='architecture'||m.geometry!=='box'||m.unit!=='ud')||roof&&(m.category!=='roof'||m.geometry!=='sheet'))fail(m.id+': detalle incompatible con material');
  if(['container','fuelContainer'].includes(style)){
   if(m.category!=='architecture'||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='civil'||!(detail.pitchM>=.1&&detail.pitchM<=1)||!(detail.ribHeightM>=.01&&detail.ribHeightM<=.08)||!containerDimensionsValid(d,style)||['frameWidthM','cellRows','cellColumns','frameColor','infillColor'].some(k=>detail[k]!==undefined))fail(m.id+': envolvente de contenedor inválida');
  }
  if(style==='waveRoof'&&(m.category!=='roof'||m.geometry!=='sheet'||!(d.thicknessM>0)||detail.ribHeightM+d.thicknessM>d.heightM))fail(m.id+': teja ondulada inválida');
  if(['inverter','battery','breakerCabinet'].includes(style)&&(m.category!==(style==='battery'?'storage':'electrical')||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='electrical'||Object.keys(detail).some(k=>k!=='style')))fail(m.id+': equipo visual inválido');
  if(isProfileStyle(style)&&(m.category!=='steel'||m.geometry!=='hollowRect'||m.unit!=='m'||m.discipline!=='civil'||Object.keys(detail).some(k=>k!=='style')||!(d.thicknessM>0)))fail(m.id+': sección de acero inválida');
  if(isFacadeStyle(style)&&(m.category!=='architecture'||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='civil'||d.widthM<=.02||Object.keys(detail).some(k=>k!=='style')))fail(m.id+': revestimiento inválido');
  if(isRoadStyle(style)&&(m.category!=='terrain'||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='civil'||Object.keys(detail).some(k=>k!=='style')))fail(m.id+': elemento vial inválido');
  if(isExteriorStyle(style)&&(m.category!=='obstacle'||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='civil'||Object.keys(detail).some(k=>k!=='style')))fail(m.id+': objeto exterior inválido');
  if(isLandscapeStyle(style)&&(!['terrain','obstacle'].includes(m.category)||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='civil'||Object.keys(detail).some(k=>k!=='style')))fail(m.id+': elemento de paisaje inválido');
  if(style==='basePlate'&&(m.category!=='steel'||m.geometry!=='box'||m.unit!=='ud'||m.discipline!=='civil'||Object.keys(detail).some(k=>k!=='style')))fail(m.id+': placa base inválida');
  if(pv||opening){
   if(!(detail.frameWidthM>0)||detail.frameWidthM*2>=Math.min(d.lengthM,pv?d.widthM:d.heightM))fail(m.id+': ancho de marco inválido');
   if(detail.pitchM!==undefined||detail.ribHeightM!==undefined)fail(m.id+': detalle de cubierta no aplicable');
   if(pv&&(!Number.isInteger(detail.cellRows)||!Number.isInteger(detail.cellColumns)||detail.cellRows*detail.cellColumns>256))fail(m.id+': distribución de células inválida');
   if(opening&&(detail.cellRows!==undefined||detail.cellColumns!==undefined))fail(m.id+': células no aplicables');
  }
  if((roof||style==='waveRoof')&&(!(detail.pitchM>0)||!(detail.ribHeightM>0)||detail.ribHeightM>d.heightM||detail.pitchM>d.widthM||d.widthM/detail.pitchM>128||['frameWidthM','cellRows','cellColumns','frameColor','infillColor'].some(k=>detail[k]!==undefined)))fail(m.id+': perfil de cubierta inválido');
 }
 if(m.massKg!=null&&m.densityKgM3!=null)w.push('Contrastar masa y densidad con geometría real');
 if(m.technicalStatus==='illustrative'||m.technicalStatus==='preliminary')w.push('Material sin aprobación técnica');
 return w;
}
export function createMaterialLibrary(schema){
 const trusted=clone(schema),validate=compile(trusted),records=new Map();
 function decode(input){
  const pack=parsePackageJSON(input);validate(trusted,pack);
  if(!pack.title.trim()||!pack.license.trim()||!pack.packageId.startsWith('ev.proview.'))fail('Metadatos del paquete inválidos');
  const ids=new Set(),warnings=new Map();
  for(const m of pack.materials){if(ids.has(m.id))fail('ID duplicado: '+m.id);ids.add(m.id);warnings.set(m.id,semantic(m))}
  return {pack,warnings};
 }
 function plan(input){
  const {pack,warnings}=decode(input),latest=new Map();
  for(const r of records.values())latest.set(r.material.id,Math.max(latest.get(r.material.id)??0,r.material.revision));
  const rows=pack.materials.map(m=>{
   const existing=records.get(key(m.id,m.revision)),same=existing&&canonical(existing.material)===canonical(m)&&existing.license===pack.license;
   const status=existing?(same?'repeated':'conflict'):!latest.has(m.id)?'new':m.revision>latest.get(m.id)?'revision':'historical';
   return {id:m.id,revision:m.revision,name:m.name,status,warnings:warnings.get(m.id)};
  });
  return {pack,rows};
 }
 function draft({id,baseRevision,material,variantId,packageId,title}){
  const base=records.get(key(id,baseRevision));
  if(!base)fail('Revisión de origen inexistente');
  const latest=Math.max(...[...records.values()].filter(r=>r.material.id===id).map(r=>r.material.revision));
  const target=variantId===undefined?id:variantId;
  if(variantId===undefined&&latest!==baseRevision)fail('La revisión de origen ya no es vigente');
  if(variantId!==undefined&&[...records.values()].some(r=>r.material.id===target))fail('ID de variante ya existe');
  if(!record(material))fail('Ficha de material requerida');
  const m={...clone(material),id:target,revision:variantId===undefined?latest+1:1,technicalStatus:'preliminary'};
  const raw=JSON.stringify({format:'ev-proview-materials',schemaVersion:1,packageId,revision:1,title,license:base.license,materials:[m]});
  const {rows}=plan(raw);
  return {raw,rows:clone(rows)};
 }
 return Object.freeze({
  history(id){return clone([...records.values()].filter(r=>r.material.id===id).sort((a,b)=>b.material.revision-a.material.revision))},
  previewNew({material,packageId,title,license}){
   if(!record(material))fail('Ficha de material requerida');
   const m={...clone(material),revision:1,technicalStatus:'preliminary'};
   if([...records.values()].some(r=>r.material.id===m.id))fail('ID de material ya existe');
   const raw=JSON.stringify({format:'ev-proview-materials',schemaVersion:1,packageId,revision:1,title,license,materials:[m]});
   return {raw,rows:clone(plan(raw).rows)};
  },
  saveNew(options){
   const {raw}=this.previewNew(options);
   this.import(raw);
   const m=decode(raw).pack.materials[0];return clone(records.get(key(m.id,1)));
  },
  exportHistory(id,{packageId,title}){
   const rows=[...records.values()].filter(r=>r.material.id===id).sort((a,b)=>a.material.revision-b.material.revision);
   if(!rows.length)fail('Material inexistente');
   // v1 packages allow one revision per ID; preserve every revision in separate valid packages.
   return rows.map(r=>{
    const pack={format:'ev-proview-materials',schemaVersion:1,packageId,revision:r.material.revision,title,license:r.license,materials:[r.material]};
    const raw=JSON.stringify(pack,null,2);decode(raw);return raw;
   });
  },
  previewDraft(options){return draft(options)},
  saveDraft(options){
   const {raw,rows}=draft(options);
   const {pack}=decode(raw),m=pack.materials[0];
   if(!['new','revision'].includes(rows[0].status)||records.size>=MAX_LIBRARY_RECORDS)fail('No se puede guardar la revisión');
   records.set(key(m.id,m.revision),{material:clone(m),license:pack.license,packageId:pack.packageId,packageRevision:pack.revision});
   return clone(records.get(key(m.id,m.revision)));
  },
  preview(input){const {pack,rows}=plan(input);return clone({packageId:pack.packageId,revision:pack.revision,title:pack.title,rows})},
  import(input,selectedIds){
   const {pack,rows}=plan(input);
   if(rows.some(r=>r.status==='conflict'))fail('Paquete contiene revisiones en conflicto; no se importó nada');
   const ids=selectedIds===undefined?rows.map(r=>r.id):selectedIds;
   if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!rows.some(r=>r.id===id)))fail('Selección de importación inválida');
   const chosen=new Set(ids),add=pack.materials.filter(m=>chosen.has(m.id)&&!records.has(key(m.id,m.revision)));
   if(records.size+add.length>MAX_LIBRARY_RECORDS)fail('Límite local de biblioteca');
   // Prepare all values before changing the catalog.
   const pending=add.map(m=>[key(m.id,m.revision),{material:clone(m),license:pack.license,packageId:pack.packageId,packageRevision:pack.revision}]);
   for(const [k,r] of pending)records.set(k,r);
   return {added:pending.length,repeated:rows.filter(r=>chosen.has(r.id)&&r.status==='repeated').length};
  },
  list({allRevisions=false}={}){
   const values=[...records.values()],latest=new Map();
   for(const r of values){const old=latest.get(r.material.id);if(!old||old.material.revision<r.material.revision)latest.set(r.material.id,r)}
   return clone((allRevisions?values:[...latest.values()]).sort((a,b)=>a.material.id.localeCompare(b.material.id)||a.material.revision-b.material.revision));
  },
  get(id,revision){const r=records.get(key(id,revision));return r?clone(r):null},
  export({packageId,revision,title,refs}){
   if(!Array.isArray(refs)||!refs.length||refs.length>500)fail('Selección de exportación inválida');
   const picked=refs.map(r=>records.get(key(r.id,r.revision)));
   if(picked.some(r=>!r)||new Set(picked.map(r=>r.license)).size!==1)fail('Referencias o licencias de exportación incompatibles');
   const pack={format:'ev-proview-materials',schemaVersion:1,packageId,revision,title,license:picked[0].license,materials:picked.map(r=>r.material)};
   const text=JSON.stringify(pack,null,2);decode(text);return text;
  }
 });
}
