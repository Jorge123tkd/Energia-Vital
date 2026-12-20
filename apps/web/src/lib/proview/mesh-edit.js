// Indexed boundaries keep a midpoint shared by the two incident faces.
// Face winding and limits are checked on import as well as on each edit.
const fail=()=>{throw Error('Malla no válida o demasiado grande (máximo 512 vértices)')};
const key=(i,j)=>i<j?i+':'+j:j+':'+i;
export function checkedFaces(faces,count){
 if(!Array.isArray(faces)||faces.length<4||faces.length>1024||count<4||count>512)fail();
 const directions=new Set(),used=new Set();
 const result=faces.map(f=>{
  if(!Array.isArray(f)||f.length<3||f.length>512||new Set(f).size!==f.length)fail();
  for(let k=0;k<f.length;k++){
   const i=f[k],j=f[(k+1)%f.length],s=i+':'+j;
   if(!Number.isInteger(i)||i<0||i>=count||directions.has(s)||directions.size>=4096)fail();
   directions.add(s);used.add(i);
  }
  return [...f];
 });
 if(used.size!==count)fail();
 for(const edge of directions)if(!directions.has(edge.split(':').reverse().join(':')))fail();
 return result;
}
export function boundaries(kind,count,faces){
 if(kind==='mesh')return faces;
 if(kind==='cage')return [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
 const cone=kind==='cone',n=cone?count-1:count/2,ring=Array.from({length:n},(_,i)=>i);
 return [[...ring].reverse(),...(cone?[]:[ring.map(i=>i+n)]),...ring.map(i=>{
  const j=(i+1)%n;return cone?[i,j,n]:[i,j,n+j,n+i];
 })];
}
export function edgePairs(faces){
 return faces.flatMap(f=>f.flatMap((i,k)=>{const j=f[(k+1)%f.length];return i<j?[[i,j]]:[]}));
}
// A quad ring advances across the opposite edge of each incident face.
// Stop at triangles/ngons rather than guessing a path across a pole.
export function edgeRing(faces,start){
 if(!Array.isArray(start)||start.length!==2)fail();
 const incident=new Map();
 for(const face of faces)for(let i=0;i<face.length;i++){
  const k=key(face[i],face[(i+1)%face.length]);
  if(!incident.has(k))incident.set(k,[]);
  if(face.length===4)incident.get(k).push([face[(i+2)%4],face[(i+3)%4]]);
 }
 const origin=key(...start);
 if(!incident.has(origin))fail();
 const found=new Set([origin]),queue=[origin];
 for(let i=0;i<queue.length;i++)for(const pair of incident.get(queue[i])){
  const k=key(...pair);if(!found.has(k)){found.add(k);queue.push(k)}
 }
 return edgePairs(faces).filter(pair=>found.has(key(...pair)));
}
export function insertVertices(source,action){
 const points=source.points.map(p=>[...p]),n=points.length,faces=boundaries(source.kind,n,source.faces);
 const center=ids=>points.push([0,1,2].map(k=>ids.reduce((s,i)=>s+points[i][k],0)/ids.length))-1;
 let output;
 if(action.face!==undefined){
  if(!Number.isInteger(action.face)||!faces[action.face])fail();
  const f=faces[action.face],id=center(f);
  output=faces.flatMap((s,k)=>k===action.face?s.map((a,i)=>[a,s[(i+1)%s.length],id]):[s]);
 }else{
  const selected=new Set(action.vertices),ring=action.ring?new Set(edgeRing(faces,action.ring).map(pair=>key(...pair))):null,mid=new Map();
  for(const [i,j] of edgePairs(faces)){
   if(ring?!ring.has(key(i,j)):!selected.has(i)||!selected.has(j))continue;
   if(points.length>=512)fail();
   mid.set(key(i,j),center([i,j]));
  }
  if(!mid.size)throw Error('Selecciona dos vértices vecinos o pulsa Todos');
  output=faces.flatMap(f=>{
   const cuts=f.map((a,i)=>mid.get(key(a,f[(i+1)%f.length])));
   if(ring&&f.length===4){
    const i=cuts.findIndex(v=>v!==undefined);
    if(i>=0&&cuts[(i+2)%4]!==undefined&&cuts.filter(v=>v!==undefined).length===2){
     const [a,b,c,d]=Array.from({length:4},(_,k)=>f[(i+k)%4]),m=cuts[i],n=cuts[(i+2)%4];
     return [[a,m,n,d],[m,b,c,n]];
    }
   }
   return [f.flatMap((a,i)=>cuts[i]===undefined?[a]:[a,cuts[i]])];
  });
 }
 return {kind:'mesh',points,faces:checkedFaces(output,points.length)};
}
export function meshSurfaces(vertices,faces,color){
 const out=[];
 for(const f of faces){
  const points=f.map(i=>vertices[i]);
  if(points.length===3){out.push({polygon:points,color});continue}
  const center=Object.fromEntries(['x','y','z'].map(k=>[k,points.reduce((s,p)=>s+p[k],0)/points.length]));
  points.forEach((p,i)=>out.push({polygon:[p,points[(i+1)%points.length],center],color}));
 }
 return out;
}

// Dissolve vertices while retaining a closed, oriented surface. First merge
// cuts between two selected vertices (e.g. an inserted ring); otherwise
// remove a shared edge midpoint or reconstruct a simple incident-face boundary.
// Reject ambiguous fans/degenerate solids atomically rather than leaving holes.
export function dissolveVertices(source,indices){
 const points=source.points.map(p=>[...p]),wanted=new Set(indices);
 if(!wanted.size||[...wanted].some(i=>!Number.isInteger(i)||!points[i])||points.length-wanted.size<4)throw Error('Conserva al menos cuatro vértices de una forma cerrada');
 let faces=boundaries(source.kind,points.length,source.faces).map(f=>[...f]);
 const edgeIndex=(f,a,b)=>f.findIndex((v,i)=>v===a&&f[(i+1)%f.length]===b);
 const path=(f,i)=>Array.from({length:f.length-1},(_,k)=>f[(i+1+k)%f.length]);
 for(const [a,b] of edgePairs(faces)){
  if(!wanted.has(a)||!wanted.has(b))continue;
  const i=faces.findIndex(f=>edgeIndex(f,a,b)>=0),j=faces.findIndex(f=>edgeIndex(f,b,a)>=0);
  if(i<0||j<0||i===j)continue;
  const x=faces[i],y=faces[j],merged=[...path(x,edgeIndex(x,a,b)),...path(y,edgeIndex(y,b,a))];
  // path skips last edge's endpoint, so the combined polygon has exactly
  // the vertices of the two faces minus the duplicate shared endpoints.
  if(new Set(merged).size!==merged.length)continue;
  faces=faces.filter((_,k)=>k!==i&&k!==j).concat([merged]);
 }
 const remap=(fs,removed)=>{
  const keep=points.map((_,i)=>i).filter(i=>!removed.has(i)),map=new Map(keep.map((v,i)=>[v,i]));
  const result=fs.map(f=>f.filter(v=>!removed.has(v)).map(v=>map.get(v)));
  return {kind:'mesh',points:keep.map(i=>points[i]),faces:checkedFaces(result,keep.length)};
 };
 try{return remap(faces,wanted)}catch{}
 // A centre or corner can be dissolved by a single simple polygon replacing
 // its ordered fan. Shared internal edges cancel in opposite directions.
 for(const vertex of wanted){
  const incident=faces.filter(f=>f.includes(vertex));
  if(!incident.length)continue;
  const candidate=faces.map(f=>f.filter(v=>v!==vertex));
  // Degree-two edge midpoint remains present in the adjacent polygon edges.
  const removed=new Set(points.map((_,i)=>i).filter(i=>!candidate.some(f=>f.includes(i))));
  try{remap(candidate,removed);faces=candidate;continue}catch{}
  const edges=new Map();
  for(const f of incident)for(let i=0;i<f.length;i++){
   const a=f[i],b=f[(i+1)%f.length];
   if(a===vertex||b===vertex)continue;
   if(edges.has(b+':'+a))edges.delete(b+':'+a);else edges.set(a+':'+b,[a,b]);
  }
  const next=new Map();
  for(const [a,b] of edges.values()){if(next.has(a))throw Error('No se puede disolver esta unión sin abrir la malla');next.set(a,b)}
  const start=next.keys().next().value,ring=[];let cursor=start;
  while(next.has(cursor)&&!ring.includes(cursor)){ring.push(cursor);cursor=next.get(cursor)}
  if(cursor!==start||ring.length!==next.size||ring.length<3)throw Error('No se puede disolver esta unión sin abrir la malla');
  faces=faces.filter(f=>!f.includes(vertex)).concat([ring]);
 }
 try{return remap(faces,wanted)}catch{throw Error('La selección eliminaría una cara necesaria; prueba menos vértices')}
}
