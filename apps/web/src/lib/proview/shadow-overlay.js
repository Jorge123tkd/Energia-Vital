// Software depth test for the SVG and precision views. The first pass stores
// nearest light-facing depths. The second resolves visible recipients per pixel.
import {lightMatrix} from './sun-depth.js';
import {buildGpuMesh} from './gpu-viewport.js';
function raster(a,b,c,w,h,visit){
 const x1=b[0]-a[0],y1=b[1]-a[1],x2=c[0]-a[0],y2=c[1]-a[1],det=x1*y2-y1*x2;
 if(Math.abs(det)<1e-7)return;
 const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
 const top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),bottom=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
  const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*y2-dy*x2)/det,v=(dy*x1-dx*y1)/det;
  if(u>=0&&v>=0&&u+v<=1)visit(y*w+x,1-u-v,u,v);
 }
}
export function shadowMask(scene,library,showTerrain,sun,cam,box,w,h){
 const pixels=new Uint8ClampedArray(w*h*4);
 if(!scene.objects.length)return pixels;
 const mesh=buildGpuMesh(scene,library,new Set(),showTerrain);
 const m=lightMatrix(mesh,sun),N=768,depth=new Float32Array(N*N).fill(Infinity),zBuffer=new Float32Array(w*h).fill(-Infinity);
 const v=mesh.vertices,scale=Math.min(w/box[2],h/box[3]);
 function point(i,view){
  const x=v[i],y=v[i+1],z=v[i+2],q=k=>x*m[k]+y*m[k+4]+z*m[k+8]+m[k+12];
  const p=[(q(0)+1)*N/2,(q(1)+1)*N/2,q(2)];
  if(!view)return p;
  const c=cam.project({x,y,z});
  return [w/2+(c.u-box[0]-box[2]/2)*scale,h/2+(-c.v-box[1]-box[3]/2)*scale,c.depth,...p];
 }
 for(let i=mesh.groundCount*9;i<v.length;i+=27){
  const a=point(i),b=point(i+9),c=point(i+18);
  raster(a,b,c,N,N,(k,t,u,r)=>{depth[k]=Math.min(depth[k],t*a[2]+u*b[2]+r*c[2])});
 }
 for(let i=0;i<v.length;i+=27){
  const a=point(i,true),b=point(i+9,true),c=point(i+18,true);
  raster(a,b,c,w,h,(k,t,u,r)=>{
   const at=j=>a[j]*t+b[j]*u+c[j]*r;
   const z=at(2);if(z<zBuffer[k])return;
   zBuffer[k]=z;pixels[k*4+3]=0;
   const x=Math.floor(at(3)),y=Math.floor(at(4));
   if(x<1||y<1||x>=N-1||y>=N-1)return;
   const j=y*N+x;
   if(at(5)>.00015+Math.max(depth[j],depth[j+1],depth[j-1],depth[j+N],depth[j-N])){
    pixels[k*4]=9;pixels[k*4+1]=19;pixels[k*4+2]=30;pixels[k*4+3]=119;
   }
  });
 }
 return pixels;
}
