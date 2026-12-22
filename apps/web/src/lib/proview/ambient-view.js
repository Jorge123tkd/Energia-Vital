import {isFixture} from './fixtures.js';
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
export const lightSettings=o=>o.visual?.light??{color:'#ffc776',intensity:100};
export const lightRGB=light=>[1,3,5].map(i=>parseInt(light.color.slice(i,i+2),16)*light.intensity/25500);
export const litColor=light=>'#'+lightRGB(light).map(x=>Math.min(255,Math.round(x*255)).toString(16).padStart(2,'0')).join('');
export function streetLampSources(scene,library){return emissionSources(scene,library).map(t=>t.position)}
export function emissionSources(scene,library){
 const out=[];
 for(const o of scene.objects){
  const light=lightSettings(o);if(!light.intensity)continue;
  if(isFixture(o)){
   const p=o.position;out.push({position:[p.x,p.y,p.z,4.2],light});
   if(out.length===16)break;
   continue
  }
  if(library?.get(o.materialRef.id,o.materialRef.revision)?.material?.appearance?.detail?.style!=='streetLight')continue;
  const v=objectVertices({...o,form:undefined}),p=v[0],x=v[4],y=v[2],z=v[1];
  const at=k=>p[k]+.812*(x[k]-p[k])+.5*(y[k]-p[k])+.911*(z[k]-p[k]);
  out.push({position:[at('x'),at('y'),at('z'),Math.max(2,o.dimensions.heightM*1.85)],light});
  if(out.length===16)break;
 }
 return out;
}

// Test in the room's oriented box. A lamp in a neighbouring unit must not activate its windows.
export function litRooms(scene,library){return new Set(roomLights(scene,library).keys())}
export function roomLights(scene,library){
 const bulbs=scene.objects.filter(o=>isFixture(o)&&lightSettings(o).intensity>0).sort((a,b)=>lightSettings(b).intensity-lightSettings(a).intensity);
 const rooms=new Map();
 if(!bulbs.length)return rooms;
 for(const o of scene.objects){
  if(!o.cabin||o.form&&o.form.kind!=='cage')continue;
  const v=objectVertices({...o,form:undefined}),origin=v[0];
  const axes=[4,2,1].map(i=>['x','y','z'].map(k=>v[i][k]-origin[k]));
  const lamp=bulbs.find(({position:p})=>axes.every(axis=>{
   const t=(axis[0]*(p.x-origin.x)+axis[1]*(p.y-origin.y)+axis[2]*(p.z-origin.z))/axis.reduce((n,x)=>n+x*x,0);
   return t>0&&t<1
  }));if(lamp)rooms.set(o.id,lamp.visual?.light??null)
 }
 return rooms
}
