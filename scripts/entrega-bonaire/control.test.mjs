import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runRelease,schema} from './control.mjs';
const cfg={previous:'baseline',candidate:'release',worker:'worker-1',tag:'bundle-2'};
function mock(extra={}){
 const state={web:'baseline',pages:'deploy-1',api:'worker-1',apiTag:'',pending:['042','043'],warehouse:503,studio:'studio-1',generation:'g',catalog:'c',connections:0,...extra};
 const records=[],calls=[],attempts=[];
 const op={
  readJournal:()=>records.findLast(([type])=>type==='estado')?.[1],
  save:(type,data)=>records.push([type,structuredClone(data)]),
  inspect:async()=>structuredClone(state),log(){},async wait(){},files(){},ask:async()=>true,
  mark:async()=>{calls.push('backup');return 'bookmark'},
  verifyPublic:async current=>{calls.push('public');assert.equal(state.web,current?'release':'baseline')},
  apiChecks:async()=>{calls.push('checks');assert.equal(state.api,'worker-2')},
  send:async stage=>{
   attempts.push(stage);calls.push(stage);
   if(stage==='d1')state.pending=[];
   if(stage==='api'){state.api='worker-2';state.apiTag='bundle-2'}
   if(stage==='web'){state.web='release';state.pages='deploy-2'}
  }
 };
 return {op,state,records,calls,attempts,run:()=>runRelease(cfg,op)}
}
test('Verificar no envía nada',async()=>{const m=mock();m.op.readOnly=true;assert.equal(await m.run(),'REVISION_CORRECTA_SIN_CAMBIOS');assert.deepEqual(m.attempts,[])});
test('Orden, evidencia e idempotencia',async()=>{
 const m=mock();assert.equal(await m.run(),'PUBLICACION_COMPLETA_VERIFICADA');assert.deepEqual(m.attempts,['d1','api','web']);
 assert.ok(m.calls.indexOf('backup')<m.calls.indexOf('d1'));assert.ok(m.calls.indexOf('checks')<m.calls.indexOf('web'));
 assert.equal(await m.run(),'YA_PUBLICADO_Y_VERIFICADO');assert.equal(m.attempts.length,3);
});
test('Si D1 ya está al día no hay migraciones',async()=>{const m=mock({pending:[]});await m.run();assert.deepEqual(m.attempts,['api','web']);assert.ok(!m.calls.includes('backup'))});
test('No empezar sin recuperación',async()=>{const m=mock();m.op.mark=async()=>'';await assert.rejects(m.run());assert.equal(m.attempts.length,0)});
test('No continuar si el servidor no valida',async()=>{const m=mock();m.op.apiChecks=async()=>{throw Error('health')};await assert.rejects(m.run());assert.deepEqual(m.attempts,['d1','api'])});
test('No sobrescribir otra web o servidor',async()=>{for(const patch of [{api:'unknown'},{web:'unknown'}]){const m=mock(patch);await assert.rejects(m.run());assert.deepEqual(m.attempts,[])}});
test('No reintentar automáticamente una publicación incierta',async()=>{
 for(const k of ['d1','api','web']){
  const m=mock(),send=m.op.send;m.op.send=async key=>{if(key===k){m.attempts.push(key);throw Error('interrupción')}await send(key)};
  await assert.rejects(m.run());await assert.rejects(m.run());assert.equal(m.attempts.filter(x=>x===k).length,1)
 }
});
test('No continuar con cambios concurrentes',async()=>{
 for(const k of ['pages','catalog','api','studio','generation','warehouse']){
  const m=mock();m.op.ask=async()=>{m.state[k]='changed';return true};await assert.rejects(m.run());assert.deepEqual(m.attempts,[])
 }
});
test('No perder las conexiones existentes',async()=>{
 const m=mock(),send=m.op.send;m.op.send=async key=>{await send(key);m.state.connections=1};await assert.rejects(m.run());assert.deepEqual(m.attempts,['d1'])
});
test('Permitir solo prefijos exactos de las 43 migraciones',()=>{
 const names=Array.from({length:43},(_,i)=>i+'.sql'),rows=names.map((name,i)=>({name,id:i+1}));
 for(let i=41;i<=43;i++)assert.deepEqual(schema(rows.slice(0,i),names),names.slice(i));
 assert.throws(()=>schema(rows.slice(0,40),names));rows[21].name='distinta';assert.throws(()=>schema(rows,names))
});
test('Bases de Pages conocidas, etiqueta de servidor compatible y almacenamiento solo al autorizar',async()=>{
 const v={...cfg,privateVidcut:true,predecessors:{vidcut:{}},previousTag:'bonaire-origin'};
 const m=mock({web:'vidcut',api:'other',apiTag:'bonaire-origin'});
 const log=[];
 m.op.storage=async(active,provision)=>log.push([active,provision]);
 m.op.verifyPublic=async(done,prior)=>assert.equal(done?'release':prior,m.state.web);
 m.op.readOnly=true;await runRelease(v,m.op);assert.deepEqual(log,[[false,false]]);
 m.op.readOnly=false;m.op.ask=async()=>false;
 assert.equal(await runRelease(v,m.op),'CANCELADO_SIN_CAMBIOS');assert.equal(log.length,1);
 m.op.ask=async()=>true;await runRelease(v,m.op);
 assert.deepEqual(log.slice(1),[[false,true],[false,false],[true,false]]);
 await runRelease(v,m.op);assert.deepEqual(log.at(-1),[true,false]);assert.equal(m.attempts.length,3)
});
test('R2 no verificado o cambios simultáneos detienen el envío antes de migrar',async()=>{
 for(const swapped of [true,false]){
  const m=mock();m.op.storage=async()=>{if(swapped)m.state.pages='ajeno';else throw Error('R2')};
  await assert.rejects(runRelease({...cfg,privateVidcut:true},m.op));
  assert.deepEqual(m.attempts,[])
 }
});
test('Desde Gestión se conserva el servidor equivalente y se publica exclusivamente Pages',async()=>{
 const settings={...cfg,compatibleTag:'gestion'};
 const m=mock({pending:[],apiTag:'gestion',api:'worker-2'});
 assert.equal(await runRelease(settings,m.op),'PUBLICACION_COMPLETA_VERIFICADA');
 assert.deepEqual(m.attempts,['web']);assert.ok(!m.calls.includes('backup'));
 assert.equal(await runRelease(settings,m.op),'YA_PUBLICADO_Y_VERIFICADO');
 for(const patch of [{pending:['043']},{apiTag:'otra'}]){
  const unexpected=mock({pending:[],apiTag:'gestion',...patch});
  await assert.rejects(runRelease(settings,unexpected.op));assert.deepEqual(unexpected.attempts,[])
 }
});
