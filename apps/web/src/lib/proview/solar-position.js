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
