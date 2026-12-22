// Scoped V2 transport: never reads or writes /v1/engineering/manifest.
import {unpack,pack} from './engineering-assets.js';
import {civilTakeoffStale} from './quote-materials.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const rev=x=>typeof x==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const base='/api/studio/v2/engineering/dossiers';
export function dossierPath(dossier,generation){if(!id(dossier)||!id(generation))throw Error('Expediente o generación inválidos');return base+'/'+encodeURIComponent(dossier)+'?generation='+encodeURIComponent(generation)}
export function projectPath(dossier,project,generation){if(!id(project))throw Error('Proyecto inválido');return dossierPath(dossier,generation).replace('?generation=','/projects/'+encodeURIComponent(project)+'?generation=')}
export function validateProject(result,dossier,project,generation){
 const p=result?.project;
 if(!id(dossier)||!id(project)||!id(generation)||result?.generation!==generation||result.dossier!==dossier||!rev(result.revision)||Object.keys(result).sort().join(',')!=='dossier,generation,project,revision'||p?.id!==project||p.companyId!==dossier||!Array.isArray(p.sites)||p.sites.some(s=>!id(s?.id))||new Set(p.sites.map(s=>s.id)).size!==p.sites.length)throw Error('Proyecto V2 inválido');
 attachmentRefs(p);return result;
}
export function prepareProjectWrite(project,dossier,expected,uuid=()=>crypto.randomUUID()){
 if(!id(dossier)||!id(project?.id)||project.companyId!==dossier||!rev(expected)||!Array.isArray(project.sites))throw Error('Proyecto o revisión inválidos');
 attachmentRefs(project);return {expected,revision:uuid(),operationId:uuid(),project:structuredClone(project)};
}
export function indexPath({generation='',after='',q='',dossier='',indexRevision=null}={}){if(generation&&!id(generation)||after&&(!id(after)||!generation)||dossier&&!id(dossier)||q.length>80)throw Error('Consulta inválida');const p=new URLSearchParams({limit:'50'});if(generation)p.set('generation',generation);if(after)p.set('after',after);if(q.trim())p.set('q',q.trim());if(indexRevision!==null){if(!Number.isSafeInteger(indexRevision)||indexRevision<0)throw Error('Revisión de índice inválida');p.set('indexRevision',String(indexRevision))}return base+(dossier?'/'+encodeURIComponent(dossier)+'/projects':'')+'?'+p}
export function validatePage(result,{generation='',projects=false}={}){
 if(!result||!id(result.generation)||(generation&&result.generation!==generation)||!Array.isArray(result.items)||result.items.length>50||new Set(result.items.map(r=>r?.id)).size!==result.items.length||result.items.some(r=>!id(r?.id)||typeof r.name!=='string'||(projects?typeof r.status!=='string':typeof r.type!=='string'||!Number.isInteger(r.projectCount)||r.projectCount<0||![0,1].includes(r.archived)))||(result.next!==null&&(!id(result.next)||result.next!==result.items.at(-1)?.id)))throw Error('Página V2 inválida');
 if(result.indexRevision!==undefined&&(!Number.isSafeInteger(result.indexRevision)||result.indexRevision<0))throw Error('Revisión de índice inválida');
 return result;
}
export function validateDossier(result,dossier,generation){
 const s=result?.snapshot;
 if(result?.generation!==generation||!rev(result.revision)||!s||Object.keys(s).sort().join(',')!=='company,projects'||s.company?.id!==dossier||!Array.isArray(s.projects)||s.projects.length>500||new Set(s.projects.map(p=>p?.id)).size!==s.projects.length||s.projects.some(p=>!id(p?.id)||p.companyId!==dossier||!Array.isArray(p.sites)||new Set(p.sites.map(x=>x?.id)).size!==p.sites.length||p.sites.some(x=>!id(x?.id))))throw Error('Contenido V2 inválido');
 return result;
}
export const fields={work:{label:'Demanda laboral (kW)',min:0,max:1000000},rest:{label:'Demanda fuera de horario (kW)',min:0,max:1000000},hours:{label:'Horas laborales',min:0,max:24},panels:{label:'Cantidad de paneles',min:0,max:1000000,integer:true},watts:{label:'Potencia por panel (W)',min:0,max:10000},inverter:{label:'Potencia de inversores (kW)',min:0,max:1000000},battery:{label:'Capacidad de baterías (kWh)',min:0,max:10000000},sun:{label:'Horas solares pico',min:0,max:24}};
const scopedDocKeys=['Levantamiento técnico','Memoria descriptiva','Ingeniería y protecciones','Cargas prioritarias','Plan de ejecución','Seguridad industrial','Monitorización','Garantías y mantenimiento','Pruebas y entrega','Ampliaciones y límites','Memoria de cálculo'];
// Additional site fields. Structural changes and issued commercial records are separate operations.
const scopedNumbers={start:[0,23],restDay:[0,1000000,true],simStart:[0,23,true],simHours:[1,168],startWeekday:[0,6],pr:[0,100],dod:[0,100],eff:[1,100],chargeEff:[1,100],soc:[0,100],gridLimit:[0,1000000],gridCharge:[0,1000000],outStart:[0,23],outHours:[0,24],generator:[0,1000000],ev:[0,1000000],evStart:[0,23],evHours:[0,24],bpower:[0,1000000,true],bcharge:[0,1000000,true],bdischarge:[0,1000000,true],voltage:[0,100000,true],phases:[1,3],frequency:[0,1000],autonomy:[0,168],designMargin:[0,1000],unitInverter:[0,1000000,true],unitBattery:[0,1000000,true],reserve:[0,100],strings:[0,1000000],mppt:[0,1000000],pvImp:[0,50],pvVmp:[0,150],pvVoc:[0,200],pvIsc:[0,60],pvSeries:[0,100],pvParallel:[0,3000],pvMppt:[0,3000],pvMpptA:[0,500],pvMpptIsc:[0,500],pvMpptMin:[0,2000],pvMpptMax:[0,2000],pvMaxVoc:[0,2000],pvDcMax:[0,5000,true],pvShape:[0.25,12],pvDawn:[0,23],pvDusk:[1,24],pvGmax:[100,1400],pvAmbient:[-30,70],pvNoct:[20,80],pvCold:[-40,50],pvGamma:[-2,0],pvVmpCoeff:[-2,0],pvVocCoeff:[-2,0],pvLoss:[0,100],pvConversion:[0,100],pvCoupled:[0,1],inverterCount:[0,1000000,true],mpptPerInverter:[0,1000000,true],inventoryWork:[0,1000000,true],inventoryRest:[0,1000000,true],genMaxHours:[0,24],genSocStart:[0,100],genSocStop:[0,100],genChargeLimit:[0,1000000]};
// Solo parámetros del formulario de ingeniería. No autorizar el objeto de instalación completo.
const technicalQuantities=[
 'vLN1','vLN2','vLN3','vLL12','vLL23','vLL31','gridVmin','gridVmax','mainBreakerA','mainBreakerV','mainBreakerPoles','mainBreakerKA','earthOhms',
 'roofLength','roofWidth','acDistance','dcDistance','dcPerInverter','optimizerCount','bmsChargeKW','bmsDischargeKW','auxKW','customLoad',
 'hotCell','batteryMinV','batteryMaxV','designDrop','panelLength','panelWidth','panelsPerRow','rowGap','pathway','shortCircuit','reservePanels','reserveProtection','reserveConnectors',
 'genKva','genFuel25','genFuel50','genFuel75','genFuel100','genTank','genAvailableFuel','genFuelIdle','genWarmup','genCooldown','genFuelCost',
 'microCount','microAC','microInputs','microMaxV','microMaxIsc','microMinV','microMpptMax','microIslandKW','mountModuleGap','mountTilt','mountRailsPerRow','mountRailEnd'
];
for(const k of technicalQuantities)scopedNumbers[k]=[0,1e9,true];
for(const k of ['batterySOH','shadeLoss','voltageMargin','genMinLoad','roomHumidity'])scopedNumbers[k]=[0,100,true];
for(const k of ['designPF','genPF'])scopedNumbers[k]=[0,1,true];
scopedNumbers.roomTemperature=[-273.15,1000,true];
const scopedBooleans=['acGroupDispatch','useLoads','loadCalendarMode','evOnRest','autoMaterials','detailedBOM','optimize','genEnabled','genOnlyOutage'];
const scopedEnums={acDemandMode:['Porcentaje','Equipos por tablero'],designLoad:['Toda la demanda','Solo P1 críticas','P1 y P2 esenciales','Potencia personalizada'],restMode:['included','additional'],pvMode:['legacy','advanced','hourly'],genMode:['deficit','schedule'],genTarget:['loads','battery','both']};
const scopedTexts=['location','gridNotes','roof','risks','notes','compatibility','surveyStatus',
 'gridTopology','designSource','inverterModel','inverterTechnology','inverterIsolation','acConnection','batteryConnection','bmsProtocol','anchorPlan','windData','earthDesign','factoryConfirmation','confirmedBy','optimizerMode','microIslandMode','genBrand','genModel','mainBreaker','mainBreakerModel','mainBreakerCondition','earthingType','accessNotes','mountOrientation','mountReview','mountSystem','genFuelMode'];
const technicalMaps=['dataSources','grounding','catalogEnergyRefs'];
const scopedCollections=[...technicalMaps,'pvAssignments','designCircuits','acGroups','auxProtections','previousCatalogOverrides','loads','materials','tasks','budget','outages','scenarios','genIntervals','workDays','pvHourly','pvHourlyTemp','modules','overrides','materialCosts','privateFinance'];
const disciplineSchemas={
 disciplineScope:{electrical:'boolean',civil:'boolean',development:'boolean'},
 civilEngineering:{length:10000,width:10000,height:1000,obstacles:'text',support:'text',anchorage:'text',wind:'text',corrosion:'text',source:'text',review:'review'},
 civilTakeoff:{profileCount:'count',profileLength:1000,supportCount:'count',anchorsPerSupport:'count',concreteLength:10000,concreteWidth:10000,concreteDepth:100,concreteCount:'count',reserve:100,source:'text'},
 developmentEngineering:{requirements:'text',interfaces:'text',logistics:'text',safety:'text',commissioning:'text',responsible:'text',review:'review'}
};
const disciplineReview=['Pendiente','Preliminar','Medido / documentado','Revisado por especialista'];
export const scopedSiteKeys=[...Object.keys(fields),...Object.keys(scopedNumbers),...scopedBooleans,...Object.keys(scopedEnums),...scopedTexts,...scopedCollections,...Object.keys(disciplineSchemas),'images','files'];
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function plainScopedData(value){
 let nodes=0;
 function visit(v,depth=0){
  if(++nodes>30000||depth>12)throw Error('Colección demasiado grande');
  if(v===null||typeof v==='boolean')return;
  if(typeof v==='number'){if(!Number.isFinite(v)||Math.abs(v)>1e12)throw Error('Valor fuera de rango');return}
  if(typeof v==='string'){if(v.length>100000||/^data:/i.test(v))throw Error('Texto o adjunto inválido');return}
  if(Array.isArray(v)){if(v.length>2000)throw Error('Demasiadas filas');for(const z of v)visit(z,depth+1);return}
  if(!record(v))throw Error('Objeto inválido');
  for(const [k,z] of Object.entries(v)){if(['__proto__','prototype','constructor','__evAsset'].includes(k)||k.length>200)throw Error('Clave reservada');visit(z,depth+1)}
 }
 visit(value);if(new TextEncoder().encode(JSON.stringify(value)).length>2*1024*1024)throw Error('Colección superior a 2 MiB');
}
function validateDisciplineRows(before,after){
 const allowed=new Set(['electrical','civil','development','shared','unclassified']),legacy=new Map();
 for(const row of Array.isArray(before)?before:[])if(record(row)&&Object.hasOwn(row,'discipline')&&!allowed.has(row.discipline)){const k=JSON.stringify(row);legacy.set(k,(legacy.get(k)||0)+1)}
 for(const row of after){if(!record(row)||!Object.hasOwn(row,'discipline')||allowed.has(row.discipline))continue;const k=JSON.stringify(row),n=legacy.get(k)||0;if(!n)throw Error('Clasificación de disciplina inválida');legacy.set(k,n-1)}
}
function checkScopedCollection(key,value,previous){
 plainScopedData(value);
 // A legacy binary nested in a collection cannot be silently dropped by a metadata update.
 if(previous!==undefined)plainScopedData(previous);
 if(technicalMaps.includes(key)){
  if(!record(value))throw Error('Ficha de ingeniería inválida');
  for(const [name,row] of Object.entries(value)){
   if(key==='grounding'){
    if(row!==null&&!['string','number'].includes(typeof row))throw Error('Valor de tierra inválido');
    continue;
   }
   if(!record(row))throw Error('Registro técnico inválido');
   if(key==='dataSources'){
    const proof=['Medido','De ficha','Confirmado OEM','Verificado por especialista'];
    if(!['Pendiente','Supuesto preliminar','Calculado preliminar',...proof].includes(row.status)||
       (row.value!==null&&!['string','boolean','number'].includes(typeof row.value))||
       typeof row.source!=='string'||(proof.includes(row.status)&&(!row.source.trim()||row.value==null||row.value==='')))throw Error('Revisa la fuente de '+name);
   }else if(!['Módulo fotovoltaico','Inversor / PCS','Batería / BESS'].includes(name)||typeof row.catalogId!=='string'||!record(row.values))throw Error('Referencia de catálogo inválida');
  }
  return;
 }
 if(['overrides','materialCosts','privateFinance'].includes(key)){
  if(!record(value))throw Error('Mapa inválido');
  if(key==='privateFinance'){for(const k of ['freight','insurance','importDuty','localDelivery','labor','other','contingency','markup'])if(value[k]!=null&&(typeof value[k]!=='number'||value[k]<0))throw Error('Costo privado inválido');if(value.confirmed!==undefined&&typeof value.confirmed!=='boolean')throw Error('Confirmación inválida')}
  if(key==='materialCosts')for(const row of Object.values(value)){if(!record(row)||row.cost!=null&&row.cost!==''&&(!['number','string'].includes(typeof row.cost)||!Number.isFinite(Number(row.cost))||Number(row.cost)<0))throw Error('Costo vinculado inválido')}
  return;
 }
 if(!Array.isArray(value))throw Error('Lista inválida');
 if(key==='workDays'){if(value.length>7||new Set(value).size!==value.length||value.some(n=>!Number.isInteger(n)||n<0||n>6))throw Error('Días inválidos');return}
 if(key==='modules'){if(value.length>20||new Set(value).size!==value.length||value.some(n=>typeof n!=='string'||n.length>100))throw Error('Módulos inválidos');return}
 if(['pvHourly','pvHourlyTemp'].includes(key)){if(value.length>168||value.some(n=>n!==null&&typeof n!=='number'))throw Error('Perfil inválido');return}
 if(value.some(v=>!record(v)))throw Error('Fila inválida');
 if(key==='pvAssignments'){
  for(const row of value)for(const [key,n] of Object.entries(row)){
   if(!['unit','mppt','series','strings','maxA','maxIsc','minV','maxV','maxVoc'].includes(key)||n!==null&&(typeof n!=='number'||n<0))throw Error('Asignación fotovoltaica inválida');
  }
 }
 if(key==='materials')validateDisciplineRows(previous,value);
 const ids=value.filter(v=>v.id!==undefined).map(v=>v.id);if(ids.some(v=>!id(v))||new Set(ids).size!==ids.length)throw Error('Identificador de fila inválido');
 const nonnegative={loads:['kw','qty','sim','start','hours'],materials:['qty','installed','spare','weightKg','cbm'],tasks:['progress','weight'],budget:['qty','cost'],outages:['start','hours'],genIntervals:['start','hours']};
 for(const row of value){for(const k of nonnegative[key]||[]){const v=row[k];if(v==null||v==='')continue;if(!['number','string'].includes(typeof v)||!Number.isFinite(Number(v))||Number(v)<0)throw Error('Cantidad inválida')}
  if(key==='loads'&&(Number(row.sim)>100||Number(row.start)>23||Number(row.hours)>24)||key==='tasks'&&Number(row.progress)>100||key==='outages'&&(Number(row.start)>23||Number(row.hours)>24))throw Error('Rango de fila inválido');
 }
}
function checkedAssetMetadata(value,previous,grants=new Map(),images=false){
 if(!Array.isArray(value)||value.length>512||previous!==undefined&&!Array.isArray(previous))throw Error('Lista de adjuntos inválida');
 validateDisciplineRows(previous,value);
 const available=new Map();
 for(const row of previous||[]){if(!record(row)||!record(row.data)||Object.keys(row.data).length!==1||!hash(row.data.__evAsset))throw Error('Adjunto legado requiere migración');const h=row.data.__evAsset;available.set(h,(available.get(h)||0)+1)}
 for(const [h,n] of grants)available.set(h,(available.get(h)||0)+n);
 const ids=new Set();
 for(const row of value){
  if(!record(row)||!record(row.data)||Object.keys(row.data).length!==1||!hash(row.data.__evAsset)||!(available.get(row.data.__evAsset)>0))throw Error('Solo se admiten referencias existentes de esta instalación');
  available.set(row.data.__evAsset,available.get(row.data.__evAsset)-1);
  const {data,thumbnail,...meta}=row;plainScopedData(meta);
  if(thumbnail!==undefined){if(!images||!record(thumbnail)||Object.keys(thumbnail).length!==1||!hash(thumbnail.__evAsset)||!id(row.assetId))throw Error('Miniatura inválida');const prior=(previous||[]).find(p=>p.assetId===row.assetId&&p.data?.__evAsset===data.__evAsset&&p.thumbnail?.__evAsset===thumbnail.__evAsset);const key='thumbnail:'+thumbnail.__evAsset;if(!prior){if(!(available.get(key)>0))throw Error('Miniatura ajena a la imagen');available.set(key,available.get(key)-1)}}
  if(typeof meta.name!=='string'||!meta.name.trim()||meta.name.length>300||meta.publish!==undefined&&typeof meta.publish!=='boolean')throw Error('Metadatos inválidos');
  if(meta.assetId!==undefined){if(!id(meta.assetId)||ids.has(meta.assetId))throw Error('Identificador de adjunto inválido');ids.add(meta.assetId)}
 }
 if(new TextEncoder().encode(JSON.stringify(value)).length>2*1024*1024)throw Error('Metadatos superiores a 2 MiB');
}
function validateScopedValue(key,value,previous,grants){
 if(key==='images'||key==='files'){checkedAssetMetadata(value,previous,grants,key==='images');return}
 if(Object.hasOwn(fields,key)){const rule=fields[key];if(typeof value!=='number'||!Number.isFinite(value)||value<rule.min||value>rule.max||rule.integer&&!Number.isInteger(value))throw Error('Parámetro técnico inválido');return}
 if(Object.hasOwn(scopedNumbers,key)){const [min,max,nullable]=scopedNumbers[key];if(value===null&&nullable)return;if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||key==='phases'&&!Number.isInteger(value))throw Error('Parámetro técnico inválido');return}
 if(scopedBooleans.includes(key)&&typeof value==='boolean'||Object.hasOwn(scopedEnums,key)&&scopedEnums[key].includes(value)||scopedTexts.includes(key)&&typeof value==='string'&&value.length<=100000&&!/^data:/i.test(value))return;
 if(Object.hasOwn(disciplineSchemas,key)){
  const schema=disciplineSchemas[key];if(!record(value)||Object.keys(value).some(k=>!Object.hasOwn(schema,k)))throw Error('Registro de disciplina inválido');
  for(const [k,v] of Object.entries(value)){
   const rule=schema[k];
   if(typeof rule==='number'){if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)||v<0||v>rule))throw Error('Medida civil inválida')}
   else if(rule==='count'){if(v!==null&&(!Number.isSafeInteger(v)||v<0||v>1000000))throw Error('Cantidad civil inválida')}
   else if(rule==='review'){if(!disciplineReview.includes(v))throw Error('Estado de revisión inválido')}
   else if(rule==='boolean'){if(typeof v!=='boolean')throw Error('Alcance de disciplina inválido')}
   else if(typeof v!=='string'||v.length>10000||/^data:/i.test(v))throw Error('Texto de disciplina inválido');
  }
  if(previous!==undefined&&(!record(previous)||Object.keys(previous).some(k=>!Object.hasOwn(value,k))))throw Error('No se permite eliminar campos de disciplina existentes');
  return;
 }
 if(scopedCollections.includes(key)){checkScopedCollection(key,value,previous);return}
 throw Error('Campo no editable desde este proyecto');
}
// Apply explicit deltas to the original server object, not a normalized legacy snapshot.
export function applyScopedEdits(project,changes,grants=new Map()){
 if(!id(project?.id)||!Array.isArray(project.sites)||!Array.isArray(changes)||!changes.length||changes.length>500)throw Error('Ediciones selectivas inválidas');
 const next=structuredClone(project),seen=new Set();
 for(const c of changes){
  if(!c||typeof c!=='object'||!id(c.site)||typeof c.key!=='string')throw Error('Edición inválida');
  const s=next.sites.find(v=>v.id===c.site);if(!s)throw Error('Instalación no disponible');
  const isDoc=c.key==='docs',key=c.site+':'+c.key+':'+(isDoc?c.document:'');
  if(seen.has(key))throw Error('Edición duplicada');seen.add(key);
  if(isDoc){if(Object.keys(c).sort().join(',')!=='document,key,site,value'||!scopedDocKeys.includes(c.document)||typeof c.value!=='string'||c.value.length>100000||s.docs!=null&&(typeof s.docs!=='object'||Array.isArray(s.docs)))throw Error('Documento técnico inválido');s.docs={...(s.docs||{}),[c.document]:c.value};continue}
  if(Object.keys(c).sort().join(',')!=='key,site,value')throw Error('Edición inválida');
  try{validateScopedValue(c.key,c.value,s[c.key],grants.get(c.site+':'+c.key))}
  catch(error){throw Error(error.message+' · '+c.key.slice(0,64))}
  s[c.key]=structuredClone(c.value);
 }
 return next;
}
// Convert only new inline bytes into scoped references. A supplied hash cannot
// increase its existing multiplicity unless the corresponding bytes were supplied.
export async function prepareScopedAssetEdits(project,changes){
 if(!Array.isArray(changes)||!changes.length||changes.length>500)throw Error('Ediciones selectivas inválidas');
 const packed=structuredClone(changes),assets=new Map(),grants=new Map(),mappings=[];let total=0;
 for(const c of packed){
  if(!c||!id(c.site)||!['images','files'].includes(c.key))continue;
  if(!Array.isArray(c.value)||c.value.length>512)throw Error('Lista de adjuntos inválida');
  const grant=new Map();grants.set(c.site+':'+c.key,grant);
  for(let i=0;i<c.value.length;i++){
   const row=c.value[i];if(!record(row))continue;
   if(c.key==='images'&&typeof row.thumbnail==='string'){
    const raw=row.thumbnail;total+=raw.length;if(raw.length>100000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(raw)||total>48*1024*1024)throw Error('Miniatura JPEG superior al límite o inválida');
    const prepared=await pack({data:raw}),reference=prepared.snapshot.data,h=reference?.__evAsset;if(!hash(h)||prepared.assets.size!==1)throw Error('Miniatura inválida');assets.set(h,raw);const k='thumbnail:'+h;grant.set(k,(grant.get(k)||0)+1);row.thumbnail=reference;mappings.push({site:c.site,key:c.key,index:i,hash:h,field:'thumbnail'});
   }
   if(typeof row.data!=='string')continue;
   const raw=row.data;total+=raw.length;if(total>48*1024*1024)throw Error('Lote superior a 48 MiB codificados; guarda por grupos');
   if(c.key==='images'&&!/^data:image\/(png|jpeg|gif|webp|avif);base64,/i.test(raw))throw Error('Formato de imagen no admitido');
   if(/^data:(?:text\/html|image\/svg\+xml|(?:text|application)\/javascript);/i.test(raw))throw Error('Adjunto activo no admitido');
   const prepared=await pack({data:raw}),reference=prepared.snapshot.data,h=reference?.__evAsset;
   if(!hash(h)||prepared.assets.size!==1)throw Error('Archivo inválido');
   assets.set(h,raw);grant.set(h,(grant.get(h)||0)+1);row.data=reference;mappings.push({site:c.site,key:c.key,index:i,hash:h});
  }
 }
 const result=applyScopedEdits(project,packed,grants);attachmentRefs(result);
 return {project:result,assets,mappings};
}
export function updateSite(snapshot,project,site,key,value){
 const rule=fields[key];if(!rule||!Object.hasOwn(fields,key)||typeof value!=='string'||!value.trim())throw Error('Introduce un valor válido');
 const n=Number(value);if(!Number.isFinite(n)||n<rule.min||n>rule.max||(rule.integer&&!Number.isInteger(n)))throw Error('Valor fuera de rango');
 const copy=structuredClone(snapshot),target=copy.projects.find(p=>p.id===project)?.sites.find(s=>s.id===site);if(!target)throw Error('Instalación no disponible');target[key]=n;return copy;
}
export function attachmentRefs(value){
 const refs=new Set();function visit(v,depth=0){if(depth>20)throw Error('Estructura inválida');if(!v||typeof v!=='object')return;if(Object.hasOwn(v,'__evAsset')){if(Object.keys(v).length!==1||!hash(v.__evAsset))throw Error('Referencia inválida');refs.add(v.__evAsset);if(refs.size>512)throw Error('Demasiados adjuntos');return}for(const child of Object.values(v))visit(child,depth+1)}visit(value);return [...refs];
}
export async function loadAttachment(snapshot,h,request){if(!attachmentRefs(snapshot).includes(h))throw Error('Adjunto ajeno al expediente');return unpack({__evAsset:h},async key=>(await request('/api/studio/v1/engineering/assets/'+key)).data)}
export function prepareWrite(snapshot,expected,uuid=()=>crypto.randomUUID()){
 if(!rev(expected))throw Error('Revisión inválida');
 return {expected,revision:uuid(),operationId:uuid(),snapshot:structuredClone(snapshot)};
}
export function confirmedWrite(receipt,payload){if(receipt?.ok!==true||receipt.revision!==payload.revision||!rev(receipt.currentRevision))throw Error('Guardado no confirmado; conserva el intento');return {revision:receipt.revision,conflict:receipt.currentRevision!==receipt.revision}}

export function mutationPath(dossier,generation){return dossierPath(dossier,generation).replace('?generation=','/mutations?generation=')}
export function prepareMutation({action,expected,original,snapshot},uuid=()=>crypto.randomUUID()){
 if(!['create','update','delete'].includes(action)||(action==='create'?expected!=='':!rev(expected)))throw Error('Operación inválida');
 const before=original?.projects||[],after=snapshot?.projects||[];
 if(action==='create'&&original||action==='delete'&&snapshot!==null||action!=='delete'&&(!snapshot?.company||!id(snapshot.company.id)))throw Error('Expediente inválido');
 const a=new Set(before.map(p=>p.id)),b=new Set(after.map(p=>p.id));
 if(a.size!==before.length||b.size!==after.length||after.length>500||after.some(p=>!id(p.id)||p.companyId!==snapshot.company.id))throw Error('Proyectos inválidos');
 return {action,expected,revision:uuid(),operationId:uuid(),snapshot:snapshot===null?null:structuredClone(snapshot),added:[...b].filter(x=>!a.has(x)),removed:[...a].filter(x=>!b.has(x))};
}
export function newDossier(name,type,uuid=()=>crypto.randomUUID()){
 if(typeof name!=='string'||!name.trim()||name.trim().length>180||!['Residencial','Empresa privada','Empresa estatal'].includes(type))throw Error('Nombre o tipo inválido');
 return {company:{id:uuid(),name:name.trim(),commercial:'',type,category:'',tax:'',address:'',province:'',municipality:'',contact:'',role:'',phone:'',email:'',contacts:[],notes:'',archived:false},projects:[]};
}
export function newScopedProject(dossier,name,uuid=()=>crypto.randomUUID()){
 if(!id(dossier)||typeof name!=='string'||!name.trim()||name.trim().length>180)throw Error('Nombre de proyecto inválido');
 return {id:uuid(),companyId:dossier,name:name.trim(),objective:'',type:'Personalizado',status:'Borrador',parentId:'',version:'Revisión 1',sites:[{id:uuid(),name:'Instalación principal',work:0,rest:0,hours:8,panels:0,watts:600,inverter:0,battery:0,sun:5,loads:[],autoMaterials:false,materials:[],images:[],files:[],budget:[],tasks:[],scenarios:[],docs:{}}],revisions:[]};
}

// Safe technical template, not a commercial clone. Never copy issued offers, approvals,
// documents, contacts, costs, requests, or opaque commercial references.
const technicalKeys=['voltage','phases','frequency','hours','start','simStart','simHours','startWeekday','workDays','restDay','evOnRest','work','rest','restMode','panels','watts','battery','inverter','bpower','bcharge','bdischarge','designLoad','customLoad','sun','pr','dod','eff','chargeEff','soc','gridCharge','gridLimit','outStart','outHours','generator','genEnabled','genMode','genTarget','genMaxHours','genSocStart','genSocStop','genChargeLimit','genOnlyOutage','ev','evStart','evHours','autonomy','designMargin','unitInverter','unitBattery','reserve','optimize','strings','mppt'];
export function copyTechnicalProject(source,dossier,name,alternative=false,uuid=()=>crypto.randomUUID()){
 if(!source||!id(source.id)||!Array.isArray(source.sites)||alternative&&source.companyId!==dossier)throw Error('Proyecto de origen inválido');
 const out=newScopedProject(dossier,name,uuid);out.parentId=alternative?source.id:'';out.version=alternative?'Alternativa técnica':'Revisión 1';
 out.sites=source.sites.map(s=>{
  const site={...structuredClone(out.sites[0]),id:uuid(),name:typeof s.name==='string'?s.name:'Instalación'};
  for(const k of technicalKeys){const v=s[k];if(v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v)||k==='workDays'&&Array.isArray(v)&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=6))site[k]=structuredClone(v)}
  if(Array.isArray(s.modules)&&s.modules.every(x=>typeof x==='string'))site.modules=[...s.modules];
  if(record(s.disciplineScope)){const keys=['electrical','civil','development'];if(keys.every(k=>typeof s.disciplineScope[k]==='boolean'))site.disciplineScope=Object.fromEntries(keys.map(k=>[k,s.disciplineScope[k]]));}
  return site;
 });
 return out;
}
export function copyTechnicalDossier(source,name,type,uuid=()=>crypto.randomUUID()){
 if(!source?.company||!Array.isArray(source.projects))throw Error('Expediente inválido');
 const result=newDossier(name,type,uuid);result.projects=source.projects.map(p=>copyTechnicalProject(p,result.company.id,p.name,false,uuid));
 const map=new Map(source.projects.map((p,i)=>[p.id,result.projects[i].id]));
 source.projects.forEach((p,i)=>{if(p.parentId&&map.has(p.parentId))result.projects[i].parentId=map.get(p.parentId)});
 return result;
}
export function historyPath(dossier,generation,options={}){
 const path=dossier?dossierPath(dossier,generation).replace('?generation=','/history?generation='):base.replace('/dossiers','/retired')+'?generation='+encodeURIComponent(generation);
 if(!id(generation))throw Error('Generación inválida');
 const p=new URLSearchParams();if(options.revision){if(!rev(options.revision)||!dossier)throw Error('Revisión inválida');p.set('revision',options.revision)}
 if(options.after){if(!(dossier?rev(options.after):id(options.after)))throw Error('Cursor inválido');p.set('after',options.after)}
 if(options.indexRevision!==undefined){if(!Number.isSafeInteger(options.indexRevision)||options.indexRevision<0)throw Error('Índice inválido');p.set('indexRevision',String(options.indexRevision))}
 return path+(p.size?'&'+p:'');
}
export function prepareRestore(expected,sourceRevision,added,uuid=()=>crypto.randomUUID()){
 if(!rev(expected)||!rev(sourceRevision)||!Array.isArray(added)||added.length>500||added.some(x=>!id(x))||new Set(added).size!==added.length)throw Error('Restauración inválida');
 return {action:'restore',expected,revision:uuid(),operationId:uuid(),snapshot:null,added:[...added],removed:[],sourceRevision};
}

export function prepareScopedAlternative(original,dossier,project,name,expected,uuid=()=>crypto.randomUUID()){
 if(original?.company?.id!==dossier||!Array.isArray(original.projects)||original.projects.length>=500||!rev(expected))throw Error('Expediente no disponible o límite alcanzado');
 const source=original.projects.find(p=>p.id===project);
 if(!source||source.companyId!==dossier)throw Error('Proyecto de origen no disponible');
 const alternative=copyTechnicalProject(source,dossier,name,true,uuid);
 const snapshot=structuredClone(original);snapshot.projects.push(alternative);
 return {id:alternative.id,payload:prepareMutation({action:'update',expected,original,snapshot},uuid)};
}
export function validateScopedHistory(value,generation){
 if(value?.generation!==generation||!rev(value.currentRevision)||typeof value.deleted!=='boolean'||!Array.isArray(value.items)||value.items.length>50||value.items.some(r=>!rev(r?.revision)||typeof r.expected!=='string'||r.expected&&!rev(r.expected)||!['save','create','update','delete','restore'].includes(r.action))||new Set(value.items.map(r=>r.revision)).size!==value.items.length||value.next!==null&&(!rev(value.next)||value.next!==value.items.at(-1)?.revision))throw Error('Historial inválido');
 return {currentRevision:value.currentRevision,deleted:value.deleted,items:value.items.map(({revision,expected,action})=>({revision,expected,action})),next:value.next};
}
// Uncompressed ZIP with fixed private names and CRC32, bounded to the existing output limit.
export function privateProjectZip(json){
 if(!(json instanceof Uint8Array)||!json.length||json.length>200*1024*1024)throw Error('Copia privada superior al límite ZIP');
 const enc=new TextEncoder(),files=[['LEEME.txt',enc.encode('EV Pro Studio. Copia privada de un proyecto confirmado, incluye datos confidenciales. No entregar a clientes. No es un respaldo de expediente completo ni un formato de restauración aprobado.\n')],['Proyecto_privado.json',json]];
 return privateOutputZip(files);
}
export function privateOutputZip(files){
 const enc=new TextEncoder();
 const parts=[],central=[];let offset=0,centralSize=0;
 const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0});
 for(const [name,bytes] of files){const n=enc.encode(name);let crc=0xffffffff;for(const byte of bytes)crc=(crc>>>8)^table[(crc^byte)&255];crc=(crc^0xffffffff)>>>0;
  const local=new Uint8Array(30+n.length),v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,2048,true);v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,n.length,true);local.set(n,30);
  const c=new Uint8Array(46+n.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,2048,true);w.setUint32(16,crc,true);w.setUint32(20,bytes.length,true);w.setUint32(24,bytes.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);c.set(n,46);parts.push(local,bytes);central.push(c);offset+=local.length+bytes.length;centralSize+=c.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 const result=new Uint8Array(offset+centralSize+22);let pos=0;for(const part of [...parts,...central,end]){result.set(part,pos);pos+=part.length}return result;
}

const privateDisciplineLabels={electrical:'Ingeniería eléctrica',civil:'Ingeniería civil',development:'Desarrollo de ingeniería',shared:'Compartido',unclassified:'Sin clasificar'};
export function privateDisciplineReport(project,revision,filter){
 if(!rev(revision)||!id(project?.id)||!Array.isArray(project.sites)||filter!=='all'&&!Object.hasOwn(privateDisciplineLabels,filter))throw Error('Informe de disciplina inválido');
 const text=v=>typeof v==='string'?v.slice(0,1000):typeof v==='number'&&Number.isFinite(v)?String(v):'';
 const esc=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const csvCell=v=>{let t=text(v);if(/^[\s\u0000-\u001f]*[=+@-]/u.test(t)||/^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
 const heading=['Instalación','Disciplina','Material','Unidad','Cantidad','Estado registrado'];
 const rows=[heading],sections=[];let count=0;
 for(const site of project.sites){
  if(!id(site?.id)||!Array.isArray(site.materials??[]))throw Error('Instalación inválida');
  const lines=[];
  for(const m of site.materials||[]){
   if(!m||typeof m!=='object'||Array.isArray(m))throw Error('Material inválido');
   const key=Object.hasOwn(privateDisciplineLabels,m.discipline)?m.discipline:'unclassified';
   if(filter!=='all'&&filter!==key)continue;
   if(++count>20000)throw Error('Informe superior al límite de 20.000 partidas');
   const qty=(typeof m.qty==='number'||typeof m.qty==='string'&&m.qty.trim()!=='')&&Number.isFinite(Number(m.qty))&&Number(m.qty)>=0?text(m.qty):'Pendiente';
   const row=[text(site.name)||'Instalación',privateDisciplineLabels[key],text(m.name),text(m.unit),qty,civilTakeoffStale(site,m)?'Desactualizado · recalcular':text(m.dataStatus)||'Pendiente'];
   rows.push(row);lines.push('<tr>'+row.slice(1).map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>');
  }
  sections.push('<section><h2>'+esc(site.name||'Instalación')+'</h2><p>'+(site.autoMaterials!==false?'Modo automático: las sugerencias no confirmadas no se incluyen.':'Inventario guardado.')+'</p><table><thead><tr>'+heading.slice(1).map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+lines.join('')+'</tbody></table></section>');
 }
 const warning='COPIA TÉCNICA PRIVADA · NO AUTORIZADA PARA ENTREGA';
 const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe interno por disciplina</title><style>body{font:14px Arial;color:#173840;margin:20px}h1,h2{color:#10343b}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #cad8d6;padding:7px;overflow-wrap:anywhere;text-align:left}th{background:#e5f1ee}thead{display:table-header-group}tr{break-inside:avoid}@page{size:A4;margin:15mm}</style></head><body><h1>Informe interno por disciplina</h1><p><b>'+warning+'</b></p><p>Proyecto: '+esc(project.name)+' · Revisión: '+esc(revision)+' · '+esc(filter==='all'?'Consolidado':privateDisciplineLabels[filter])+'</p><p>Solo partidas guardadas. No incluye sugerencias automáticas sin confirmar, costos, notas ni adjuntos. Las cantidades no constituyen una aprobación técnica.</p>'+sections.join('')+'</body></html>';
 const enc=new TextEncoder(),csv=enc.encode('\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')),htmlBytes=enc.encode(html);
 if(htmlBytes.length+csv.length>30*1024*1024)throw Error('Informe superior a 30 MiB');
 const bytes=privateOutputZip([['index.html',htmlBytes],['materiales.csv',csv],['LEEME.txt',enc.encode(warning+'\nRevisión: '+revision+'\nSolo partidas guardadas; no es una entrega comercial ni respaldo del proyecto.\n')]]);
 return {html,bytes,count};
}

 // Supplier draft generated exclusively from the authenticated, confirmed project.
 // No project notes, costs, contact data, file attachments or automatic suggestions.
export function supplierRequestDraft(project,revision,siteIds){
 if(!rev(revision)||!id(project?.id)||!Array.isArray(project.sites)||!Array.isArray(siteIds)||!siteIds.length||siteIds.length>100||new Set(siteIds).size!==siteIds.length||siteIds.some(x=>!id(x)))throw Error('Selecciona instalaciones válidas');
 const sites=project.sites.filter(s=>siteIds.includes(s.id));if(sites.length!==siteIds.length)throw Error('Instalación fuera del proyecto');
 const text=v=>typeof v==='string'?v.slice(0,500):typeof v==='number'&&Number.isFinite(v)?String(v):'';
 const esc=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const columns=['Instalación','Material','Datos técnicos','Unidad','Cantidad solicitada','Precio EXW','Peso bruto','Volumen embalado'];
 const table=[columns];let count=0;
 const sections=sites.map((s,i)=>{
  const rows=[];
  for(const m of s.materials??[]){
   if(!m||typeof m!=='object'||Array.isArray(m))throw Error('Partida inválida');
   if(m.dataStatus==='Retirado del diseño')continue;
   if(++count>5000)throw Error('Solicitud superior a 5000 partidas');
   const quantity=(typeof m.qty==='number'||typeof m.qty==='string'&&m.qty.trim()!=='')&&Number.isFinite(Number(m.qty))&&Number(m.qty)>0&&!civilTakeoffStale(s,m)?text(m.qty):'Por confirmar';
   const specs=[['Marca',m.brand],['Modelo',m.model],['Potencia',m.power],['Tensión',m.voltage],['Corriente (A)',m.amps],['Polos',m.poles],['Sección (mm²)',m.section]].filter(([,v])=>text(v)).map(([k,v])=>k+': '+text(v)).join(' · ');
   const row=[text(m.name),specs,text(m.unit),quantity,'','',''];table.push(['Instalación '+(i+1),...row]);rows.push('<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>');
  }
  return '<section><h2>Instalación '+(i+1)+'</h2><table><thead><tr>'+['Material','Datos técnicos','Unidad','Cantidad solicitada','Precio EXW','Peso bruto','Volumen embalado'].map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></section>';
 });
 if(!count)throw Error('No hay partidas guardadas para solicitar cotización');
 const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><style>body{font:13px Arial;color:#173840;margin:24px}h1,h2{color:#10343b}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{padding:7px;border:1px solid #b9cbc7;text-align:left;overflow-wrap:anywhere}th{background:#e9f3ef}thead{display:table-header-group}tr{break-inside:avoid}@page{size:A4 landscape;margin:12mm}</style></head><body><h1>Energía Vital · Solicitud preliminar de cotización EXW</h1><p>Indicar precio unitario, marca/modelo ofertado, peso y volumen embalado, disponibilidad, plazo y garantía. Confirmar compatibilidad técnica. No constituye orden de compra.</p><p>'+sites.length+' instalaciones · '+count+' partidas guardadas. Las cantidades pendientes deben verificarse antes de contratar.</p>'+sections.join('')+'</body></html>';
 const enc=new TextEncoder();const xlsx=supplierWorkbook(table),bytes=privateOutputZip([['solicitud.html',enc.encode(html)],['materiales.xlsx',xlsx],['LEEME.txt',enc.encode('Solicitud preliminar de cotización EXW. No constituye una orden de compra. Revisar todos los datos antes de compartir.\n')]]);
 return {count,html,xlsx,bytes};
}

export function annualWorkbook(table){return supplierWorkbook(table,true)}
export function economyWorkbook(table,kind){
 if(!['Inventario','Presupuesto','Tarifas'].includes(kind)||!table.length||table[0].length>20)throw Error('Formato de hoja desconocido.');
 return supplierWorkbook(table,true,kind);
}
function supplierWorkbook(table,annual=false,kind=''){
 const enc=new TextEncoder(),xml=v=>String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 // Inline strings, not formulas: even material names starting with =, + or @ are inert.
 const rows=table.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const ref=String.fromCharCode(65+j)+(i+1);const num=annual?typeof v==='number'&&Number.isFinite(v):i>0&&j===4&&typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v));return num?'<c r="'+ref+'"><v>'+Number(v)+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'}).join('')+'</row>').join('');
 const sheet='<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+(kind?table[0].map((_,j)=>Math.min(55,Math.max(16,...table.slice(0,150).map(r=>String(r[j]??'').length+3)))):annual?[12,32,36,20,22,20,20,22,19,21,26,20,20,22,25,33]:[22,35,52,12,22,18,18,22]).map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows+'</sheetData><autoFilter ref="A1:'+String.fromCharCode(64+table[0].length)+''+table.length+'"/></worksheet>';
 const entries={
 '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+(kind||(annual?'Cierre USD':'Solicitud EXW'))+'"  sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':sheet};
 return privateOutputZip(Object.entries(entries).map(([name,value])=>[name,enc.encode(value)]));
}

// A dossier request is independent of the currently open engineering project.
// Keys include the project because installation IDs can be repeated in different projects.
export function dossierOutput(snapshot,selected,{kind,code='RFQ',recipient='',group=false}){
 if(!['rfq','summary'].includes(kind)||!Array.isArray(selected)||new Set(selected).size!==selected.length||!selected.length)throw Error('Selecciona al menos una instalación.');
 if(!/^[a-zA-Z0-9_-]{1,35}$/.test(code))throw Error('Usa un código de 1 a 35 letras, cifras, guiones o guiones bajos.');
 const value=v=>typeof v==='string'?v.trim():typeof v==='number'&&Number.isFinite(v)?String(v):'';
 const esc=v=>value(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const c=snapshot.company,all=snapshot.projects,chosen=new Set(selected);
 const groups=all.map(p=>({p,sites:p.sites.filter(t=>chosen.has(p.id+'|'+t.id))})).filter(x=>x.sites.length);
 const sites=groups.flatMap(x=>x.sites);
 if(sites.length!==selected.length)throw Error('La selección cambió. Reabre el expediente.');
 const enc=new TextEncoder(),zip=files=>privateOutputZip(files.map(([n,v])=>[n,typeof v==='string'?enc.encode(v):v]));
 const table=rows=>'<table>'+rows.map((r,i)=>'<tr>'+r.map(x=>i?'<td>'+esc(x)+'</td>':'<th>'+esc(x)+'</th>').join('')+'</tr>').join('')+'</table>';
 const doc=(title,body)=>'<!doctype html><html lang="es"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>body{font:14px/1.5 Arial;color:#14383e;margin:24px}small{letter-spacing:2px;color:#066354}table{width:100%;border-collapse:collapse}td,th{border:1px solid #bed7d4;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#e6f5f1}tr{break-inside:avoid}@page{size:A4 landscape;margin:12mm}</style></head><body><small>BONAIRE · ENERGÍA VITAL</small><h1>'+esc(title)+'</h1>'+body+'</body></html>';
 if(kind==='summary'){
  const matrix=[['Proyecto','Estado','Viabilidad','Instalaciones','Paneles','Potencia FV (kWp)']],files=[];
  for(const {p,sites:subset} of groups){
   const number=n=>Number.isFinite(Number(n))&&Number(n)>=0?Number(n):0;
   const detail=[['Instalación','Paneles','W por panel','Batería (kWh)','Inversor (kW)'],...subset.map(t=>[t.name,t.panels,t.watts,t.battery,t.inverter])];
   matrix.push([p.name,p.status,p.viability?.status||'Sin evaluar',subset.length,subset.reduce((a,t)=>a+number(t.panels),0),+(subset.reduce((a,t)=>a+number(t.panels)*number(t.watts),0)/1000).toFixed(3)]);
   files.push(['proyecto-'+(files.length+1)+'.html',doc(p.name,table(detail))]);
  }
  const html=doc('Resumen integral · '+value(c.name),'<p>Proyectos seleccionados · '+groups.length+'</p>'+table(matrix)+'<p>Las alternativas son independientes. Revisa las magnitudes antes de presentar.</p>');
  return {html,bytes:zip([['resumen.html',html],...files]),count:groups.length,missing:0};
 }
 const privateWords=[...new Set([c.name,c.commercial,c.tax,c.contact,c.phone,c.address,c.email,...(c.contacts||[]).flatMap(x=>[x.name,x.phone,x.email,x.contact,x.value]),...all.flatMap(p=>[p.name,p.objective,...p.sites.flatMap(t=>[t.name,t.location])])].map(value).filter(x=>x.length>=4))];
 const mask=t=>t.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[reservado]').replace(/(?:\+?53[ -]?)?\b\d{8}\b/g,'[reservado]');
 const tokens=privateWords.sort((a,b)=>b.length-a.length);
 if(tokens.join('').length>40000)throw Error('Hay demasiados nombres privados para preparar esta solicitud. Divide el expediente.');
 const secrets=tokens.length?new RegExp(tokens.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'gi'):null;
 const clean=v=>{const t=mask(value(v).slice(0,400));return secrets?t.replace(secrets,'[reservado]'):t};
 const rows=[],index=new Map(),lots=[];let n=0;
 for(const [i,t] of sites.entries()){
  let count=0;
  for(const m of t.materials||[]){
   if(!m||m.dataStatus==='Retirado del diseño')continue;
   if(++n>5000)throw Error('La solicitud supera 5000 partidas. Selecciona menos instalaciones.');
   const label=clean(m.name),unit=clean(m.unit);
   const specs=[['Marca',m.brand],['Modelo',m.model],['Potencia',m.power],['Tensión',m.voltage],['Corriente',m.amps],['Polos',m.poles],['Sección',m.section]].filter(([,v])=>value(v)).map(([k,v])=>k+' · '+clean(v)).join(' / ');
   const qty=Number(m.qty);
   const valid=['string','number'].includes(typeof m.qty)&&Number.isFinite(qty)&&qty>0&&qty<=1e9&&Math.abs(qty*1e6-Math.round(qty*1e6))<1e-4&&!civilTakeoffStale(t,m);
   const k=JSON.stringify([m.name,m.unit,m.brand,m.model,m.power,m.voltage,m.amps,m.poles,m.section,m.family,m.specification,m.note,m.materialRef]);
   const prior=group&&valid&&label&&unit&&index.get(k);
   if(prior){
    const sum=Math.round(Number(prior[4])*1e6)+Math.round(qty*1e6);
    if(!Number.isSafeInteger(sum))throw Error('Cantidad acumulada demasiado grande.');
    prior[4]=String(sum/1e6);
   }else{
    const row=[group?'Conjunto':'Lote '+(i+1),label||'Por identificar',specs,unit,valid?String(qty):'Por confirmar','','',''];
    rows.push(row);if(group&&valid)index.set(k,row);
   }
   count++;
  }
  if(!count)lots.push(i+1);
 }
 if(!rows.length)throw Error('Las instalaciones seleccionadas aún no tienen materiales guardados.');
 const matrix=[['Lote','Material','Datos técnicos','Unidad','Cantidad solicitada','Precio EXW','Peso bruto','Volumen embalado'],...rows];
 const html=doc('Solicitud de cotización · '+clean(code),'<p>'+esc(clean(recipient))+' · '+groups.length+' proyectos · '+sites.length+' instalaciones</p>'+table(matrix)+'<p>Completar EXW, peso y volumen embalado. Esta solicitud no es una orden de compra.</p>');
 const xlsx=supplierWorkbook(matrix);
 return {html,xlsx,bytes:zip([['solicitud.html',html],['materiales.xlsx',xlsx]]),count:rows.length,missing:lots.length};
}
export function dossierBackupZip(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>200*1024*1024)throw Error('El respaldo supera 200 MiB.');
 return privateOutputZip([['expediente-privado.json',bytes]]);
}
