// Original low-poly exterior objects. Local X = forward; Z = up.
// Geometry is contained in the editable envelope. No branded vehicle data,
// optical simulation, collision physics or structural approval.
export const EXTERIOR_STYLES=Object.freeze(['vehicleCar','vehicleSuv','vehicleMotorcycle','vehicleTruck','streetLight','outdoorBench','bollard']);
export const isExteriorStyle=s=>EXTERIOR_STYLES.includes(s);
export function exteriorSurfaces(o,style,world,color,parts={},closeUp=false){
 if(!isExteriorStyle(style))return null;
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,out=[],body=parts.body??color,glass=parts.infill??'#314957',metal=parts.frame??'#87959d',rubber=parts.hardware??'#25292c',lamp=parts.roof??'#f2edcc';
 const add=(p,c)=>out.push({polygon:p.map(world),color:c});
 // Coordinates normalized to the editable envelope [−.5,.5] on each axis.
 const scale=([x,y,z])=>[x*L,y*W,z*H],face=(p,c)=>add(p.map(scale),c);
 const box=(x0,x1,y0,y1,z0,z1,c)=>{const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])face(ids.map(i=>v[i]),c)};
 // Wheel cylinders use a physical radius limited by length and height.
 function wheel(x,y,z,r,halfWidth){
  const n=closeUp?24:12,ring=Array.from({length:n},(_,i)=>[x+r/L*Math.cos(i*2*Math.PI/n),z+r/H*Math.sin(i*2*Math.PI/n)]);
  const p=(a,i)=>[ring[i][0],a,ring[i][1]],lo=y-halfWidth,hi=y+halfWidth;
  for(const sign of [-1,1]){
   const hub=(radius,offset)=>ring.map((_,i)=>[x+radius*(ring[i][0]-x),y+sign*(halfWidth+offset),z+radius*(ring[i][1]-z)]);
   const rim=hub(.64,.002),cap=hub(.25,.004);
   face(sign<0?rim:rim.reverse(),metal);face(sign<0?cap:cap.reverse(),glass);
   // Shallow alloy spokes on each visible wheel face.
   for(let j=0;closeUp&&j<n;j+=style==='vehicleMotorcycle'?2:4){const p=(f,i)=>[x+f*(ring[i][0]-x),y+sign*(halfWidth+.005),z+f*(ring[i][1]-z)];
    face([p(.25,j),p(.67,j),p(.61,(j+1)%n),p(.25,(j+1)%n)],metal)}

  }
  face(ring.map((_,i)=>p(lo,i)),rubber);face(ring.map((_,i)=>p(hi,n-1-i)),rubber);
  for(let i=0;i<n;i++){const j=(i+1)%n;face([p(lo,i),p(hi,i),p(hi,j),p(lo,j)],rubber)}
 }
 function cabin(x0,x1,z0,z1,frontInset,rearInset,halfWidth){
  const a=[x0,-halfWidth,z0],b=[x1,-halfWidth,z0],c=[x1,halfWidth,z0],d=[x0,halfWidth,z0],e=[x0+rearInset,-halfWidth*.82,z1],f=[x1-frontInset,-halfWidth*.82,z1],g=[x1-frontInset,halfWidth*.82,z1],h=[x0+rearInset,halfWidth*.82,z1];
  face([a,d,c,b],body);face([a,b,f,e],glass);face([b,c,g,f],glass);face([c,d,h,g],glass);face([d,a,e,h],glass);face([e,f,g,h],body);
 }
 // Extrude a convex side profile across its axle. Coordinates run
 // counter-clockwise in the x,z plane (normal facing negative y).
 function shell(profile,lo,hi,c){
  const side=y=>profile.map(([x,z])=>[x,y,z]),a=side(lo),b=side(hi);
  face(a,c);face([...b].reverse(),c);
  for(let i=0;i<a.length;i++){const j=(i+1)%a.length;face([a[i],b[i],b[j],a[j]],c)}
 }
 function pole(x,y,z0,z1,rx,ry,taper,c){
  const ring=(z,t)=>Array.from({length:10},(_,i)=>[x+rx*t*Math.cos(i*Math.PI/5),y+ry*t*Math.sin(i*Math.PI/5),z]);
  const a=ring(z0,1),b=ring(z1,taper);
  face([...a].reverse(),c);face(b,c);
  for(let i=0;i<a.length;i++){const j=(i+1)%a.length;face([a[i],a[j],b[j],b[i]],c)}
 }
 if(['vehicleCar','vehicleSuv','vehicleTruck'].includes(style)){
  const truck=style==='vehicleTruck',suv=style==='vehicleSuv',r=Math.min(L*.105,H*.21),z=-.5+r/H,deck=suv?.105:truck?-.035:.055;
  for(const x of [-.31,.31])for(const y of [-.39,.39])wheel(x,y,z,r,.10);
  shell([[-.46,z],[.45,z],[.498,z+.06],[.486,deck-.09],[.31,deck],[-.34,deck],[-.49,deck-.05],[-.49,z+.06]],-.418,.418,body);
  if(truck){box(-.48,.03,-.42,.42,-.032,.44,body);cabin(.05,.48,deck,.44,.055,.015,.37)}
  else{
   const rear=suv?-.399:-.34;
   cabin(rear,.29,deck,.458,suv?.098:.157,suv?.045:.138,.386);
   for(const sign of [-1,1]){
    const at=(x,t)=>[x,sign*(.387-.069*t),deck+(.458-deck)*t];
    const pillar=[at(-.065,0),at(-.042,0),at(-.042,1),at(-.065,1)];
    face(sign===1?pillar.reverse():pillar,body);
    const y=sign*.42;
    // Door seams and handles, flush with body sides.
    for(const x of [-.205,.10])face([[x,y,deck-.035],[x+.06,y,deck-.035],[x+.06,y,deck-.018],[x,y,deck-.018]],metal);
    face([[-.075,y,z+.035],[-.068,y,z+.035],[-.068,y,deck],[-.075,y,deck]],glass);
    face([[.155,y,deck+.04],[.19,y,deck+.04],[.19,sign*.486,deck+.09],[.155,sign*.486,deck+.09]],metal);
   }
  }
  if(closeUp){
  // Glass trim, mirrors, recessed grille and running lights.
  for(const sign of [-1,1]){
   const y=sign*.451;
   box(.152,.205,y-.045,y+.045,deck+.048,deck+.102,body);
   box(.149,.152,y-.036,y+.036,deck+.056,deck+.094,glass);
   face([[.498,sign*.21,deck-.106],[.498,sign*.38,deck-.092],[.498,sign*.38,deck-.073],[.498,sign*.21,deck-.09]],'#f5ffff');
   box(-.478,.456,sign*.421-.002,sign*.421+.002,z+.005,z+.027,rubber);
  }
  for(let i=0;i<4;i++){
   const h=deck-.122-i*.021;
   face([[.4995,-.136,h],[.4995,.136,h],[.4995,.136,h+.006],[.4995,-.136,h+.006]],metal);
  }
  }
  for(const y of [-.29,.29]){
   face([[.497,y-.087,deck-.16],[.497,y+.087,deck-.16],[.497,y+.087,deck-.105],[.497,y-.087,deck-.096]],lamp);
   face([[-.494,y+.08,deck-.154],[-.494,y-.08,deck-.154],[-.494,y-.08,deck-.071],[-.494,y+.08,deck-.071]],'#ce453e');
  }
  face([[.499,-.17,z+.047],[.499,.17,z+.047],[.499,.135,deck-.105],[.499,-.135,deck-.105]],rubber);
  face([[.5,-.09,z+.065],[.5,.09,z+.065],[.5,.09,z+.122],[.5,-.09,z+.122]],'#d7ddd8');
 }else if(style==='vehicleMotorcycle'){
  const r=Math.min(L*.16,H*.26),z=-.5+r/H;
  for(const x of [-.32,.32])wheel(x,0,z,r,.115);
  shell([[-.15,-.26],[.078,-.26],[.17,.04],[.12,.13],[-.13,.068]],-.17,.17,metal);
  // Tank with tapered shoulders, rounded wheel guards and finned engine.
  const section=(x,z,w,h)=>Array.from({length:12},(_,i)=>[x,w*Math.cos(i*Math.PI/6),z+h*Math.sin(i*Math.PI/6)]);
  if(closeUp){
  const rings=[[-.115,.145,.058,.048],[-.052,.165,.196,.103],[.05,.181,.238,.117],[.124,.17,.19,.086],[.17,.152,.08,.043]].map(t=>section(...t));
  face([...rings[0]].reverse(),body);face(rings.at(-1),body);
  for(let i=1;i<rings.length;i++)for(let j=0;j<12;j++){
   const a=rings[i-1],b=rings[i],k=(j+1)%12;face([a[j],a[k],b[k],b[j]],body);
  }
  pole(.05,0,.29,.302,.021,.051,1,metal);
  for(const x of [-.32,.32]){
   const point=(i,y,k)=>[x+k*r/L*Math.cos(.47+i*.218),y,z+k*r/H*Math.sin(.47+i*.218)];
   for(let i=0;i<10;i++){
    face([point(i,-.141,1.1),point(i,.141,1.1),point(i+1,.141,1.1),point(i+1,-.141,1.1)],body);
    for(const y of [-.141,.141])face([point(i,y,1.1),point(i+1,y,1.1),point(i+1,y,1.035),point(i,y,1.035)],body);
   }
  }
  for(let i=0;i<5;i++)box(-.079,.076,-.186,.186,-.112+i*.031,-.101+i*.031,i%2?metal:rubber);
  for(const sign of [-1,1]){
   const y=sign*.344;
   pole(.17,y,.394,.464,.005,.013,1,metal);
   shell([[.145,.442],[.193,.442],[.2,.48],[.182,.495],[.151,.491]],y-.067,y+.067,glass);
   box(.218,.254,sign*.206-.037,sign*.206+.037,.222,.252,'#ffac32');
   box(-.40,-.355,sign*.145-.04,sign*.145+.04,.192,.226,'#bc3027');
  }
  box(-.384,-.345,-.075,.075,.088,.167,'#dfdfd8');
  }else shell([[-.11,.083],[.11,.048],[.185,.18],[.138,.268],[.015,.282],[-.092,.208]],-.238,.238,body);
  shell([[-.394,.22],[-.10,.115],[-.052,.16],[-.112,.218],[-.362,.29]],-.197,.197,rubber);
  for(const y of [-.16,.16]){
   shell([[.299,z],[.331,z],[.203,.38],[.172,.38]],y-.022,y+.022,metal);
   shell([[-.328,z-.02],[-.08,-.163],[-.08,-.118],[-.328,z+.014]],y-.021,y+.021,body);
  }
  shell([[-.35,-.096],[-.11,-.229],[-.092,-.162],[-.327,-.025]],.199,.29,metal);
  box(.16,.21,-.484,.484,.369,.405,rubber);
  if(closeUp){
  const lens=section(.298,.293,.119,.075),rim=section(.273,.293,.134,.086),base=section(.195,.293,.085,.054);
  face(lens,lamp);
  for(let j=0;j<12;j++){
   const k=(j+1)%12;face([rim[j],rim[k],lens[k],lens[j]],metal);face([base[j],base[k],rim[k],rim[j]],rubber);
  }
  }else shell([[.214,.195],[.308,.24],[.292,.352],[.195,.33]],-.149,.149,lamp);
 }else if(style==='streetLight'){
  box(-.47,-.20,-.40,.40,-.5,-.478,metal);
  pole(-.335,0,-.478,-.377,.056,.274,.88,metal);
  pole(-.335,0,-.377,.376,.036,.172,.57,body);
  shell([[-.358,.336],[.17,.433],[.17,.449],[-.358,.373]],-.084,.084,body);
  shell([[.104,.423],[.454,.423],[.5,.444],[.44,.463],[.174,.456]],-.401,.401,metal);
  box(.17,.454,-.321,.321,.411,.423,rubber);
  // Heat sink fins, recessed base bolts and visible edge of the diffuser.
  for(let i=0;i<6;i++){const x=.208+i*.036;box(x,x+.013,-.33,.33,.457,.469,metal)}
  for(const x of [-.438,-.237])for(const y of [-.31,.31])pole(x,y,-.478,-.47,.013,.055,.85,metal);
  for(const y of [-.32,.32]){
   face([[.18,y,.414],[.45,y,.414],[.45,y,.41],[.18,y,.41]],lamp);
  }
  for(let i=0;i<3;i++){const y=-.26+i*.19;face([[.19,y,.410],[.435,y,.410],[.435,y+.145,.410],[.19,y+.145,.410]],lamp);out.at(-1).emissive=true}
 }else if(style==='outdoorBench'){
  for(const x of [-.36,.36]){box(x-.035,x+.035,-.38,.38,-.5,-.04,metal);box(x-.035,x+.035,.30,.38,-.04,.48,metal)}
  for(let j=0;j<5;j++){const y=-.45+j*.18;box(-.5,.5,y,y+.15,-.06,.02,body)}
  for(let j=0;j<3;j++){const z=.12+j*.125;box(-.5,.5,.34,.45,z,z+.10,body)}
 }else if(style==='bollard'){
  pole(0,0,-.5,-.43,.49,.49,.94,metal);pole(0,0,-.43,.415,.34,.34,.92,body);
  pole(0,0,.28,.36,.325,.325,1,lamp);pole(0,0,.415,.5,.31,.31,.62,metal);
 }
 return out;
}
