// World-space rain. The same top-down depth texture masks drops and wet surfaces.
// No scene writes, physics data, screen overlays or CPU particle buffers.
export function rainVolume(mesh){
 const data=mesh.vertices;
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,top=0;
 for(let i=0;i<data.length;i+=9){
  x0=Math.min(x0,data[i]);y0=Math.min(y0,data[i+1]);
  x1=Math.max(x1,data[i]);y1=Math.max(y1,data[i+1]);top=Math.max(top,data[i+2])
 }
 if(!data.length)return [0,0,1,1,1];
 const span=Math.max(6,Math.min(35,Math.max(x1-x0,y1-y0)*.45));
 return [x0-2,y0-2,x1-x0+4,y1-y0+4,top+span]
}
export const exposureShader=`
 uniform highp sampler2DShadow roofDepth;
 uniform mat4 roofMatrix;
 uniform bool hasRoof;
 float exposure(vec3 pos){
  if(!hasRoof)return 1.;
  vec3 q=(roofMatrix*vec4(pos,1.)).xyz*.5+.5;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q.xy,vec2(1.))))return 1.;
  return texture(roofDepth,vec3(q.xy,min(1.,q.z-.00018)));
 }
`;
export function createRain(gl,shader){
 const program=gl.createProgram();
 const vs=shader(gl.VERTEX_SHADER,`#version 300 es
 precision highp float;
 uniform vec3 axisU,axisV,axisD;
 uniform vec4 bounds,footprint;
 uniform vec2 depthRange;
 uniform float seconds,ceiling;
 out vec3 world;
 out float fade;
 float hash(float n){return fract(sin(n*13.781)*17351.27);}
 void main(){
  float i=float(gl_VertexID/2)+1.,tail=float(gl_VertexID%2);
  float phase=fract(hash(i+5.3)-seconds*mix(5.5,8.5,hash(i+3.5))/ceiling);
  float z=phase*ceiling+tail*min(0.28,max(.065,bounds.w*.009));
  vec2 xy=footprint.xy+footprint.zw*vec2(hash(i),hash(i+1.9))+vec2(-.12,.035)*z;
  world=vec3(xy,z);
  vec3 proj=vec3(dot(world,axisU),dot(world,axisV),dot(world,axisD));
  float d=(proj.z-depthRange.x)/depthRange.y;
  gl_Position=vec4(2.*(proj.xy-bounds.xy)/bounds.zw-1.,1.-2.*d,1.);
  fade=mix(.12,.59,hash(i+2.7))*(1.-tail*.85)*mix(.6,1.,clamp(d,0.,1.));
 }`);
 const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 in vec3 world;in float fade;out vec4 frag;
 ${exposureShader}
 void main(){if(exposure(world)<.6)discard;frag=vec4(.77,.91,1.,fade);}`);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const u=Object.fromEntries(['axisU','axisV','axisD','bounds','depthRange','footprint','seconds','ceiling','roofDepth','roofMatrix','hasRoof'].map(k=>[k,gl.getUniformLocation(program,k)]));
 return {draw(camera,bounds,depth,volume,matrix,seconds,quality){
  const [x,y,w,h,z]=volume;
  gl.useProgram(program);gl.bindVertexArray(null);
  gl.uniform3fv(u.axisU,camera.u);gl.uniform3fv(u.axisV,camera.v);gl.uniform3fv(u.axisD,camera.d);
  gl.uniform4fv(u.bounds,bounds);gl.uniform2fv(u.depthRange,depth);gl.uniform4f(u.footprint,x,y,w,h);
  gl.uniform1f(u.seconds,seconds);gl.uniform1f(u.ceiling,z);gl.uniform1i(u.hasRoof,matrix?1:0);
  gl.uniform1i(u.roofDepth,2);if(matrix)gl.uniformMatrix4fv(u.roofMatrix,false,matrix);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.drawArrays(gl.LINES,0,2*Math.min(quality==='low'?1300:7500,Math.ceil(w*h*5+350)));
  gl.depthMask(true);gl.disable(gl.BLEND)
 },dispose(){gl.deleteProgram(program)}}
}
