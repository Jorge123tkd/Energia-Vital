// Conceptual uniform-thickness profile sections, in local Y/Z metres.
// No manufacturer radii, tolerances or engineering section properties.
export const PROFILE_STYLES=Object.freeze(['profileRound','profileL','profileU','profileI','profileH']);
export const isProfileStyle=style=>PROFILE_STYLES.includes(style);
export function profileArea(style,{widthM:W,heightM:H,thicknessM:T}){
 if(!isProfileStyle(style)||!(T>0&&2*T<Math.min(W,H)))throw Error('Sección de perfil inválida');
 if(style==='profileRound')return Math.PI*(W*H-(W-2*T)*(H-2*T))/4;
 if(style==='profileL')return T*(W+H-T);
 if(style==='profileU')return T*(2*W+H-2*T);
 return T*(2*W+H-2*T);
}
export function profileSurfaces(o,style,world,color){
 const {lengthM:L,widthM:W,heightM:H,thicknessM:T}=o.dimensions;
 if(!isProfileStyle(style)||!(T>0&&2*T<Math.min(W,H)))return null;
 const out=[],a=-L/2,b=L/2,add=p=>out.push({polygon:p.map(world),color});
 const p=(x,q)=>[x,...q];
 if(style==='profileRound'){
  const n=24,ring=(w,h)=>Array.from({length:n},(_,i)=>[w/2*Math.cos(i*2*Math.PI/n),h/2*Math.sin(i*2*Math.PI/n)]);
  const outer=ring(W,H),inner=ring(W-2*T,H-2*T);
  for(let i=0;i<n;i++){const j=(i+1)%n;
   add([p(a,outer[i]),p(a,outer[j]),p(b,outer[j]),p(b,outer[i])]);
   add([p(a,inner[j]),p(a,inner[i]),p(b,inner[i]),p(b,inner[j])]);
   add([p(a,outer[j]),p(a,outer[i]),p(a,inner[i]),p(a,inner[j])]);
   add([p(b,outer[i]),p(b,outer[j]),p(b,inner[j]),p(b,inner[i])]);
  }
  return out;
 }
 // Partition into non-overlapping rectangular cells. Emit caps and only
 // exterior longitudinal faces; no internal or coplanar duplicate walls.
 const ys=[-W/2,-W/2+T,-T/2,T/2,W/2-T,W/2].sort((a,b)=>a-b),zs=[-H/2,-H/2+T,H/2-T,H/2];
 const y=[...new Set(ys)],z=[...new Set(zs)],occupied=(i,j)=>{
  if(i<0||j<0||i>=y.length-1||j>=z.length-1)return false;
  const u=(y[i]+y[i+1])/2,v=(z[j]+z[j+1])/2;
  if(style==='profileL')return u<-W/2+T||v<-H/2+T;
  if(style==='profileU')return u<-W/2+T||v<-H/2+T||v>H/2-T;
  return Math.abs(u)<T/2||v<-H/2+T||v>H/2-T;
 };
 for(let i=0;i<y.length-1;i++)for(let j=0;j<z.length-1;j++)if(occupied(i,j)){
  const r=[[y[i],z[j]],[y[i+1],z[j]],[y[i+1],z[j+1]],[y[i],z[j+1]]];
  add(r.slice().reverse().map(q=>p(a,q)));add(r.map(q=>p(b,q)));
  const neighbors=[[i,j-1],[i+1,j],[i,j+1],[i-1,j]];
  for(let k=0;k<4;k++)if(!occupied(...neighbors[k])){const q=r[k],t=r[(k+1)%4];add([p(a,q),p(a,t),p(b,t),p(b,q)])}
 }
 return out;
}
