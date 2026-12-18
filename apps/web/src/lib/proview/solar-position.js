// Approximate solar coordinates (geometric elevation, no atmospheric refraction).
// UTC only; longitude positive east. Not NREL SPA accuracy certification.
const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI,wrap=x=>(x%360+360)%360;
export function solarPosition({utc,latitude,longitude}){
 if(typeof utc!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(utc))throw Error('Fecha UTC explícita requerida');
 const ms=Date.parse(utc);
 if(!Number.isFinite(ms)||new Date(ms).toISOString().replace('.000Z','Z')!==utc||!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw Error('Fecha o coordenadas inválidas');
 const year=new Date(ms).getUTCFullYear();if(year<2000||year>2050)throw Error('Intervalo aproximado: 2000–2050');
 const jd=ms/86400000+2440587.5,t=(jd-2451545)/36525;
 const L=wrap(280.46646+t*(36000.76983+.0003032*t)),M=rad(wrap(357.52911+t*(35999.05029-.0001537*t)));
 const C=(1.914602-t*(.004817+.000014*t))*Math.sin(M)+(.019993-.000101*t)*Math.sin(2*M)+.000289*Math.sin(3*M);
 const omega=rad(125.04-1934.136*t),lambda=rad(L+C-.00569-.00478*Math.sin(omega));
 const eps=rad(23.439291-.0130042*t+.00256*Math.cos(omega));
 const dec=Math.asin(Math.sin(eps)*Math.sin(lambda)),ra=deg(Math.atan2(Math.cos(eps)*Math.sin(lambda),Math.cos(lambda)));
 const gmst=wrap(280.46061837+360.98564736629*(jd-2451545)+.000387933*t*t-t*t*t/38710000);
 const H=rad(wrap(gmst+longitude-ra+180)-180),lat=rad(latitude);
 const east=-Math.cos(dec)*Math.sin(H),north=Math.sin(dec)*Math.cos(lat)-Math.cos(dec)*Math.cos(H)*Math.sin(lat),up=Math.sin(dec)*Math.sin(lat)+Math.cos(dec)*Math.cos(H)*Math.cos(lat);
 const elevationDeg=deg(Math.asin(Math.max(-1,Math.min(1,up))));
 return {azimuthDeg:Math.hypot(east,north)<1e-10?null:wrap(deg(Math.atan2(east,north))),elevationDeg,aboveHorizon:elevationDeg>0,method:'approximate-geometric-utc',technicalApproval:false};
}

// Azimuth clockwise from true north. The design heading runs from +Y towards +X.
export function designAzimuth(azimuth,north){
 if(![azimuth,north].every(n=>Number.isFinite(n)&&n>=0&&n<=360))throw Error('Ángulo solar inválido');
 return wrap(azimuth+north);
}
const iso=ms=>new Date(Math.round(ms/1000)*1000).toISOString().replace('.000Z','Z');
const havana=new Intl.DateTimeFormat('es-CU',{hourCycle:'h23',timeZone:'America/Havana',hour:'2-digit',minute:'2-digit'});
let previousDay;
export function cubaDaylight(date,latitude,longitude,progress){
 if(!(latitude>=19&&latitude<=24&&longitude>=-86&&longitude<=-73))throw Error('Para Cuba indica las coordenadas del lugar. Para otros países usa UTC.');
 if(!Number.isFinite(progress)||progress<0||progress>1)throw Error('Recorrido fuera de rango');
 const key=JSON.stringify([date,latitude,longitude]);
 if(previousDay?.key!==key){
  const start=Date.parse(date+'T05:00:00Z');
  if(!Number.isFinite(start)||iso(start).slice(0,10)!==date)throw Error('Fecha inválida');
  const up=ms=>solarPosition({utc:iso(ms),latitude,longitude}).aboveHorizon;
  // 05:00, 17:00, 04:59 UTC bound both geometric crossings throughout Cuba.
  const noon=start+12*3600000,last=Math.min(start+24*3600000-1000,Date.parse("2050-12-31T23:59:59Z"));
  if(up(start)||!up(noon)||up(last))throw Error('Sin recorrido para esa fecha');
  const crossing=(lo,hi,morning)=>{
   while(hi-lo>1000){const mid=Math.floor((lo+hi)/2000)*1000;if(up(mid)===morning)hi=mid;else lo=mid}
   return morning?hi:lo;
  };
  const rise=crossing(start,noon,true),set=crossing(noon,last,false);
  previousDay={key,rise,set};
 }
 const {rise,set}=previousDay;
 const utc=iso(rise+progress*(set-rise));
 const clock=ms=>havana.format(Math.round(ms/60000)*60000);
 return {utc,local:clock(Date.parse(utc)),sunrise:clock(rise),sunset:clock(set),...solarPosition({utc,latitude,longitude})};
}
