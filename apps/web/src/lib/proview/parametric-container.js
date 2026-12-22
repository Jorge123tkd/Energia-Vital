// Display-only procedural envelopes. Metres; no tank design, capacity, fire
// certification, structural calculations or manufacturer geometry implied.
export const CONTAINER_SIZES=Object.freeze([
 {label:'3 pies · compacto personalizado',lengthM:.9144,widthM:2,heightM:2.5},
 {label:'10 pies · referencia ISO',lengthM:2.991,widthM:2.438,heightM:2.591},
 {label:'5 m · personalizado',lengthM:5,widthM:2,heightM:2.5},
 {label:'20 pies · referencia ISO',lengthM:6.058,widthM:2.438,heightM:2.591},
 {label:'12 × 2 × 2.5 m · personalizado',lengthM:12,widthM:2,heightM:2.5},
 {label:'40 pies · referencia ISO',lengthM:12.192,widthM:2.438,heightM:2.591}
]);
export const isContainerStyle=s=>s==='container'||s==='fuelContainer';
export function containerDimensionsValid(d,style){const {lengthM:L,widthM:W,heightM:H}=d,fuel=style==='fuelContainer';return [L,W,H].every(Number.isFinite)&&L>=(fuel?2.991:.7)&&L<=60&&W>=(fuel?1.4:.7)&&W<=8&&H>=(fuel?1.8:.7)&&H<=8;}
// A fixed pitch, never stretch the repeated bays. The last bay is clipped.
export function corrugationBays(length,pitch=.28){
 if(!Number.isFinite(length)||length<=0||length>60||!Number.isFinite(pitch)||pitch<.1||pitch>1)throw Error('Longitud de chapa fuera de rango visual');
 const out=[];for(let x=0;x<length-1e-9;x+=pitch)out.push({start:x,end:Math.min(length,x+pitch)});
 return out;
}
// Offset is measured from the exterior viewer's left to right.
export function dispenserLayout(dimensions,pump={face:'left',offset:0,openingM:1.5}){
 const {lengthM:L,widthM:W}=dimensions,post=Math.min(.115,L*.14,W*.14);
 const span=(pump.face==='front'?W:L)-2*post;
 const width=Math.min(pump.openingM,span),start=-span/2+(span-width)*pump.offset;
 return {face:pump.face,start,end:start+width,width,depth:Math.min(.85,(pump.face==='front'?L:W)-2*post)};
}
// Individual wall openings. Old presets are read without mutating saved scenes.
// Offset is a normalized position across the available wall after fitting the aperture.
export const CABIN_OPENING_LIMIT=24;
const endFace=side=>side==='front'||side==='back';
const cabinDimensions=(d,side)=>{
 const {lengthM:L,widthM:W,heightM:H}=d,post=Math.min(.115,L*.14,W*.14),r=Math.min(.13,H*.13);
 const length=endFace(side)?W:L;
 return {span:length-2*post,bodyA:-length/2+post,low:-H/2+r,high:H/2-r};
};
const openingWidth=(kind,span)=>Math.min(kind==='door'?.94:kind==='kiosk'?1.7:1.25,span*(kind==='door'?.7:.8));
export function cabinOpeningSpecs(d,cabin){
 const {span}=cabinDimensions(d,cabin?.side);
 if(!cabin||cabin.layout==='standard'&&!cabin.openings)return [];
 if(cabin.openings)return cabin.openings.map(x=>({...x}));
 const door=['office','door'].includes(cabin.layout),win=cabin.layout!=='door',gap=span*.045;
 const dw=door?Math.min(.94,span*(win?.32:.7)):0,ww=win?Math.min(cabin.layout==='kiosk'?1.7:1.25,span*(door?.5:.8)):0;
 const a=(span-dw-ww-(door&&win?gap:0))*cabin.offset,offset=(start,width)=>span>width?start/(span-width):0;
 return [...(door?[{id:'legacy-door',kind:'door',side:cabin.side,offset:offset(a,dw),widthM:dw}]:[]),
  ...(win?[{id:'legacy-window',kind:cabin.layout==='office'?'window':cabin.layout,side:cabin.side,offset:offset(a+dw+(door?gap:0),ww),widthM:ww}]:[])];
}
export function cabinOpeningRects(d,cabin){
 const {low,high}=cabinDimensions(d),available=high-low;
 return cabinOpeningSpecs(d,cabin).map(x=>{
  const {span,bodyA}=cabinDimensions(d,x.side);
  const width=Math.min(x.widthM??openingWidth(x.kind,span),span*.94),a=bodyA+(span-width)*x.offset;
  return {...x,a,b:a+width,bottom:x.kind==='door'?low:low+available*.4,
   top:x.kind==='door'?low+Math.min(2.1,available*.94):low+available*.86};
 });
}
export function validateCabinOpenings(d,openings){
 if(!Array.isArray(openings)||openings.length>CABIN_OPENING_LIMIT)throw Error('Máximo 24 aberturas por contenedor');
 const ids=new Set(),result=openings.map(o=>{
  if(!o||Object.keys(o).sort().join()!=='id,kind,offset,side,widthM'||typeof o.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(o.id)||ids.has(o.id)||
   !['door','window','kiosk'].includes(o.kind)||!['left','right','front','back'].includes(o.side)||!Number.isFinite(o.offset)||o.offset<0||o.offset>1||
   !Number.isFinite(o.widthM)||o.widthM<=0||o.widthM>2)throw Error('Abertura inválida');
  ids.add(o.id);return {...o};
 });
 const rects=cabinOpeningRects(d,{layout:'standard',openings:result});
 for(let i=0;i<rects.length;i++)for(let j=0;j<i;j++){
  const a=rects[i],b=rects[j];if(a.side===b.side&&a.a<b.b+.015&&b.a<a.b+.015)throw Error('Las aberturas se solapan. Cambia la posición o el lado.');
 }
 return result;
}
// Add at the requested point or the nearest genuinely free position on that wall.
export function addCabinOpening(d,cabin,kind,side,offset,id){
 const {span}=cabinDimensions(d,side),old=cabinOpeningSpecs(d,cabin);
 const widthM=openingWidth(kind,span),candidates=[offset,...Array.from({length:101},(_,i)=>i/100)].sort((a,b)=>Math.abs(a-offset)-Math.abs(b-offset));
 for(const pos of candidates){
  const next=[...old,{id,kind,side,offset:pos,widthM}];
  try{return {layout:'standard',side,offset:pos,openings:validateCabinOpenings(d,next)}}catch(e){if(!/solapan/.test(e.message))throw e}
 }
 throw Error('No cabe otra abertura en '+({front:'el frente',back:'la parte trasera',left:'el lado izquierdo',right:'el lado derecho'})[side]+'. Elige otra cara o mueve una abertura.');
}
export function changeCabinOpening(d,cabin,id,patch){
 const old=cabinOpeningSpecs(d,cabin);
 if(!old.some(x=>x.id===id))throw Error('Selecciona una abertura');
 const openings=old.flatMap(o=>o.id!==id?[o]:patch===null?[]:[{...o,...patch,id:o.id,kind:o.kind,widthM:o.widthM}]);
 return {layout:'standard',side:cabin.side,offset:cabin.offset,openings:validateCabinOpenings(d,openings)};
}
export function containerSurfaces(dimensions,style,color,detail,world,parts={},pump,cabin,interior=false){
 const {lengthM:L,widthM:W,heightM:H}=dimensions,fuel=style==='fuelContainer';
 if(!containerDimensionsValid(dimensions,style))return null;
 const pitch=detail.pitchM??.28,rib=detail.ribHeightM??.035;
 if(!(pitch>=.1&&pitch<=1&&rib>=.01&&rib<=.08))return null;
 const out=[],add=(p,c=color)=>out.push({polygon:p.map(world),color:c});
 const tone=(c,f)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*f))).toString(16).padStart(2,'0')).join('');
 const body=parts.body??color,roof=parts.roof??tone(body,1.12),doors=parts.doors??body,rail=parts.frame??tone(body,.78),shadow=tone(body,.66),metal=parts.hardware??'#899399',dark='#262c30';
 function box(x0,x1,y0,y1,z0,z1,c){if(x1<=x0||y1<=y0||z1<=z0)return;
  const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];
  for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])add(ids.map(i=>v[i]),c);
 }
 const x0=-L/2,x1=L/2,y0=-W/2,y1=W/2,z0=-H/2,z1=H/2;
 const post=Math.min(.115,L*.14,W*.14),r=Math.min(.13,H*.13),skin=Math.min(.055,W*.09),d=Math.min(rib,skin*.8);
 // Fixed-depth end frame and continuous rails.
 box(x0,x1,y0,y1,z0,z0+r,rail);
 for(const y of [y0,y1-post])box(x0,x1,y,y+post,z1-r,z1,rail);
 for(const x of [x0,x1-post])box(x,x+post,y0+post,y1-post,z1-r,z1,rail);
 for(const x of [x0,x1-post])for(const y of [y0,y1-post])box(x,x+post,y,y+post,z0,z1,rail);
 const bodyA=x0+post,bodyB=x1-post,low=z0+r,high=z1-r;
 const bayEnd=fuel?bodyA+1.5:bodyA;
 const layout=fuel&&pump?dispenserLayout(dimensions,pump):null;
 const cut=layout&&layout.face!=='front'?(layout.face==='left'?[layout.start,layout.end]:[-layout.end,-layout.start]):null;
 // Divide the rib faces around real openings. All dimensions are relative to
 // the existing clear span, so an edited enclosure keeps the openings inside.
 const spans=[],ends={front:[],back:[]};
 if(!fuel&&cabin){
  function install(item){
  const end=endFace(item.side),side=item.side==='left'||item.side==='front'?-1:1;
  const y0=end?x0:-W/2,y1=end?x1:W/2;
  const wallBox=(a,b,c,e,z,h,t)=>end?box(c,e,a,b,z,h,t):box(a,b,c,e,z,h,t);

  const line=(a,b,bottom,top,depth,c)=>wallBox(a,b,side===-1?y0:y1-depth,side===-1?y0+depth:y1,bottom,top,c);
  function aperture(a,w,bottom,top,type){
   const b=a+w,t=Math.min(.055,w*.1,(top-bottom)*.1);
   // Cut the skin behind the full fascia and sill, avoiding coplanar faces.
   const ledge=type==='kiosk';
   (end?ends[item.side]:spans).push({a,b,bottom:ledge?bottom-t:bottom,top:ledge?Math.min(high,top+2*t):top,side});
   line(a,a+t,bottom,top,skin,metal);line(b-t,b,bottom,top,skin,metal);
   line(a+t,b-t,top-t,top,skin,metal);
   if(type!=='door')line(a+t,b-t,bottom,bottom+t,skin,metal);
   if(type==='kiosk'){
    // Countertop, sunshade fascia and rolled shutter stay inside the envelope.
    const shelf=Math.min(.38,(end?L:W)*.32),slat=Math.min(.035,(top-bottom)*.035);
    line(a,b,bottom-t,bottom,shelf,parts.frame??'#f0af53');
    line(a,b,top,Math.min(high,top+2*t),shelf,parts.roof??'#f0af53');
    for(let i=0;i<5;i++)line(a+t,b-t,top-t-(i+1)*slat,top-t-i*slat,skin,i%2?metal:'#bac5c7');
    // Recess the inner reveals to make the opening legible from both sides.
    const inner=(u,v)=>wallBox(u,v,side===-1?y0+skin:y1-shelf,side===-1?y0+shelf:y1-skin,bottom+t,top-t,dark);
    if(shelf>skin){inner(a,a+t);inner(b-t,b)}
   }else if(type==='window'){
    // Recess glazing behind the frame, with an inner seal and sill.
    const g=Math.min(t*.15,.009),y=side===-1?y0+skin*.58:y1-skin*.58;
    wallBox(a+t,b-t,y-.002,y+.002,bottom+t,top-t,parts.infill??'#6d9caf');
    for(const pane of out.slice(-6)){pane.windowPane=true;pane.finish='glass'}
    for(const x of [a+t,b-t-g])line(x,x+g,bottom+t,top-t,skin*.55,dark);
    line(a+t,b-t,bottom+t,bottom+t+g,skin*.55,dark);
    line(a+t,b-t,top-t-g,top-t,skin*.55,dark);
    line((a+b)/2-t/2,(a+b)/2+t/2,bottom+t,top-t,skin,metal);
   }else if(!interior){
    // Recessed leaf, edge seals, brushed latch plate and lever.
    const lo=side<0?y0:y1-skin,hi=side<0?y0+skin:y1,mid=(bottom+top)/2;
    wallBox(a+t,b-t,lo+skin*.25,hi-skin*.25,bottom,top-t,doors);
    for(const u of [a+t,b-1.14*t])line(u,u+.14*t,bottom,top-t,skin*.6,dark);
    for(const h of [bottom+.16*(top-bottom),top-.19*(top-bottom)])line(a+.86*t,a+1.23*t,h,h+1.9*t,skin,metal);
    line(b-3*t,b-2*t,mid-1.45*t,mid+1.45*t,skin,dark);
    const sy=side<0?y0:y1;
    wallBox(b-4.55*t,b-2.28*t,Math.min(sy,sy-side*skin*.24),Math.max(sy,sy-side*skin*.24),mid+.14*t,mid+.53*t,metal);
   }
  }
   aperture(item.a,item.b-item.a,item.bottom,item.top,item.kind);
  }
  for(const item of cabinOpeningRects(dimensions,cabin))install(item);
 }
 // Side wall surface: repeated trapezoidal ribs with fixed dimensions and end clipping.
 for(const side of [-1,1]){
  const start=fuel&&!layout&&side===-1?bayEnd:bodyA;
  const y=side<0?y0:y1,opening=cut&&((side===-1&&layout.face==='left')||(side===1&&layout.face==='right'))?cut:null;
  for(const b of corrugationBays(bodyB-start,pitch)){
   const points=[0,.2,.4,.8,1].map((t,i)=>[Math.min(b.end,b.start+t*pitch),i===2||i===3?0:d]);
   for(let i=0;i<points.length-1;i++){
    const [a,da]=points[i],[c,dc]=points[i+1];if(c-a<1e-9)continue;
    const from=start+a,to=start+c,segments=opening?[[from,Math.min(to,opening[0])],[Math.max(from,opening[1]),to]]:[[from,to]];
    for(const [lo,hi] of segments){if(hi-lo<1e-9)continue;
     const inset=x=>da+(dc-da)*(x-from)/(to-from);
     const holes=spans.filter(h=>h.side===side&&h.b>lo&&h.a<hi);
     const edges=[lo,...holes.flatMap(h=>[h.a,h.b]).filter(x=>lo<x&&x<hi),hi].sort((a,b)=>a-b);
     for(let j=1;j<edges.length;j++){
      const a=edges[j-1],b=edges[j],h=holes.find(x=>x.a<b&&x.b>a);
      for(const [z,w] of h?[[low,h.bottom],[h.top,high]]:[[low,high]]){
       if(w-z<1e-8||b-a<1e-8)continue;
       const poly=[[a,y-side*inset(a),z],[b,y-side*inset(b),z],[b,y-side*inset(b),w],[a,y-side*inset(a),w]];
       if(side>0)poly.reverse();add(poly,i===1||i===3?shadow:body);
       if(interior)add([...poly].reverse(),tone(body,.86));
      }
     }
    }
   }
  }
 }
 if(!interior)for(const b of corrugationBays(bodyB-bodyA,pitch)){
  const points=[0,.2,.4,.8,1].map((t,i)=>[Math.min(b.end,b.start+t*pitch),i===2||i===3?0:d]);
  for(let i=0;i<points.length-1;i++){const [a,da]=points[i],[c,dc]=points[i+1];if(c-a<1e-9)continue;add([[bodyA+a,y0+post,z1-.02-da],[bodyA+c,y0+post,z1-.02-dc],[bodyA+c,y1-post,z1-.02-dc],[bodyA+a,y1-post,z1-.02-da]],i===1||i===3?tone(roof,.74):roof)}
 }
 // Rear end and double door leaves; hardware does not stretch with length.
 // Only replace the factory end on a face with custom openings.
 function splitEnd(holes,a,b){
  let edge=y0+post;
  for(const h of holes.sort((u,v)=>u.a-v.a)){
   box(a,b,edge,h.a,low,high,body);
   box(a,b,h.a,h.b,low,h.bottom,body);
   box(a,b,h.a,h.b,h.top,high,body);
   edge=h.b;
  }
  box(a,b,edge,y1-post,low,high,body);
 }
 if(ends.back.length)splitEnd(ends.back,x1-skin,x1);
 else box(x1-post,x1,y0+post,y1-post,low,high,body);
 if(ends.front.length)splitEnd(ends.front,x0,x0+skin);
 else if(layout?.face==='front'){
  box(x0,x0+skin,y0+post,-layout.end,low,high,doors);
  box(x0,x0+skin,-layout.start,y1-post,low,high,doors);
 }else for(const [a,b] of [[y0+post,-.012],[.012,y1-post]]){
  box(x0,x0+skin,a,b,low,high,doors);
  const mid=(a+b)/2;box(x0,x0+.014,mid-.014,mid+.014,low+.06,high-.06,metal);
  for(const z of [low+.18,high-.22])box(x0,x0+.035,a,a+Math.min(.11,(b-a)/3),z,z+.065,metal);
 }
 if(layout){
  const {face,start,end,depth}=layout;
  const local=(u,v,z)=>face==='front'?[x0+v,-u,z]:face==='right'?[-u,y1-v,z]:[u,y0+v,z];
  function nicheBox(u0,u1,v0,v1,zlo,zhi,c){
   if(u1<=u0||v1<=v0||zhi<=zlo)return;
   const pts=[[u0,v0,zlo],[u0,v0,zhi],[u0,v1,zlo],[u0,v1,zhi],[u1,v0,zlo],[u1,v0,zhi],[u1,v1,zlo],[u1,v1,zhi]];
   for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])add(ids.map(i=>local(...pts[i])),c);
  }
  const jamb=.045,cx=(start+end)/2,half=.34,base=low+.08,top=Math.min(high-.08,base+1.45);
  nicheBox(start,end,depth-skin,depth,low,high,dark);
  for(const u of [start,end-jamb])nicheBox(u,u+jamb,0,depth,low,high,rail);
  nicheBox(start,end,0,depth,high-.08,high,rail);
  nicheBox(cx-half,cx+half,.025,.33,base,top,parts.dispenser??'#e3e7e5');
  nicheBox(cx-half*.8,cx+half*.8,.018,.026,top-.43,top-.13,'#243a42');
  nicheBox(cx-half*.7,cx+half*.7,.014,.018,top-.34,top-.24,'#9bc9ae');
  nicheBox(cx-half-.025,cx+half+.025,.025,.36,low+.015,base,rail);
 }else if(fuel){
  // One integrated dispenser bay, generic visible silhouette only.
  // Open visual alcove rather than a solid dark block around the dispenser.
  // Decorative parts only; not a fuel system design or manufacturer drawing.
  box(bodyA,bayEnd,y1-skin,y1,low,high,dark);
  box(bodyA,bodyA+skin,y0+skin,y1-skin,low,high,rail);
  box(bodyA,bayEnd,y0+skin,y1-skin,high-.08,high,rail);
  const cx=(bodyA+bayEnd)/2,half=Math.min(.34,(bayEnd-bodyA)*.3),base=low+.08,top=Math.min(high-.08,base+1.45);
  box(cx-half,cx+half,y0+.025,y0+.33,base,top,parts.dispenser??'#e3e7e5');
  box(cx-half*.8,cx+half*.8,y0+.018,y0+.026,top-.43,top-.13,'#243a42');
  box(cx-half*.7,cx+half*.7,y0+.014,y0+.018,top-.34,top-.24,'#9bc9ae');
  box(bayEnd-.055,bayEnd,y0,y1,low,high,rail);
  // Visible screen surround and base plinth, contained within the existing envelope.
  box(cx-half-.025,cx+half+.025,y0+.025,y0+.36,low+.015,base,rail);
  // A generic contrasting service panel near the fixed bay boundary, with
  // short decorative louvres. No functional dimensions or capacity supplied.
  const panelX=bayEnd+.12,panelW=Math.min(.68,bodyB-panelX-.08),panelY=y0+.002;
  if(panelW>.18&&high-low>.8){
   const panelTop=high-.12,panelBottom=Math.max(low+.12,panelTop-.72);
   box(panelX,panelX+panelW,panelY,panelY+.035,panelBottom,panelTop,rail);
   for(let i=0;i<5;i++){
    const z=panelBottom+.09+i*(panelTop-panelBottom-.18)/4;
    box(panelX+.06,panelX+panelW-.06,y0,y0+.008,z,z+.018,dark);
   }
  }
  // The integrated storage compartment is closed. No simulated fuel volume or
  // fabricated plumbing. A longer body only changes the enclosure.
 }
 return out;
}
