// Orthographic navigation is independent of the document and undo stack.
// Keep a world-space pivot, not a 2D offset from changing projected bounds.
const axes=['x','y','z'];
export const MIN_ZOOM=.125,MAX_ZOOM=128;
const clamp=n=>Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,n));
function offset(p,camera,du,dv,depth=0){
 return Object.fromEntries(axes.map((k,i)=>[k,p[k]+du*camera.u[i]+dv*camera.v[i]+depth*camera.d[i]]));
}
export function fitFrame(camera,b,width,height){
 const pad=Math.max(b.maxU-b.minU,b.maxV-b.minV,1)*.12;
 const scale=Math.min(width/(b.maxU-b.minU+2*pad),height/(b.maxV-b.minV+2*pad));
 const target=offset({x:0,y:0,z:0},camera,(b.minU+b.maxU)/2,(b.minV+b.maxV)/2,(b.minD+b.maxD)/2);
 return {target,scale,zoom:1};
}
export function cameraBox(frame,camera,width,height){
 const center=camera.project(frame.target),w=width/(frame.scale*frame.zoom),h=height/(frame.scale*frame.zoom);
 return [center.u-w/2,-center.v-h/2,w,h];
}
// Coordinates in CSS pixels relative to the center. Keep the model point
// under 'from' under 'to' even at a zoom limit or with simultaneous pan.
export function navigateFrame(frame,camera,from,to,ratio=1){
 const zoom=clamp(frame.zoom*ratio),a=1/(frame.scale*frame.zoom),b=1/(frame.scale*zoom);
 return {...frame,zoom,target:offset(frame.target,camera,from.x*a-to.x*b,to.y*b-from.y*a)};
}
export function atDepth(frame,camera,point){
 const delta=camera.project(point).depth-camera.project(frame.target).depth;
 return {...frame,target:offset(frame.target,camera,0,0,delta)};
}
export function focusFrame(frame,points,width,height){
 // The bounding sphere keeps all faces visible during an orbit, even if
 // a long part is viewed end-on when focus is requested.
 const target={};
 for(const k of axes){
  let lo=Infinity,hi=-Infinity;
  for(const p of points){lo=Math.min(lo,p[k]);hi=Math.max(hi,p[k])}
  target[k]=(lo+hi)/2;
 }
 let radius=.005;
 for(const p of points)radius=Math.max(radius,Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z));
 return {...frame,target,zoom:clamp(Math.min(width,height)*.39/(radius*frame.scale))};
}
