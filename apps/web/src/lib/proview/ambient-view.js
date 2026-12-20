import {objectVertices} from './geometry.js';
// Presentation-only environment; does not modify scene, solar position,
// irradiance, shadow geometry or energy estimates.
export const AMBIENT_MODES=Object.freeze(['normal','sunny','cloudy','rain','night']);
const PRESETS=Object.freeze({
 normal:{background:'#20282d',tint:[1,1,1],emission:0},
 sunny:{background:'#8baec5',tint:[1.12,1.08,.98],emission:0},
 cloudy:{background:'#788891',tint:[.85,.9,.96],emission:0},
 rain:{background:'#485b68',tint:[.65,.72,.82],emission:0},
 night:{background:'#101b2d',tint:[.22,.28,.42],emission:1}
});
export function ambientSettings(mode='normal',lamps=true){
 if(!AMBIENT_MODES.includes(mode)||typeof lamps!=='boolean')throw Error('Ambiente inválido');
 const p=PRESETS[mode];return {mode,background:p.background,tint:[...p.tint],emission:lamps?p.emission:0};
}
export function ambientColor(color,ambient=ambientSettings(),emissive=false){
 const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
 const k=emissive?ambient.emission:0;
 return '#'+rgb.map((x,i)=>Math.round(Math.min(1,Math.max(0,x*ambient.tint[i]*(1-k)+x*k))*255).toString(16).padStart(2,'0')).join('');
}

// Bounded, visual-only local illumination (not a photometric study).
export function streetLampSources(scene,library){
 const out=[];
 for(const o of scene.objects){
  if(library.get(o.materialRef.id,o.materialRef.revision)?.material?.appearance?.detail?.style!=='streetLight')continue;
  const v=objectVertices({...o,form:undefined}),p=v[0],x=v[4],y=v[2],z=v[1];
  const at=k=>p[k]+.812*(x[k]-p[k])+.5*(y[k]-p[k])+.911*(z[k]-p[k]);
  out.push([at('x'),at('y'),at('z'),Math.max(2,o.dimensions.heightM*1.85)]);
  if(out.length===16)break;
 }
 return out;
}
