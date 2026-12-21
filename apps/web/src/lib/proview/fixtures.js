// Visual details use existing box envelopes. No lighting or consumption data is inferred from names.
export const bulbId='ev.proview.luz.bombillo';
export const ceilingId='ev.proview.luz.plafon';
export const isFixture=o=>o.geometry==='box'&&o.materialRef.revision===1&&[bulbId,ceilingId].includes(o.materialRef.id);

export function fixtureSurfaces(o,world,color){
 const {lengthM:l,widthM:w,heightM:h}=o.dimensions,faces=[];
 const face=(p,c,on=false)=>faces.push({polygon:p.map(([x,y,z])=>world([x*l,y*w,z*h])),color:c,emissive:on});
 const ring=(r,z)=>Array.from({length:16},(_,i)=>[r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8),z]);
 const bridge=(a,b,c,on=false)=>a.forEach((v,i)=>{
  const j=(i+1)%a.length;face([v,a[j],b[j],b[i]],c,on)
 });
 if(o.materialRef.id===bulbId){
  // Opaque mounting rose and threaded ferrule, then the opal globe.
  const profile=[[.08,-.5],[.31,-.45],[.46,-.34],[.5,-.18],[.46,-.04],[.27,.14],[.25,.19],[.28,.20],[.28,.32],[.43,.37],[.48,.39],[.48,.5]];
  let a=ring(...profile[0]);face(a.slice().reverse(),color,true);
  for(const [i,p] of profile.entries()){
   if(!i)continue;
   const b=ring(...p);bridge(a,b,i<7?color:i===8?'#8e8062':'#384451',i<7);a=b
  }
  face(a,'#556270')
 }else{
  const rim=(r,z)=>[[-r+.04,-r,z],[r-.04,-r,z],[r,-r+.08,z],[r,r-.08,z],[r-.04,r,z],[-r+.04,r,z],[-r,r-.08,z],[-r,-r+.08,z]];
  const a=rim(.43,-.5),b=rim(.47,-.22),c=rim(.5,-.19),d=rim(.5,.39),e=rim(.46,.5);
  face(a.slice().reverse(),color,true);bridge(a,b,color,true);bridge(b,c,'#becbd1');bridge(c,d,'#4e5b66');bridge(d,e,'#8496a2');face(e,'#566675')
 }
 return faces
}

// Placement in the host's local coordinates follows tilted and rotated ceilings.
export function ceilingPosition(host,d,objects,axis){
 const size=host.dimensions,axes=['x','y','z'].map(k=>axis(host.rotation,k));
 if(size.widthM<d.widthM+.24||size.heightM<d.heightM+.3||size.lengthM<d.lengthM+.24)throw Error('La lámpara no cabe en este espacio.');
 const span=Math.min(1.8,Math.max(d.lengthM+.12,size.lengthM/4)),z=size.heightM/2-.14-d.heightM/2;
 for(let i=0;i<=objects.length;i++){
  const x=(i%2?1:-1)*Math.ceil(i/2)*span;
  if(Math.abs(x)+d.lengthM/2>size.lengthM/2-.12)break;
  const p=Object.fromEntries(['x','y','z'].map(k=>[k,host.position[k]+axes[0][k]*x+axes[2][k]*z]));
  if(!objects.some(o=>o!==host&&isFixture(o)&&Math.hypot(...['x','y','z'].map(k=>p[k]-o.position[k]))<.5*(o.dimensions.lengthM+d.lengthM)))return p
 }
 throw Error('No queda espacio en el eje del techo. Mueve una lámpara para liberar sitio.')
}
