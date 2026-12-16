// Conceptual facade panels, local X/Z facade plane and front face -Y.
// The backing and cladding share the object envelope. No thermal or anchoring data.
export const FACADE_STYLES=Object.freeze(['facadeVertical','facadeHorizontal','facadeGrid','facadeBrick']);
export const FACADE_PATTERNS=Object.freeze(['vertical','horizontal','grid','brick']);
export const isFacadeStyle=s=>FACADE_STYLES.includes(s);
export function facadeDefaults(style){
 const pattern=FACADE_PATTERNS[FACADE_STYLES.indexOf(style)];
 return {pattern,pitchXM:pattern==='brick'?.25:pattern==='grid'? .6:.3,pitchZM:pattern==='brick'?.08:pattern==='grid'?.6:.3,gapM:pattern==='brick'?.01:.015,depthM:.02};
}
export function facadeTiles(o,style,options=o.visual?.facade??facadeDefaults(style)){
 const {lengthM:L,heightM:H,widthM:W}=o.dimensions,{pattern,pitchXM:px,pitchZM:pz,gapM:g,depthM:d}=options;
 if(!isFacadeStyle(style)||!FACADE_PATTERNS.includes(pattern)||![px,pz,g,d].every(Number.isFinite)||px<.03||px>10||pz<.03||pz>10||g<0||g>=Math.min(px,pz)||d<.001||d>=W)return null;
 const rows=pattern==='vertical'?1:Math.ceil(H/pz),cols=pattern==='horizontal'?1:Math.ceil(L/px)+(pattern==='brick'?1:0);
 if(!Number.isSafeInteger(rows*cols)||rows*cols>512)return null;
 const tiles=[];
 for(let j=0;j<rows;j++){
  const loZ=pattern==='vertical'?0:j*pz,hiZ=pattern==='vertical'?H:Math.min(H,(j+1)*pz-g);
  const offset=pattern==='brick'&&j%2?px/2:0;
  for(let i=0;i<cols;i++){
   const loX=pattern==='horizontal'?0:Math.max(0,i*px-offset),hiX=pattern==='horizontal'?L:Math.min(L,(i+1)*px-offset-g);
   if(hiX-loX>1e-9&&hiZ-loZ>1e-9)tiles.push([loX-L/2,hiX-L/2,loZ-H/2,hiZ-H/2]);
  }
 }
 return tiles;
}
export function facadeSurfaces(o,style,world,color,parts={}){
 const opt=o.visual?.facade??facadeDefaults(style),tiles=facadeTiles(o,style,opt);
 if(!tiles)return null;
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,d=opt.depthM,out=[];
 const add=(p,c)=>out.push({polygon:p.map(world),color:c});
 const box=(x0,x1,y0,y1,z0,z1,c,skipFront=false,skipBack=false)=>{
  const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];
  for(const [i,ids] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]].entries())if(!(skipFront&&i===2)&&!(skipBack&&i===3))add(ids.map(k=>v[k]),c);
 };
 // The backing's front is visible in the joints. Omit hidden rear tile faces.
 box(-L/2,L/2,-W/2+d,W/2,-H/2,H/2,parts.infill??'#46515a');
 for(const [x0,x1,z0,z1] of tiles)box(x0,x1,-W/2,-W/2+d,z0,z1,parts.body??color,false,true);
 return out;
}
