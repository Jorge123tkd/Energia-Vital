// Conceptual geometry in metres. Neither structural sizing nor anchor design.
export const isStructuralStyle=s=>['waveRoof','basePlate'].includes(s);
export function structuralSurfaces(o,d,world,color,parts={}){
 const {lengthM:L,widthM:W,heightM:H,thicknessM:T}=o.dimensions;
 const out=[],add=(p,c=color)=>out.push({polygon:p.map(world),color:c});
 const box=(x0,x1,y0,y1,z0,z1,c)=>{const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])add(ids.map(i=>v[i]),c)};
 if(d.style==='waveRoof'){
  const pitch=o.visual?.roofWave?.pitchM??d.pitchM,rise=Math.min(o.visual?.roofWave?.ribHeightM??d.ribHeightM,H-(T??.001)),thick=T??.001;
  if(!(pitch>0&&rise>0&&thick>0&&W>1e-9&&W/pitch<=128))return null;
  // Flat trough, gently sloping hump, flat crest, sloping descent.
  const shape=[[0,0],[.20,0],[.34,.5],[.43,1],[.57,1],[.66,.5],[.80,0],[1,0]];
  const z0=-H/2+thick,ys=[];
  for(let start=0;start<W-1e-9;start+=pitch){
   for(let i=0;i<shape.length-1;i++){
    const [t,h]=shape[i],[q,k]=shape[i+1],lo=start+t*pitch,hi=start+q*pitch;
    if(lo>=W-1e-9)break;
    const end=Math.min(hi,W),v=h+(k-h)*(end-lo)/(hi-lo);
    if(!ys.length)ys.push([lo-W/2,z0+h*rise]);ys.push([end-W/2,z0+v*rise]);
   }
  }
  for(let i=0;i<ys.length-1;i++){
   const [y,z]=ys[i],[b,q]=ys[i+1];
   add([[-L/2,y,z],[L/2,y,z],[L/2,b,q],[-L/2,b,q]],parts.roof??color);
   add([[-L/2,b,q-thick],[L/2,b,q-thick],[L/2,y,z-thick],[-L/2,y,z-thick]],parts.body??color);
   add([[-L/2,y,z-thick],[-L/2,y,z],[-L/2,b,q],[-L/2,b,q-thick]]);
   add([[L/2,y,z-thick],[L/2,b,q-thick],[L/2,b,q],[L/2,y,z]]);
  }
  for(const [j,[y,z]] of [[0,ys[0]],[1,ys.at(-1)]]){const p=[[-L/2,y,z-thick],[L/2,y,z-thick],[L/2,y,z],[-L/2,y,z]];add(j?p.reverse():p)}
  return out;
 }
 if(d.style==='basePlate'){
  const bottom=-H/2,plate=Math.min(H*.6,.018),top=bottom+plate;
  box(-L/2,L/2,-W/2,W/2,bottom,top,parts.body??color);
  const radius=Math.min(.018,L*.09,W*.09),inset=radius*2.3;
  for(const x of [-L/2+inset,L/2-inset])for(const y of [-W/2+inset,W/2-inset]){
   const ring=Array.from({length:6},(_,i)=>[x+radius*Math.cos(i*Math.PI/3),y+radius*Math.sin(i*Math.PI/3)]);
   const z=Math.min(H/2,top+.025),bolt=parts.hardware??'#a9b3ba';
   add(ring.map(p=>[...p,z]),bolt);
   for(let i=0;i<6;i++){const a=ring[i],b=ring[(i+1)%6];add([[...a,top],[...b,top],[...b,z],[...a,z]],bolt)}
  }
  return out;
 }
 return null;
}
