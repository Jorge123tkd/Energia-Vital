// Lightweight conceptual road markings. Local X = travel, local Y = width.
export const ROAD_STYLES=Object.freeze(['roadOne','roadTwo','roadThree','roadParking','roadCrossing','roadArrow','roadCurb']);
export const ROAD_MODES=Object.freeze(['none','solid','dashed']);
export const isRoadStyle=s=>ROAD_STYLES.includes(s);
export const isLaneRoad=s=>['roadOne','roadTwo','roadThree'].includes(s);
export function roadDefaults(style){
 return {lanes:style==='roadOne'?1:style==='roadThree'?3:2,divider:'dashed',edges:true,curbM:0,lineM:.10,dashM:3,gapM:3,stalls:6,arrows:false};
}
export function validRoadOptions(v){
 return !!v&&Number.isSafeInteger(v.lanes)&&v.lanes>=1&&v.lanes<=12&&ROAD_MODES.includes(v.divider)&&typeof v.edges==='boolean'&&typeof v.arrows==='boolean'&&Number.isSafeInteger(v.stalls)&&v.stalls>=1&&v.stalls<=100&&[v.curbM,v.lineM,v.dashM,v.gapM].every(Number.isFinite)&&v.curbM>=0&&v.curbM<=3&&v.lineM>=.02&&v.lineM<=.5&&v.dashM>=.1&&v.dashM<=20&&v.gapM>=.1&&v.gapM<=20;
}
export function roadLayout(o,style,v=o.visual?.road??roadDefaults(style)){
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions;
 if(!isRoadStyle(style)||!validRoadOptions(v))return null;
 const marks=[],curbs=[],add=(x0,x1,y0,y1)=>{if(x1>x0&&y1>y0)marks.push([[x0,y0],[x1,y0],[x1,y1],[x0,y1]])};
 const line=v.lineM,half=W/2;
 if(isLaneRoad(style)){
  const available=W-2*v.curbM,lane=available/v.lanes;
  if(lane<line*3||v.curbM>0&&H<.01)return null;
  const segments=v.divider==='dashed'?Math.ceil(L/(v.dashM+v.gapM)):v.divider==='solid'?1:0;
  if(segments*(v.lanes-1)+2+v.lanes>512)return null;
  for(let i=1;i<v.lanes;i++){
   const y=-half+v.curbM+i*lane;
   if(v.divider==='solid')add(-L/2,L/2,y-line/2,y+line/2);
   if(v.divider==='dashed')for(let j=0;j<segments;j++){const x=-L/2+j*(v.dashM+v.gapM);add(x,Math.min(L/2,x+v.dashM),y-line/2,y+line/2)}
  }
  if(v.edges){for(const y of [-half+v.curbM+line/2,half-v.curbM-line/2])add(-L/2,L/2,y-line/2,y+line/2)}
  if(v.curbM>0)curbs.push([-half,-half+v.curbM],[half-v.curbM,half]);
  if(v.arrows)for(let i=0;i<v.lanes;i++){const y=-half+v.curbM+(i+.5)*lane,a=Math.min(L*.3,2),b=Math.min(lane*.35,.6);marks.push([[-a,y-b/3],[a*.15,y-b/3],[a*.15,y-b],[a,y],[a*.15,y+b],[a*.15,y+b/3],[-a,y+b/3]])}
 }else if(style==='roadParking'){
  const pitch=L/v.stalls;if(pitch<3*line||W<3*line)return null;
  for(let i=0;i<=v.stalls;i++){const x=-L/2+i*pitch;add(Math.max(-L/2,x-line/2),Math.min(L/2,x+line/2),-half,half)}
  add(-L/2,L/2,half-line,half);
 }else if(style==='roadCrossing'){
  const n=Math.ceil(W/(2*line));if(n>512)return null;
  for(let i=0;i<n;i++)add(-L/2,L/2,-half+i*2*line,Math.min(half,-half+i*2*line+line));
 }else if(style==='roadArrow'){
  const a=L*.46,b=W*.45;marks.push([[-a,-b/3],[a*.05,-b/3],[a*.05,-b],[a,0],[a*.05,b],[a*.05,b/3],[-a,b/3]]);
 }
 return {marks,curbs};
}
export function roadSurfaces(o,style,world,color,parts={}){
 const layout=roadLayout(o,style);if(!layout)return null;
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,out=[],add=(p,c)=>out.push({polygon:p.map(world),color:c});
 const top=H/2,body=parts.body??color,paint=parts.infill??'#f4f2df',edge=parts.frame??'#b4b6af';
 // Keep markings just above the road surface, inside the object envelope.
 const curbHeight=layout.curbs.length?Math.min(.05,H*.4):0,z=top-Math.max(curbHeight,.0001);
 const box=(x0,x1,y0,y1,z0,z1,c)=>{const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])add(ids.map(i=>v[i]),c)};
 box(-L/2,L/2,-W/2,W/2,-H/2,z,body);
 for(const [a,b] of layout.curbs)box(-L/2,L/2,a,b,z,top,edge);
 for(const p of layout.marks){const q=p.map(([x,y])=>[x,y,Math.min(top,z+.00005)]);
  // Fan triangulation is valid for rectangles; arrows are partitioned explicitly.
  if(q.length===7){add([q[0],q[1],q[5],q[6]],paint);add([q[2],q[3],q[4]],paint)}
  else add(q,paint);
 }
 return out;
}
