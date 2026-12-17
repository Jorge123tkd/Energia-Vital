// Fit the light frustum to the casters, independent of the orbit camera.
export function lightMatrix(mesh,sun){
 const r=Math.hypot(sun.x,sun.y),x=r>1e-8?sun.y/r:1,y=r>1e-8?-sun.x/r:0;
 const basis=[[x,y,0],[-y*sun.z,x*sun.z,sun.x*y-sun.y*x],[-sun.x,-sun.y,-sun.z]];
 const m=new Float32Array(16);m[15]=1;
 const data=mesh.vertices;
 for(let row=0;row<3;row++){
  const [a,b,c]=basis[row];
  let min=Infinity,max=-Infinity;
  for(let i=mesh.groundCount*9;i<data.length;i+=9){
   const d=a*data[i]+b*data[i+1]+c*data[i+2];
   min=Math.min(min,d);max=Math.max(max,d);
  }
  const scale=2/(max-min+Math.max(.02,(max-min)*.02));
  m[row]=a*scale;m[4+row]=b*scale;m[8+row]=c*scale;m[12+row]=-.5*(max+min)*scale;
 }
 return m;
}
export function createSunDepth(gl,shader){
 const program=gl.createProgram();
 const vs=shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 pos; uniform mat4 sunMatrix;
 void main(){gl_Position=sunMatrix*vec4(pos,1.);}`);
 const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 void main(){}`);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const loc=gl.getUniformLocation(program,'sunMatrix'),texture=gl.createTexture(),buffer=gl.createFramebuffer();
 const target=gl.TEXTURE_2D,resolution=1536;
 gl.bindTexture(target,texture);
 gl.texStorage2D(target,1,gl.DEPTH_COMPONENT24,resolution,resolution);
 gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(target,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 gl.texParameteri(target,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,wrap,gl.CLAMP_TO_EDGE);
 gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,target,texture,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 const valid=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(target,null);
 if(!valid)throw Error('Mapa de profundidad no disponible');
 let previous=null,previousSun='',matrix;
 return {texture,update(mesh,sun,vao){
  const key=[sun.x,sun.y,sun.z].join();
  if(previous===mesh&&key===previousSun)return matrix;
  matrix=lightMatrix(mesh,sun);
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.viewport(0,0,resolution,resolution);
  gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.25,3);
  gl.useProgram(program);gl.uniformMatrix4fv(loc,false,matrix);gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLES,mesh.groundCount,mesh.count-mesh.groundCount);
  gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  previous=mesh;previousSun=key;
  return matrix;
 },dispose(){previous=null;gl.deleteTexture(texture);gl.deleteFramebuffer(buffer);gl.deleteProgram(program)}};
}
