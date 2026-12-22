import {createRain,exposureShader,rainVolume} from './rain-volume.js';
import {createSunDepth} from './sun-depth.js';
// Local WebGL2 renderer. Uses the same measured material surfaces as SVG.
import {ambientSettings,emissionSources,roomLights,lightRGB} from './ambient-view.js';
import {visualSurfaces} from './view3d.js';
import {terrainVertices,objectVertices} from './geometry.js';
const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const rad=n=>n*Math.PI/180;
export const FINISH_PATTERN=Object.freeze({original:0,steel:1,aluminum:2,wood:3,concrete:4,glass:5,paint:6});
// Inverse of the scene's XYZ Euler transform; texture stays on the part.
function localCoordinates(o){const [a,b,c]=['x','y','z'].map(k=>rad(o.rotation[k])),ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c);return p=>{const x=p.x-o.position.x,y=p.y-o.position.y,z=p.z-o.position.z,x2=x*cc+y*sc,y2=-x*sc+y*cc,x1=x2*cb-z*sb,z1=x2*sb+z*cb;return [x1,y2*ca+z1*sa,-y2*sa+z1*ca]}}
export function cameraProjection(azimuthDeg,elevationDeg){
 const a=rad(azimuthDeg),e=rad(elevationDeg),ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
 const u=[ca,sa,0],v=[-se*sa,se*ca,ce],d=[ce*sa,-ce*ca,se];
 const dot=(p,r)=>p.x*r[0]+p.y*r[1]+p.z*r[2];
 return {u,v,d,project:p=>({u:dot(p,u),v:dot(p,v),depth:dot(p,d)})};
}
export function gpuBounds(scene,camera){
 let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity,minD=Infinity,maxD=-Infinity;
 const add=p=>{const q=camera.project(p);minU=Math.min(minU,q.u);maxU=Math.max(maxU,q.u);minV=Math.min(minV,q.v);maxV=Math.max(maxV,q.v);minD=Math.min(minD,q.depth);maxD=Math.max(maxD,q.depth)};
 for(const p of terrainVertices(scene.terrain))add(p);
 for(const o of scene.objects)for(const p of objectVertices(o))add(p);
 return {minU,maxU,minV,maxV,minD,maxD};
}
// Ear clipping supports the existing simple concave terrain contours.
export function terrainTriangles(points){
 const p=points.slice(),cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 if(p.reduce((n,a,i)=>n+a.x*p[(i+1)%p.length].y-a.y*p[(i+1)%p.length].x,0)<0)p.reverse();
 const out=[];let guard=p.length*p.length;
 while(p.length>3&&guard--){let ear=false;
  for(let i=0;i<p.length;i++){
   const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];
   if(cross(a,b,c)<=1e-10)continue;
   if(p.some(q=>q!==a&&q!==b&&q!==c&&cross(a,b,q)>=-1e-10&&cross(b,c,q)>=-1e-10&&cross(c,a,q)>=-1e-10))continue;
   out.push([a,b,c]);p.splice(i,1);ear=true;break;
  }
  if(!ear)break;
 }
 if(p.length===3)out.push(p);
 return out;
}
export const GPU_QUALITY=Object.freeze(['detail','auto','low']);
export function gpuDetailPlan(scene,quality='detail',pixelsPerM=1){
 if(!GPU_QUALITY.includes(quality)||!Number.isFinite(pixelsPerM)||pixelsPerM<=0)throw Error('Calidad gráfica inválida');
 const threshold=quality==='auto'?18:quality==='low'?64:0;
 const simplified=new Set(scene.objects.filter(o=>Math.hypot(o.dimensions.lengthM,o.dimensions.widthM,o.dimensions.heightM)*pixelsPerM<threshold).map(o=>o.id));
 // Switch detail at discrete screen sizes to avoid rebuilding on every zoom tick.
 const vehicleDetail=quality==='low'?0:quality==='detail'?2:1;
 return {simplified,budget:quality==='low'?12000:60000,vehicleDetail,pixelsPerM};
}
// Only inputs that affect the geometry buffer; large reference images,
// camera positions and solar/presentation settings do not belong in this key.
function closeVehicle(o,material,plan,selection){
 return !!(plan.vehicleDetail&&material?.appearance?.detail?.style?.startsWith('vehicle')&&
  (selection.has(o.id)||o.dimensions.lengthM*plan.pixelsPerM>=(plan.vehicleDetail===2?68:125)))
}
export function gpuMeshKey(scene,library,selection,showTerrain,plan){
 const materials=new Map();
 for(const o of scene.objects){const k=o.materialRef.id+'@'+o.materialRef.revision;if(!materials.has(k)){const m=library?.get(o.materialRef.id,o.materialRef.revision)?.material;materials.set(k,m?[m.geometry,m.dimensions,m.appearance]:null)}}
 const close=scene.objects.filter(o=>{
  const info=materials.get(o.materialRef.id+'@'+o.materialRef.revision);
  return closeVehicle(o,{appearance:info?.[2]},plan,selection)
 }).map(o=>o.id);
 return JSON.stringify([close,library?.interiorId??null,showTerrain?scene.terrain:null,scene.objects,[...selection].sort(),[...materials],plan.budget,[...plan.simplified]]);
}
export function buildGpuMesh(scene,library,selection=new Set(),showTerrain=true,{plan=gpuDetailPlan(scene),cache=null}={}){
 const data=[],surface=[],ids=[''];let detailBudget=plan.budget,simplifiedCount=0,faceCount=0,cacheHits=0,cacheFaces=0;
 const nextCache=new Map(),lit=roomLights(scene,library);
 function face(p,color,id,selected=false,local=null,finish=0,emissive=false){
  const a=p[0],b=p[1],c=p[2],u=[b.x-a.x,b.y-a.y,b.z-a.z],v=[c.x-a.x,c.y-a.y,c.z-a.z],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n)||1;
  const shade=.57+.43*Math.abs((n[0]*.3+n[1]*.4+n[2]*.866)/len),base=rgb(color),col=base.map((x,i)=>selected?Math.min(1,x*shade*.92+[1,.68,.12][i]*.08):x*shade);
  const pick=[(id&255)/255,((id>>8)&255)/255,((id>>16)&255)/255];
  for(let i=1;i<p.length-1;i++)for(const q of [p[0],p[i],p[i+1]]){data.push(q.x,q.y,q.z,...col,...pick);surface.push(...(local?local(q):[0,0,0]),finish+Number(emissive)*8)}
 }
 if(showTerrain)for(const tri of terrainTriangles(terrainVertices(scene.terrain)))face(tri,'#345349',0);
 const groundCount=data.length/9;
 for(const o of scene.objects){
  const id=ids.push(o.id)-1,original=library?.get(o.materialRef.id,o.materialRef.revision,o.id)?.material,m=detailBudget>0&&(!plan.simplified.has(o.id)||o.id===library?.interiorId)?original:null;
  const detailed=closeVehicle(o,m,plan,selection);
  const key=cache?JSON.stringify([detailed,o,m?.geometry,m?.dimensions,m?.appearance]):null,entry=cache?.get(o.id);
  let faces=entry&&entry.key===key?entry.faces:visualSurfaces(o,m,detailed);
  if(entry&&entry.key===key)cacheHits++;
  if(faces.length>detailBudget&&m){faces=visualSurfaces(o,null);simplifiedCount++;}
  else if(!m&&original)simplifiedCount++;
  else if(cache&&cacheFaces+faces.length<=30000){nextCache.set(o.id,{key,faces});cacheFaces+=faces.length}
  detailBudget-=faces.length;faceCount+=faces.length;
  const style=m?.appearance?.detail?.style;
  const coating=style==='container'||style==='fuelContainer'||style?.startsWith('vehicle')?'paint':m?.category==='steel'?'steel':null;
  const finish=FINISH_PATTERN[o.visual?.finish??coating]??0,local=finish||m?.geometry==='pvModule'||style==='window'?localCoordinates(o):null;
  for(const f of faces){
   const light=f.emissive?o.visual?.light:f.windowPane?lit.get(o.id):null;
   const glow=light?.intensity?lightRGB(light):null;
   // Custom luminous faces store their RGB in the unused local pattern slot.
   const mode=glow?3:light?0:f.emissive?1:f.windowPane&&lit.has(o.id)?2:0;
   face(f.polygon,f.color,id,selection.has(o.id),glow?()=>glow:local,glow?0:FINISH_PATTERN[f.finish]??finish,mode);
  }
 }
 if(cache){cache.clear();for(const [id,entry] of nextCache)cache.set(id,entry)}
 return {groundCount,vertices:new Float32Array(data),surface:new Float32Array(surface),ids,count:data.length/9,stats:{objects:scene.objects.length,faceCount,simplifiedCount,cacheHits,cacheFaces}};
}
export function createGpuViewport(canvas){
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL2 no disponible');
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(message)}return s};
 const vs=shader(gl.VERTEX_SHADER,`#version 300 es
 precision highp float;
 layout(location=0) in vec3 pos;layout(location=1) in vec3 col;layout(location=2) in vec3 pick;layout(location=3) in vec4 surface;
 uniform vec3 axisU,axisV,axisD;uniform vec4 bounds;uniform vec2 depthRange;
 uniform bool picking;out vec3 color;out vec2 worldXY;out float worldZ;out vec3 lightCoord;uniform mat4 sunMatrix;flat out int ground;out vec3 localPos;flat out int finish;flat out int emissive;
 void main(){float u=dot(pos,axisU),v=dot(pos,axisV),d=dot(pos,axisD);gl_Position=vec4((u-bounds.x)/bounds.z*2.0-1.0,(v-bounds.y)/bounds.w*2.0-1.0,1.0-2.0*(d-depthRange.x)/depthRange.y,1.0);color=picking?pick:col;worldXY=pos.xy;worldZ=pos.z;lightCoord=(sunMatrix*vec4(pos,1.)).xyz*.5+.5;localPos=surface.xyz;int flags=int(surface.w+.5);finish=flags%8;emissive=flags/8;ground=all(equal(pick,vec3(0.0)))?1:0;}`);
 const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;in vec3 color;in vec2 worldXY;in float worldZ;in vec3 lightCoord;uniform highp sampler2DShadow sunDepth;flat in int ground;
 in vec3 localPos;flat in int finish;flat in int emissive;uniform vec3 ambientTint;uniform float lampEmission;uniform bool sunlight;uniform bool picking;uniform bool hasReference;uniform bool showFinishes;
 uniform int lampCount;uniform vec4 lampSources[16];uniform vec3 lampHue[16];uniform vec4 referenceBounds;uniform float referenceOpacity;uniform float referenceRotation;uniform sampler2D referenceTexture;out vec4 result;
 // Analytic texture in local metres, with frequency attenuation at a distance.
 uniform float rainTime;
 uniform bool raining;
 uniform vec3 eye;
 ${exposureShader}
 float hashCell(vec2 p){return fract(sin(dot(p,vec2(41.31,73.77)))*12345.67);}
 float noiseAt(vec2 uv){
  vec2 a=floor(uv),f=fract(uv);f=f*f*(3.-2.*f);
  return mix(mix(hashCell(a),hashCell(a+vec2(1,0)),f.x),mix(hashCell(a+vec2(0,1)),hashCell(a+vec2(1,1)),f.x),f.y);
 }
 vec3 coat(vec3 base,vec3 p,vec3 n,float layer){
  float up=abs(n.z),angle=max(.0,dot(n,eye));
  float rim=pow(1.-clamp(angle,0.,1.),3.);
  vec3 reflectDir=reflect(-eye,n);
  vec3 sky=mix(vec3(.24,.31,.36),vec3(.74,.85,.92),smoothstep(-.22,.91,reflectDir.z));
  float glint=pow(max(0.,dot(reflectDir,normalize(vec3(-.4,.25,.88)))),24.);
  if(!raining)return mix(base,sky,layer*(.24+.76*rim))+vec3(glint*layer*.48);
  float outside=exposure(p);
  vec2 st=p.xy;
  float puddle=smoothstep(.38,.8,noiseAt(st*.84)+noiseAt(st*3.2)*.18);
  // Stagger impacts in space and time. A full grid of synchronous circles looks tiled.
  vec2 cell=mat2(.8,-.6,.6,.8)*st*2.8;
  vec2 id=floor(cell);
  vec2 impact=.24+.52*vec2(hashCell(id+3.7),hashCell(id+8.2));
  float age=fract(rainTime*(.47+.26*hashCell(id+18.))+hashCell(id)) * 3.8;
  float dist=length(fract(cell)-impact)-age*.19;
  float aa=min(.08,fwidth(dist));
  float ripple=(1.-smoothstep(.005,.024+aa,abs(dist)))*max(0.,1.-age)*clamp(1.-length(fwidth(cell))*2.,0.,1.);
  float drops=noiseAt(vec2((p.x+p.y)*95.,(p.z+rainTime*.73)*4.));
  float horizontal=smoothstep(.56,.93,up);
  float amount=outside*mix(.19+.36*smoothstep(.52,.87,drops),.62+.35*puddle,horizontal);
  vec3 wet=mix(base*(1.-.41*amount),sky,clamp(.13*layer+amount*(.10+.42*rim+.23*puddle),0.,.78));
  return wet+vec3(.78,.92,1.)*amount*(glint*.42+ripple*.29*horizontal);
 }
 float wave(float x){float width=fwidth(x);return sin(x)*clamp(1.0-width*.5,0.0,1.0);}
 float finishTone(vec3 p,int kind){
  float grain=wave(p.y*180.0+p.z*170.0+2.5*wave(p.x*12.0));
  if(kind==1)return 1.0+.09*grain+.04*wave(p.x*20.0);
  if(kind==2)return 1.0+.055*grain+.06*wave((p.y+p.z)*6.0);
  if(kind==3)return 1.0+.18*wave((p.y+p.z)*70.0+3.0*wave(p.x*7.0))+.07*wave((p.y+p.z)*155.0+wave(p.x*19.0));
  if(kind==4)return 1.0+.085*wave(p.x*97.0+p.y*113.0+p.z*131.0)*wave(p.x*123.0-p.y*81.0+p.z*71.0)+.06*wave((p.x+p.y+p.z)*25.0);
  if(kind==5)return 1.0+.14*wave((p.x+p.y+p.z)*4.5);
  if(kind==6)return 1.0+.025*grain;
  return 1.0;
 }
 void main(){

  if(picking){result=vec4(color,1.0);return;}
  vec2 d=worldXY-referenceBounds.xy-referenceBounds.zw*0.5;float a=referenceRotation;
  vec2 uv=(mat2(cos(a),-sin(a),sin(a),cos(a))*d)/referenceBounds.zw+0.5;
  if(hasReference&&ground==1&&all(greaterThanEqual(uv,vec2(0.0)))&&all(lessThanEqual(uv,vec2(1.0))))result=vec4(mix(color,texture(referenceTexture,vec2(uv.x,1.0-uv.y)).rgb,referenceOpacity),1.0);
  else {vec3 shaded=color*(showFinishes?finishTone(localPos,finish):1.0);result=vec4(clamp(mix(shaded*ambientTint,shaded,min(1.,float(emissive))*lampEmission),0.0,1.0),1.0);}
  vec3 pos3=vec3(worldXY,worldZ);
  vec3 normal=cross(dFdx(pos3),dFdy(pos3));
  normal=length(normal)>1.e-12?normalize(normal):eye;
  if(dot(normal,eye)<0.)normal=-normal;
  float layer=showFinishes?(finish==5?.68:finish==1?.39:finish==2?.47:finish==6?.17:finish==3?.06:0.):0.;
  if(raining||layer>0.)result.rgb=coat(result.rgb,pos3,normal,layer*min(1.,ambientTint.g*1.2));
  if(lampEmission>0.0){
   vec3 illumination=vec3(0.);
   for(int i=0;i<16;i++){if(i>=lampCount)break;vec4 p=lampSources[i];if(worldZ>p.z+.08)continue;
    float f=max(0.0,1.0-length(vec3(worldXY,worldZ)-p.xyz)/p.w);illumination+=lampHue[i]*f*f*(.18+.82*abs(dot(normal,normalize(p.xyz-pos3+vec3(.0001)))));}
   result.rgb=clamp(result.rgb+(result.rgb+vec3(.18,.14,.09))*min(vec3(2.8),illumination*3.4),0.,1.);
   if(emissive==3)result.rgb=clamp(localPos,0.,1.);
   if(emissive==1)result.rgb=vec3(1.,.94,.74);
   if(emissive==2)result.rgb=mix(vec3(.84,.51,.21),vec3(1.,.87,.58),.56+.22*normal.z+.14*sin(worldZ*2.));
  }
  if(sunlight&&all(greaterThanEqual(lightCoord,vec3(0.)))&&all(lessThanEqual(lightCoord.xy,vec2(1.)))){
   float lit=texture(sunDepth,vec3(lightCoord.xy,min(1.,lightCoord.z-.000012)));
   result.rgb*=mix(vec3(.48,.53,.61),vec3(1.),lit);
  }
 }`);
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const buffer=gl.createBuffer(),surfaceBuffer=gl.createBuffer(),vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
 gl.bindBuffer(gl.ARRAY_BUFFER,surfaceBuffer);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,4,gl.FLOAT,false,16,0);
 const light=createSunDepth(gl,shader);
 let sun=null,roof=null,rain=null,frame=null,lastFrame=0;
 const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 function schedule(){
  if(frame!==null||reduced?.matches||disposed||canvas.hidden||!canvas.isConnected||last?.ambient.mode!=='rain')return;
  frame=requestAnimationFrame(now=>{
   frame=null;
   if(disposed||!canvas.isConnected||canvas.hidden||reduced?.matches||last?.ambient.mode!=='rain')return;
   if(now-lastFrame>=(last.quality==='low'?80:40)){lastFrame=now;draw()}else schedule()
  })
 }
 const loc=Object.fromEntries(['eye','raining','rainTime','roofMatrix','roofDepth','hasRoof','sunMatrix','sunDepth','sunlight','ambientTint','lampEmission','lampCount','lampSources[0]','lampHue[0]','showFinishes','axisU','axisV','axisD','bounds','depthRange','picking','hasReference','referenceBounds','referenceTexture','referenceOpacity','referenceRotation'].map(k=>[k,gl.getUniformLocation(program,k)]));
 let mesh=null,lastKey='',last=null,referenceData='',referenceReady=false,disposed=false,rebuilds=0;const faceCache=new Map();const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([52,83,73,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 function loadReference(ref){const data=ref?.data??'';if(data===referenceData)return;referenceData=data;referenceReady=false;if(!data)return;const image=new Image();image.onload=()=>{if(disposed||gl.isContextLost()||referenceData!==data)return;gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);referenceReady=true;draw()};image.src=data;}
 function draw(picking=false){
  if(!last||!mesh||gl.isContextLost())return;
  const {camera,viewBox,depth}=last,ratio=Math.min(2,globalThis.devicePixelRatio||1),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  // Match SVG xMidYMid meet exactly, including letterboxing.
  const [x,y,bw,bh]=viewBox,scale=Math.min(w/bw,h/bh),vw=w/scale,vh=h/scale;
  const wet=!picking&&last.ambient.mode==='rain';
  const seconds=reduced?.matches?0:performance.now()*.001;
  if(wet&&!rain){rain=createRain(gl,shader);roof=createSunDepth(gl,shader)}
  const roofMatrix=wet&&mesh.count>mesh.groundCount?roof.update(mesh,{x:0,y:0,z:1},vao):null;
  const matrix=!picking&&sun&&mesh.count>mesh.groundCount?light.update(mesh,sun,vao):null;
  gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.disable(gl.DITHER);gl.disable(gl.CULL_FACE);
  gl.clearColor(...(picking?[0,0,0,1]:[0,0,0,0]));gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);gl.bindVertexArray(vao);gl.uniform3fv(loc.axisU,camera.u);gl.uniform3fv(loc.axisV,camera.v);gl.uniform3fv(loc.axisD,camera.d);
  gl.uniform4f(loc.bounds,x-(vw-bw)/2,-y-bh-(vh-bh)/2,vw,vh);gl.uniform2f(loc.depthRange,depth[0],depth[1]);gl.uniform1i(loc.picking,picking?1:0);gl.uniform1i(loc.showFinishes,last.showFinishes?1:0);gl.uniform3fv(loc.ambientTint,last.ambient.tint);gl.uniform1f(loc.lampEmission,last.ambient.emission);gl.uniform1i(loc.lampCount,last.lamps.length);if(last.lamps.length){gl.uniform4fv(loc["lampSources[0]"],last.lamps.flatMap(l=>l.position));gl.uniform3fv(loc["lampHue[0]"],last.lamps.flatMap(l=>lightRGB(l.light)))}const ref=last.reference;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(loc.referenceTexture,0);gl.uniform1i(loc.hasReference,ref&&referenceReady?1:0);gl.uniform4f(loc.referenceBounds,ref?.x??0,ref?.y??0,ref?.widthM??1,ref?.heightM??1);gl.uniform1f(loc.referenceOpacity,ref?.opacity??1);gl.uniform1f(loc.referenceRotation,(ref?.rotation??0)*Math.PI/180);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,light.texture);gl.uniform1i(loc.sunDepth,1);gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(loc.sunlight,matrix?1:0);if(matrix)gl.uniformMatrix4fv(loc.sunMatrix,false,matrix);
  gl.uniform3fv(loc.eye,camera.d);gl.uniform1f(loc.rainTime,seconds);gl.uniform1i(loc.raining,wet?1:0);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,roof?.texture??light.texture);gl.uniform1i(loc.roofDepth,2);gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(loc.hasRoof,roofMatrix?1:0);if(roofMatrix)gl.uniformMatrix4fv(loc.roofMatrix,false,roofMatrix);
  gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  if(wet){
   mesh.rainBox??=rainVolume(mesh);
   rain.draw(camera,[x-(vw-bw)/2,-y-bh-(vh-bh)/2,vw,vh],depth,mesh.rainBox,roofMatrix,seconds,last.quality);
   schedule()
  }
 }
 return {render(scene,library,selection,showTerrain,camera,viewBox,depth,referenceView='axon',showFinishes=true,ambient=ambientSettings(),quality='detail'){
  if(gl.isContextLost())throw Error('Contexto gráfico perdido');
  const pixels=Math.max(1e-9,Math.min(canvas.clientWidth/viewBox[2],canvas.clientHeight/viewBox[3])),plan=gpuDetailPlan(scene,quality,pixels),key=gpuMeshKey(scene,library,selection,showTerrain,plan);
  if(key!==lastKey){mesh=buildGpuMesh(scene,library,selection,showTerrain,{plan,cache:faceCache});rebuilds++;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,surfaceBuffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.surface,gl.STATIC_DRAW);lastKey=key}
  last={camera,viewBox,depth,showFinishes,ambient,quality,lamps:ambient.emission?emissionSources(scene,library):[],reference:showTerrain&&['top','axon'].includes(referenceView)?scene.references?.top??null:null};loadReference(last.reference);draw();return {...mesh.stats,rebuilds,vertices:mesh.count,bufferBytes:mesh.vertices.byteLength+mesh.surface.byteLength};
 },setShadows(direction){
  if(!direction&&!sun)return;
  if(direction&&sun&&sun.x===direction.x&&sun.y===direction.y&&sun.z===direction.z)return;
  sun=direction;draw();
 },pick(clientX,clientY){
  const r=canvas.getBoundingClientRect();if(!last||!r.width||!r.height)return '';
  draw(true);const pixel=new Uint8Array(4),x=Math.floor((clientX-r.left)*canvas.width/r.width),y=canvas.height-1-Math.floor((clientY-r.top)*canvas.height/r.height);
  if(x>=0&&x<canvas.width&&y>=0&&y<canvas.height)gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  draw();return mesh.ids[pixel[0]+256*pixel[1]+65536*pixel[2]]||'';
 },dispose(){disposed=true;if(frame!==null)cancelAnimationFrame(frame);rain?.dispose();roof?.dispose();faceCache.clear();light.dispose();gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteBuffer(surfaceBuffer);gl.deleteVertexArray(vao);gl.deleteProgram(program)}};
}
