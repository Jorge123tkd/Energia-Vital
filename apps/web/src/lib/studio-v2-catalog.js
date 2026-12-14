// V2 catalog controller: no workspace snapshot, no dossier mutation, no V1 fallback.
// The caller must supply an authenticated, generation-scoped transport and persist
// pendingOperation before transmitting if restart recovery is required.
const clone=v=>JSON.parse(JSON.stringify(v));
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const rev=v=>typeof v==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(v);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const kinds=['library','templates'];
function check(value){
 if(!obj(value)||Object.keys(value).sort().join(',')!=='library,templates'||!Array.isArray(value.library)||!Array.isArray(value.templates)||value.library.length>10000||value.templates.length>2000)throw Error('Catálogo inválido');
 if(new TextEncoder().encode(JSON.stringify(value)).length>8*1024*1024)throw Error('Catálogo excede límite');
 for(const kind of kinds){
  const seen=new Set();
  for(const row of value[kind]){
   if(!obj(row)||typeof row.id!=='string'||!row.id||seen.has(row.id))throw Error('Identificador de catálogo inválido o duplicado');
   seen.add(row.id);
  }
 }
 return value;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createCatalogSession({generation,request,newId=()=>globalThis.crypto.randomUUID()}){
 if(!id(generation)||typeof request!=='function')throw Error('Generación o transporte inválido');
 let current=null,draft=null,pending=null,busy=false,blocked=false,closed=false,changedSinceLoad=false;
 const path='/v2/engineering/globals/catalog?generation='+encodeURIComponent(generation);
 const assertOpen=()=>{if(closed)throw Error('Sesión de catálogo cerrada')};
 const inspect=()=>({generation,revision:current?.revision??null,value:draft?clone(draft):null,dirty:changedSinceLoad,pendingOperation:pending?clone(pending):null,busy,blocked,closed});
 async function load(){
  assertOpen();if(busy||pending||changedSinceLoad)throw Error('Hay cambios locales sin resolver');
  busy=true;
  try{
   const data=await request(path,{method:'GET'});
   assertOpen();
   if(!data||data.generation!==generation||data.kind!=='catalog'||!rev(data.revision))throw Error('Respuesta de catálogo inválida');
   const value=clone(check(data.value));current={revision:data.revision,value};draft=clone(value);blocked=false;
  }catch(e){if([401,403,409].includes(e?.code??e?.status))blocked=true;throw e}finally{busy=false}
  return inspect();
 }
 function edit(kind,action,rowOrId){
  assertOpen();if(!current||busy||pending||blocked)throw Error('Catálogo no disponible para edición');
  if(!kinds.includes(kind)||!['create','update','delete'].includes(action))throw Error('Operación de catálogo inválida');
  const next=clone(draft),rows=next[kind],rowId=action==='delete'?rowOrId:rowOrId?.id;
  if(typeof rowId!=='string'||!rowId)throw Error('Identificador requerido');
  const i=rows.findIndex(x=>x.id===rowId);
  if(action==='create'){if(i!==-1)throw Error('Identificador existente');rows.push(clone(rowOrId))}
  else {if(i===-1)throw Error('Referencia inexistente');if(action==='delete')rows.splice(i,1);else rows[i]=clone(rowOrId)}
  if(kind==='library'&&draft.library.some(r=>r.proviewFormat==='ev-proview-shared-v1'&&!next.library.some(n=>n.id===r.id&&equal(n,r))))throw Error('Referencia compartida de ProView protegida');
  check(next);draft=next;changedSinceLoad=!equal(draft,current.value);return inspect();
 }
 // A batch from an existing form is one draft change, not N remote writes.
 function replaceCollection(kind,rows){
  assertOpen();if(!current||busy||pending||blocked)throw Error('Catálogo no disponible para edición');
  if(!kinds.includes(kind)||!Array.isArray(rows))throw Error('Colección inválida');
  const next=clone(draft);next[kind]=clone(rows);check(next);
  if(kind==='library'&&draft.library.some(r=>r.proviewFormat==='ev-proview-shared-v1'&&!next.library.some(n=>n.id===r.id&&equal(n,r))))throw Error('Referencia compartida de ProView protegida');
  draft=next;changedSinceLoad=!equal(draft,current.value);return inspect();
 }
 // Restore only a previously persisted exact operation, never manufacture a new
 // revision from an uncertain acknowledgement. The caller authenticates scope.
 function restorePending(operation){
  assertOpen();if(busy||current||draft||pending||blocked)throw Error('Se requiere una sesión nueva');
  if(!obj(operation)||Object.keys(operation).sort().join(',')!=='expected,operationId,revision,value'||!rev(operation.expected)||!rev(operation.revision)||operation.expected===operation.revision||operation.revision==='uninitialized-v2'||!id(operation.operationId)||operation.operationId==='migration')throw Error('Operación pendiente inválida');
  const value=clone(check(operation.value));pending=clone(operation);
  current={revision:operation.expected,value:null};draft=value;changedSinceLoad=true;return inspect();
 }
 function prepare(){
  assertOpen();if(!current||busy||blocked)throw Error('Catálogo no disponible para guardado');
  if(pending)return clone(pending);
  if(!changedSinceLoad)return null;
  const operationId=newId(),revision=newId();
  if(!id(operationId)||operationId==='migration'||!rev(revision)||revision===current.revision||revision==='uninitialized-v2')throw Error('Identificador de operación inválido');
  pending={expected:current.revision,revision,operationId,value:clone(draft)};return clone(pending);
 }
 async function send(){
  assertOpen();if(busy||blocked||!pending)throw Error('No hay operación preparada o el catálogo está bloqueado');
  busy=true;const op=pending;
  try{
   const ack=await request(path,{method:'PUT',body:JSON.stringify(op)});
   assertOpen();
   if(!ack||ack.ok!==true||ack.revision!==op.revision||!rev(ack.currentRevision))throw Error('Confirmación de catálogo inválida');
   // A successful replay can report a newer head. Preserve the local operation
   // and require explicit reconciliation instead of silently assuming it is latest.
   if(ack.currentRevision!==op.revision){blocked=true;throw Object.assign(Error('Existe una revisión posterior del catálogo'),{code:409})}
   current={revision:op.revision,value:clone(op.value)};draft=clone(op.value);pending=null;changedSinceLoad=false;
  }catch(e){if([401,403,409].includes(e?.code??e?.status))blocked=true;throw e}finally{busy=false}
  return inspect();
 }
 function close(){closed=true;current=null;draft=null;pending=null;changedSinceLoad=false;blocked=true}
 // No implicit discard or conflict merge. Export inspect() before closing if
 // the user needs to reconcile a draft. Reopen under a fresh authenticated session.
 return {load,edit,replaceCollection,restorePending,prepare,send,inspect,close};
}
