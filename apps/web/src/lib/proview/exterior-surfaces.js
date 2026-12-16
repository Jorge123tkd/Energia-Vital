// Original low-poly exterior objects. Local X = forward; Z = up.
// Geometry is contained in the editable envelope. No branded vehicle data,
// optical simulation, collision physics or structural approval.
export const EXTERIOR_STYLES=Object.freeze(['vehicleCar','vehicleSuv','vehicleMotorcycle','vehicleTruck','streetLight','outdoorBench','bollard']);
export const isExteriorStyle=s=>EXTERIOR_STYLES.includes(s);
export function exteriorSurfaces(o,style,world,color,parts={}){
 if(!isExteriorStyle(style))return null;
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,out=[],body=parts.body??color,glass=parts.infill??'#314957',metal=parts.frame??'#87959d',rubber=parts.hardware??'#25292c',lamp=parts.roof??'#f2edcc';
 const add=(p,c)=>out.push({polygon:p.map(world),color:c});
 // Coordinates normalized to the editable envelope [−.5,.5] on each axis.
 const scale=([x,y,z])=>[x*L,y*W,z*H],face=(p,c)=>add(p.map(scale),c);
 const box=(x0,x1,y0,y1,z0,z1,c)=>{const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])face(ids.map(i=>v[i]),c)};
 // Wheel cylinders use a physical radius limited by length and height.
 function wheel(x,y,z,r,halfWidth){
  const n=12,ring=Array.from({length:n},(_,i)=>[x+r/L*Math.cos(i*2*Math.PI/n),z+r/H*Math.sin(i*2*Math.PI/n)]);
  const p=(a,i)=>[ring[i][0],a,ring[i][1]],lo=y-halfWidth,hi=y+halfWidth;
  face(ring.map((_,i)=>p(lo,i)),rubber);face(ring.map((_,i)=>p(hi,n-1-i)),rubber);
  for(let i=0;i<n;i++){const j=(i+1)%n;face([p(lo,i),p(hi,i),p(hi,j),p(lo,j)],rubber)}
 }
 function cabin(x0,x1,z0,z1,frontInset,rearInset,halfWidth){
  const a=[x0,-halfWidth,z0],b=[x1,-halfWidth,z0],c=[x1,halfWidth,z0],d=[x0,halfWidth,z0],e=[x0+rearInset,-halfWidth*.82,z1],f=[x1-frontInset,-halfWidth*.82,z1],g=[x1-frontInset,halfWidth*.82,z1],h=[x0+rearInset,halfWidth*.82,z1];
  face([a,d,c,b],body);face([a,b,f,e],glass);face([b,c,g,f],glass);face([c,d,h,g],glass);face([d,a,e,h],glass);face([e,f,g,h],body);
 }
 if(['vehicleCar','vehicleSuv','vehicleTruck'].includes(style)){
  const truck=style==='vehicleTruck',suv=style==='vehicleSuv',r=Math.min(L*.105,H*.21),z=-.5+r/H;
  for(const x of [-.31,.31])for(const y of [-.39,.39])wheel(x,y,z,r,.10);
  box(-.49,.49,-.39,.39,z+.025,suv?.06:truck?-.04:-.07,body);
  if(truck){box(-.48,.03,-.42,.42,-.05,.44,body);cabin(.05,.48,-.04,.44,.055,.015,.37)}
  else cabin(suv?-.34:-.25,.29,suv?.06:-.07,.46,suv?.085:.13,suv?.045:.10,.35);
  for(const y of [-.29,.29]){box(.49,.5,y-.07,y+.07,-.11,-.055,lamp);box(-.5,-.49,y-.07,y+.07,-.11,-.055,'#b84940')}
 }else if(style==='vehicleMotorcycle'){
  const r=Math.min(L*.16,H*.26),z=-.5+r/H;
  for(const x of [-.32,.32])wheel(x,0,z,r,.16);
  box(-.26,.27,-.15,.15,z+.02,.02,metal);box(-.06,.23,-.27,.27,.02,.22,body);box(-.30,-.06,-.22,.22,.12,.22,rubber);
  box(.24,.32,-.08,.08,z+.02,.38,metal);box(.20,.34,-.48,.48,.37,.41,metal);box(.32,.39,-.19,.19,.24,.34,lamp);
 }else if(style==='streetLight'){
  box(-.47,-.20,-.40,.40,-.5,-.46,metal);
  box(-.39,-.28,-.12,.12,-.46,.45,body);
  box(-.39,.39,-.12,.12,.41,.47,body);
  box(.16,.50,-.35,.35,.39,.5,metal);box(.21,.48,-.28,.28,.38,.39,lamp);for(const f of out.slice(-6))f.emissive=true;
 }else if(style==='outdoorBench'){
  for(const x of [-.36,.36]){box(x-.035,x+.035,-.38,.38,-.5,-.04,metal);box(x-.035,x+.035,.30,.38,-.04,.48,metal)}
  for(let j=0;j<5;j++){const y=-.45+j*.18;box(-.5,.5,y,y+.15,-.06,.02,body)}
  for(let j=0;j<3;j++){const z=.12+j*.125;box(-.5,.5,.34,.45,z,z+.10,body)}
 }else if(style==='bollard'){
  box(-.5,.5,-.5,.5,-.5,-.43,metal);box(-.32,.32,-.32,.32,-.43,.5,body);box(-.325,.325,-.325,.325,.28,.36,lamp);
 }
 return out;
}
