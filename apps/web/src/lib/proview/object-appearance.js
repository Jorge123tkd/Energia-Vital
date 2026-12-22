import {isLandscapeStyle,validLandscapeOptions} from './landscape-surfaces.js';
import {isExteriorStyle} from './exterior-surfaces.js';
import {isRoadStyle,validRoadOptions} from './road-surfaces.js';
import {FACADE_PATTERNS,isFacadeStyle} from './facade-surfaces.js';
// Cosmetic overrides local to a scene object; not engineering material data.
// Closed keys and enumerations keep persisted objects bounded and deterministic.
export const PARTS=Object.freeze(['body','roof','doors','frame','hardware','dispenser','cells','backsheet','infill']);
export const FINISHES=Object.freeze({original:null,steel:'#87949d',aluminum:'#c1cbd0',wood:'#ad8155',concrete:'#a6a6a0',glass:'#426c80',paint:'#607c8b'});
export const PART_LABELS=Object.freeze({body:'Cuerpo',roof:'Techo',doors:'Puertas',frame:'Marco y postes',hardware:'Herrajes',dispenser:'Dispensador',cells:'Células',backsheet:'Cara posterior',infill:'Relleno'});
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
export function validateObjectAppearance(value){
 if(!record(value)||Object.keys(value).some(k=>!['parts','finish','pump','breakers','roofWave','facade','road','landscape','light'].includes(k)))throw Error('Apariencia visual inválida');
 const out={};
 if(value.light!==undefined){
  const l=value.light;
  if(!record(l)||Object.keys(l).sort().join()!=='color,intensity'||typeof l.color!=='string'||!/^#[0-9a-f]{6}$/i.test(l.color)||!Number.isInteger(l.intensity)||l.intensity<0||l.intensity>200)throw Error('Luz inválida');
  out.light={color:l.color.toLowerCase(),intensity:l.intensity};
 }
 if(value.finish!==undefined){if(typeof value.finish!=='string'||!Object.hasOwn(FINISHES,value.finish))throw Error('Acabado inválido');if(value.finish!=='original')out.finish=value.finish}
 if(value.parts!==undefined){
  if(!record(value.parts)||Object.keys(value.parts).some(k=>!PARTS.includes(k)))throw Error('Parte visual inválida');
  const parts={};for(const k of PARTS)if(Object.hasOwn(value.parts,k)){const c=value.parts[k];if(typeof c!=='string'||!/^#[0-9a-f]{6}$/i.test(c))throw Error('Color de parte inválido');parts[k]=c.toLowerCase()}
  if(Object.keys(parts).length)out.parts=parts;
 }
 if(value.pump!==undefined){
  const p=value.pump;
  if(!record(p)||Object.keys(p).some(k=>!['face','offset','openingM'].includes(k))||!['front','left','right'].includes(p.face)||!Number.isFinite(p.offset)||p.offset<0||p.offset>1||!Number.isFinite(p.openingM)||p.openingM<1||p.openingM>2.4)throw Error('Posición de dispensador inválida');
  out.pump={face:p.face,offset:p.offset,openingM:p.openingM};
 }
 if(value.landscape!==undefined){
  const v=value.landscape;
  if(!record(v)||Object.keys(v).some(k=>!['density','seed'].includes(k))||!validLandscapeOptions(v))throw Error('Configuración de paisaje inválida');
  out.landscape={density:v.density,seed:v.seed};
 }
 if(value.road!==undefined){
  const v=value.road,keys=['lanes','divider','edges','curbM','lineM','dashM','gapM','stalls','arrows'];
  if(!record(v)||Object.keys(v).some(k=>!keys.includes(k))||!validRoadOptions(v))throw Error('Configuración vial inválida');
  out.road=Object.fromEntries(keys.map(k=>[k,v[k]]));
 }
 if(value.facade!==undefined){
  const f=value.facade;
  if(!record(f)||Object.keys(f).some(k=>!['pattern','pitchXM','pitchZM','gapM','depthM'].includes(k))||!FACADE_PATTERNS.includes(f.pattern)||![f.pitchXM,f.pitchZM,f.gapM,f.depthM].every(Number.isFinite)||f.pitchXM<.03||f.pitchXM>10||f.pitchZM<.03||f.pitchZM>10||f.gapM<0||f.gapM>=Math.min(f.pitchXM,f.pitchZM)||f.depthM<.001||f.depthM>1)throw Error('Patrón de fachada inválido');
  out.facade={pattern:f.pattern,pitchXM:f.pitchXM,pitchZM:f.pitchZM,gapM:f.gapM,depthM:f.depthM};
 }
 if(value.roofWave!==undefined){
  const w=value.roofWave;
  if(!record(w)||Object.keys(w).some(k=>!['pitchM','ribHeightM'].includes(k))||!Number.isFinite(w.pitchM)||w.pitchM<.01||w.pitchM>5||!Number.isFinite(w.ribHeightM)||w.ribHeightM<.001||w.ribHeightM>1)throw Error('Dimensiones de onda inválidas');
  out.roofWave={pitchM:w.pitchM,ribHeightM:w.ribHeightM};
 }
 if(value.breakers!==undefined){
  const b=value.breakers;
  if(!record(b)||Object.keys(b).some(k=>!['rows','perRow','count'].includes(k))||![b.rows,b.perRow,b.count].every(Number.isSafeInteger)||b.rows<1||b.rows>8||b.perRow<1||b.perRow>18||b.count<1||b.count>b.rows*b.perRow)throw Error('Distribución de breakers inválida');
  out.breakers={rows:b.rows,perRow:b.perRow,count:b.count};
 }
 return out;
}
export function appearanceParts(o,m){
 const style=m?.appearance?.detail?.style;
 if(style==='container'||style==='fuelContainer')return ['body','roof','doors','frame','hardware',...(style==='fuelContainer'?['dispenser']:[])];
 if(['inverter','battery','breakerCabinet'].includes(style))return ['body','frame','infill','hardware'];
 if(isLandscapeStyle(style))return ['treeBroadleaf','treePalm'].includes(style)?['body','frame']:style==='grassPatch'?['body','infill']:style==='planter'?['body','infill','hardware']:['body'];
 if(isExteriorStyle(style))return style.startsWith('vehicle')?['body','infill','hardware','roof','frame']:style==='outdoorBench'?['body','frame']:['body','frame','roof'];
 if(isRoadStyle(style))return ['body','infill','frame'];
 if(isFacadeStyle(style))return ['body','infill'];
 if(style==='waveRoof')return ['body','roof'];
 if(style==='basePlate')return ['body','hardware'];
 if(o.geometry==='pvModule')return ['frame','cells','backsheet'];
 if(['door','window'].includes(style))return ['frame','infill'];
 return ['body'];
}
export function finishColor(o){return FINISHES[o.visual?.finish]??o.color}
export function partColor(o,part,fallback){return o.visual?.parts?.[part]??fallback}
