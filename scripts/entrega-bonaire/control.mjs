import {setTimeout as sleep} from 'node:timers/promises';
export function check(ok,message){if(!ok)throw Error(message)}
const stable=(a,b)=>a.studio===b.studio&&a.generation===b.generation&&a.catalog===b.catalog&&a.warehouse===b.warehouse;
const sameWeb=(a,b)=>a.web===b.web&&a.pages===b.pages;
export function schema(rows,names){
 check(names.length===43&&rows.length>=41&&rows.length<=43&&rows.every((r,i)=>Number(r.id)===i+1&&r.name===names[i]),'Historial de migraciones inesperado. Se requiere una base comercial compatible desde 041.');
 return names.slice(rows.length)
}
async function poll(read,wait,description){
 for(let n=0;n<8;n++){
  try{return await read()}catch(e){
   if(n===7)throw Error(description+' no confirmado. '+e.message);
   await wait(9000)
  }
 }
}
export async function runRelease(cfg,op){
 const {inspect,verifyPublic,save,files,ask,readJournal,send,mark,log,wait=sleep}=op;
 const {candidate,previous,worker,tag}=cfg;
 const before=await inspect();
 const journal=readJournal();
 check(before.web===previous||Object.hasOwn(cfg.predecessors||{},before.web)||before.web===candidate,'Pages tiene otra versión. No se sobrescribe.');
 const compatible=!!cfg.compatibleTag&&before.apiTag===cfg.compatibleTag;
 const current=before.apiTag===tag||compatible;
 if(cfg.compatibleTag&&before.web===previous)check(current,'Gestión está activa pero su servidor no coincide con la entrega verificada.');
 check(current||before.api===worker||!!cfg.previousTag&&before.apiTag===cfg.previousTag,'El Worker comercial activo ha cambiado. No se sobrescribe.');
 if(current)check(before.pending.length===0,'El Worker nuevo no coincide con la base de datos.');
 if(journal){
  check(journal.candidate===candidate&&stable(journal.before,before),'El estado protegido no coincide con la ejecución anterior.');
  check(before.web===candidate||sameWeb(journal.before,before),'Pages cambió durante la publicación.');
 }
 if(before.web===candidate){
  if(cfg.privateVidcut)await op.storage(true,false);
  check(current,'Pages está activa pero el servidor no corresponde a esta entrega.');
  await op.apiChecks(before);await verifyPublic(true);
  const seen=await inspect();
  check(sameWeb(before,seen)&&stable(before,seen)&&before.api===seen.api&&!seen.pending.length,'Servicios modificados durante la verificación.');
  save('resultado',{web:seen.web,pages:seen.pages,api:seen.api,d1:43,verified:true});
  return 'YA_PUBLICADO_Y_VERIFICADO'
 }
 await verifyPublic(false,before.web);
 if(journal?.attempt==='web')throw Error('Envío de Pages pendiente de verificar. No se repite.');
 if(journal?.attempt==='api'&&!current)throw Error('Envío del Worker pendiente de verificar. No se repite.');
 if(journal?.attempt==='d1'&&before.pending.length)throw Error('Migración interrumpida. Revisar el historial antes de continuar.');
 log('Web actual '+before.web.slice(0,7)+' · Proyecto energia-vital-web · main');
 log('D1 comercial '+(43-before.pending.length)+'/43. Pendientes: '+(before.pending.join(', ')||'ninguna'));
 log('Worker comercial: '+(current?'verificado inicialmente':'actualizar')+'. Después se publicará la web completa.');
 if(op.readOnly){
  if(cfg.privateVidcut)await op.storage(false,false);
  return 'REVISION_CORRECTA_SIN_CAMBIOS'
 }
 if(!await ask())return 'CANCELADO_SIN_CAMBIOS';
 files();
 const last=await inspect();
 check(stable(before,last)&&sameWeb(before,last)&&before.api===last.api&&before.connections===last.connections&&before.pending.join()===last.pending.join(),'Cambios concurrentes antes de publicar.');
 const record=journal||{candidate,before,started:new Date().toISOString()};
 if(!journal)save('previo',record);
 if(cfg.privateVidcut){
  await op.storage(false,true);
  const ready=await inspect();
  check(stable(last,ready)&&sameWeb(last,ready)&&last.api===ready.api&&last.pending.join()===ready.pending.join()&&last.connections===ready.connections,'Cambios durante la comprobación de R2.');
 }
 if(before.pending.length){
  log('1/3 · Registrando recuperación de D1 y aplicando solo las migraciones pendientes.');
  const backup=await mark();
  check(typeof backup==='string'&&backup.trim().length>0,'Cloudflare no confirmó el punto de recuperación de D1.');
  save('recuperacion',{bookmark:backup,when:new Date().toISOString(),prior:43-before.pending.length});
  save('estado',{...record,attempt:'d1'});files();await send('d1');
 }
 const migrated=await inspect();
 check(!migrated.pending.length&&stable(before,migrated)&&sameWeb(before,migrated)&&migrated.api===before.api,'D1 incompleta o servicios modificados. No se publica el Worker.');
 check(migrated.connections===before.connections,'Ha cambiado el inventario de conexiones de pago.');
 if(!current){
  log('2/3 · Publicando el Worker comercial con las variables existentes.');
  files();save('estado',{...record,attempt:'api'});await send('api')
 }
 const verified=await poll(async()=>{
  const active=await inspect();
  check((current?active.api===before.api&&active.apiTag===before.apiTag:active.apiTag===tag)&&!active.pending.length&&stable(before,active)&&sameWeb(before,active),'No se confirma el servidor nuevo o cambió Pages.');
  await op.apiChecks(active);return active
 },wait,'Worker');
 save('api',{version:verified.api,tag:verified.apiTag,d1:43});
 await verifyPublic(false,before.web);files();
 if(cfg.privateVidcut)await op.storage(false,false);
 const ready=await inspect();
 check(stable(verified,ready)&&sameWeb(verified,ready)&&verified.api===ready.api&&!ready.pending.length,'Hay cambios ajenos antes de publicar Pages.');
 log((current?'':'3/3 · ')+'Publicando la web y verificando bnergiv.com.');
 save('estado',{...record,attempt:'web'});await send('web');
 const active=await poll(async()=>{
  const state=await inspect();
  check(state.web===candidate&&state.pages!==before.pages&&state.api===verified.api&&stable(before,state)&&!state.pending.length,'Falta propagación de Pages o hay cambios de servicios.');
  await verifyPublic(true);await op.apiChecks(state);
  if(cfg.privateVidcut)await op.storage(true,false);
  const final=await inspect();
  check(sameWeb(state,final)&&state.api===final.api&&stable(state,final)&&!final.pending.length,'Estado modificado durante la verificación final.');
  return final
 },wait,'Pages');
 save('resultado',{web:active.web,pages:active.pages,api:active.api,d1:43,verified:true});
 return 'PUBLICACION_COMPLETA_VERIFICADA'
}
