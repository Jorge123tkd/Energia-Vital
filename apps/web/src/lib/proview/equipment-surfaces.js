// Lightweight, illustrative enclosures in local metres; no manufacturer ratings or wiring.
export const isEquipmentStyle=s=>['inverter','battery','breakerCabinet'].includes(s);
export const DEFAULT_BREAKERS=Object.freeze({rows:2,perRow:6,count:12});
export function equipmentSurfaces(o,d,world,color,parts={}){
 const {lengthM:L,widthM:W,heightM:H}=o.dimensions,out=[];
 const add=(p,c)=>out.push({polygon:p.map(world),color:c});
 const box=(x0,x1,y0,y1,z0,z1,c)=>{if(x1<=x0||y1<=y0||z1<=z0)return;const v=[[x0,y0,z0],[x0,y0,z1],[x0,y1,z0],[x0,y1,z1],[x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1]];for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])add(ids.map(i=>v[i]),c)};
 const x=-L/2,y=-W/2,z=-H/2,front=Math.min(.012,W*.12),body=parts.body??color,trim=parts.frame??'#45545b',dark='#202b31',display=parts.infill??'#334d58',metal=parts.hardware??'#9aa7ad';
 const panel=(a,b,c,e,col,depth=0)=>box(x+a*L,x+b*L,y+depth*front,y+front,z+c*H,z+e*H,col);
 if(d.style==='inverter'){
  box(x,L/2,y+front,W/2,z,H/2,body);
  panel(.025,.975,.04,.96,body,.8);panel(.16,.84,.56,.84,trim,.5);panel(.25,.75,.64,.78,display,.2);
  for(let i=0;i<3;i++)panel(.38+i*.09,.43+i*.09,.59,.62,metal);
  for(let i=0;i<6;i++)panel(.16,.84,.12+i*.045,.135+i*.045,dark);
  return out;
 }
 if(d.style==='battery'){
  box(x,L/2,y+front,W/2,z,H/2-H*.09,body);
  box(x,L/2,y+front,W/2,H/2-H*.09,H/2-H*.045,trim);
  panel(.025,.975,.04,.87,body,.8);panel(.22,.78,.48,.69,display,.2);
  for(const [t,c] of [[.18,'#b44942'],[.82,metal]])box(x+(t-.055)*L,x+(t+.055)*L,y+W*.35,y+W*.65,H/2-H*.045,H/2,c);
  return out;
 }
 if(d.style==='breakerCabinet'){
  const {rows,perRow,count}=o.visual?.breakers??DEFAULT_BREAKERS;
  box(x,L/2,y+front,W/2,z,H/2,body);
  panel(0,1,0,.07,trim);panel(0,1,.93,1,trim);panel(0,.055,.07,.93,trim);panel(.945,1,.07,.93,trim);
  const cw=.86/perRow,ch=.82/rows;
  for(let row=0;row<rows;row++){
   const top=.91-row*ch,bottom=top-ch;
   panel(.07,.93,bottom+.08*ch,bottom+.94*ch,display,.8);
   for(let col=0;col<perRow&&row*perRow+col<count;col++){
    const a=.07+col*cw,b=a+cw;
    panel(a+cw*.08,b-cw*.08,bottom+.18*ch,bottom+.85*ch,'#e4e7e6',.4);
    // Recess the face, then draw toggle slightly forward to avoid coplanar faces.
    box(x+(a+cw*.25)*L,x+(b-cw*.25)*L,y-front*.0,y+front*.5,z+(bottom+.38*ch)*H,z+(bottom+.62*ch)*H,dark);
   }
  }
  return out;
 }
 return null;
}
