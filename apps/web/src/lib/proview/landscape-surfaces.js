// Bounded original low-poly landscape geometry. Local Z is up, ground at -H/2.
// Deterministic, no external assets or biological/thermal claims.
export const LANDSCAPE_STYLES=Object.freeze(['treeBroadleaf','treePalm','shrub','grassPatch','stone','rockCluster','planter']);
export const isLandscapeStyle=s=>LANDSCAPE_STYLES.includes(s);
export function landscapeDefaults(style){
 return {density:style==='grassPatch'?24:style==='treePalm'?8:style==='rockCluster'?5:3,seed:17};
}
export function validLandscapeOptions(v){
 return !!v&&Number.isInteger(v.density)&&v.density>=1&&v.density<=48&&Number.isInteger(v.seed)&&v.seed>=0&&v.seed<=65535;
}
export function landscapeSurfaces(o,style,world,color,parts={}){
 if(!isLandscapeStyle(style))return null;
 const opt=o.visual?.landscape??landscapeDefaults(style);
 if(!validLandscapeOptions(opt))return null;
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,out=[];
 const foliage=parts.body??color,trunk=parts.frame??'#796348',soil=parts.infill??'#70644a',rim=parts.hardware??'#a8a69b';
 // Vary the leaf tones from the selected finish, not from fixed species colors.
 const tone=(base,factor)=>/^#[0-9a-f]{6}$/i.test(base)?'#'+base.slice(1).match(/../g).map(x=>Math.min(255,Math.max(0,Math.round(parseInt(x,16)*factor))).toString(16).padStart(2,'0')).join(''):base;
 const leafLight=tone(foliage,1.16),leafShadow=tone(foliage,.80);

 const scale=([x,y,z])=>[x*L,y*W,z*H],face=(p,c)=>out.push({polygon:p.map(scale).map(world),color:c});
 let seed=opt.seed+1;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const ring=(x,y,z,rx,ry,n,phase=0)=>Array.from({length:n},(_,i)=>[x+rx*Math.cos(phase+i*2*Math.PI/n),y+ry*Math.sin(phase+i*2*Math.PI/n),z]);
 function tube(x,y,z0,z1,rx,ry,tx,ty,c,n=8){
  const a=ring(x,y,z0,rx,ry,n),b=ring(x,y,z1,tx,ty,n);
  face([...a].reverse(),c);face(b,c);
  for(let i=0;i<n;i++){const j=(i+1)%n;face([a[i],a[j],b[j],b[i]],c)}
 }
 function poly(x,y,z,rx,ry,rz,c,n=7){
  const a=ring(x,y,z-rz*.22,rx,ry,n),top=[x,y,z+rz],bottom=[x,y,z-rz];
  for(let i=0;i<n;i++){const j=(i+1)%n;face([a[i],a[j],top],c);face([a[j],a[i],bottom],c)}
 }
 const box=(x0,x1,y0,y1,z0,z1,c)=>{const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])face(ids.map(i=>v[i]),c)};
 const phase=random()*2*Math.PI;
 const count=Math.min(opt.density,style==='grassPatch'?48:style==='treePalm'?16:style==='rockCluster'?16:12);
 // Seeded contour variations keep adjacent crowns from looking identical.
 function crown(x,y,z,rx,ry,rz,n=6){
  const angle=random()*Math.PI;
  const layer=(h,k)=>ring(x,y,z+h*rz,k*rx,k*ry,n,angle).map(([u,v,w])=>[u,v,w+rz*(random()-.5)*.15]);
  const a=layer(-.37,.88),b=layer(.38,.96);
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   face([a[j],a[i],[x,y,z-rz]],leafShadow);
   face([a[i],a[j],b[j],b[i]],i%3===0?leafLight:foliage);
   face([b[i],b[j],[x,y,z+rz]],leafLight);
  }
 }
 if(style==='treeBroadleaf'){
  tube(0,0,-.5,.12,.075,.075,.045,.045,trunk);
  crown(0,0,.22,.36,.36,.28,8);
  for(let i=0;i<4;i++){
   const angle=phase+i*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
   const a=ring(0,0,-.19+i*.03,.036,.036,5),b=ring(.24*c,.24*s,.13,.021,.021,5);
   for(let k=0;k<5;k++){const j=(k+1)%5;face([a[k],a[j],b[j],b[k]],trunk)}
  }
  for(let i=0;i<count;i++){const a=phase+i*2*Math.PI/count;crown(.25*Math.cos(a),.25*Math.sin(a),.12+random()*.13,.24,.24,.16+.08*random())}
 }else if(style==='treePalm'){
  tube(0,0,-.5,.32,.055,.055,.035,.035,trunk);
  for(let i=0;i<count;i++){
   const a=phase+i*2*Math.PI/count+random()*.12,c=Math.cos(a),s=Math.sin(a),p=(r,w,z)=>[c*r-s*w,s*r+c*w,z],w=.055;
   const spread=.38+random()*.075,fall=.14+random()*.17,rise=.405+random()*.075;
   // Curved rachis with four paired pointed leaflets, not a solid triangular fan.
   // 16 double-sided triangles per frond keeps even maximum density below 300 faces.
   const spine=[[.016,.31],[spread*.22,rise-.025],[spread*.48,rise],[spread*.72,(rise+fall)*.5],[spread,fall]];
   for(const sign of [-1,1])for(let j=0;j<4;j++){
    const [r0,z0]=spine[j],[r1,z1]=spine[j+1],width=w*[.72,1.22,.95,.38][j];
    const tip=p(r0+(r1-r0)*.93,sign*width,(z0+z1)/2-.035);
    const f=[p(r0,0,z0),tip,p(r1,0,z1)],leaf=j%2?foliage:sign>0?leafLight:leafShadow;
    face(f,leaf);face([...f].reverse(),leaf)
   }
  }
 }else if(style==='shrub'){
  crown(0,0,-.02,.42,.42,.48,8);
  for(let i=0;i<count;i++){const a=phase+i*2*Math.PI/count;crown(.23*Math.cos(a),.23*Math.sin(a),-.08,.25,.25,.28+random()*.114)}
 }else if(style==='grassPatch'){
  box(-.5,.5,-.5,.5,-.5,-.36,soil);
  box(-.5,.5,-.5,.5,-.36,-.28,foliage);
  for(let i=0;i<count;i++){
   const x=(random()-.5)*.9,y=(random()-.5)*.9,z=.05+random()*.43,w=.015+random()*.02;
   const leaf=i%3===0?leafLight:i%3===1?leafShadow:foliage;
   for(const f of [[[x-w,y,-.28],[x+w,y,-.28],[x,y,z]],[[x,y-w,-.28],[x,y+w,-.28],[x,y,z]]]){face(f,leaf);face([...f].reverse(),leaf)}
  }
 }else if(style==='stone'){
  poly(0,0,0,.49,.48,.5,foliage,8);
 }else if(style==='rockCluster'){
  poly(0,0,.02,.26,.26,.48,foliage,7);
  for(let i=0;i<count;i++){const a=phase+i*2*Math.PI/count,r=.16+random()*.10,rz=.15+random()*.20;poly(r*Math.cos(a),r*Math.sin(a),-.5+rz,.23,.23,rz,foliage,6)}
 }else if(style==='planter'){
  box(-.5,.5,-.5,.5,-.5,-.08,rim);
  box(-.43,.43,-.43,.43,-.08,-.065,soil);
  poly(0,0,.20,.38,.38,.29,foliage,8);
  for(let i=0;i<count;i++){const a=phase+i*2*Math.PI/count;poly(.25*Math.cos(a),.25*Math.sin(a),.09,.18,.18,.15,foliage)}
 }
 return out;
}
