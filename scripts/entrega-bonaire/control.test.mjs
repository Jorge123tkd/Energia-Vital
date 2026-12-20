import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runRelease,schema} from './control.mjs';
const cfg={previous:'baseline',candidate:'release',worker:'worker-1',tag:'bundle-2'};
function mock(extra={}){
 const state={web:'baseline',pages:'deploy-1',api:'worker-1',apiTag:'',pending:['037','038','039','040','041'],warehouse:503,studio:'studio-1',generation:'g',catalog:'c',connections:0,...extra};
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
test('Permitir solo prefijos exactos de las 41 migraciones',()=>{
 const names=Array.from({length:41},(_,i)=>i+'.sql'),rows=names.map((name,i)=>({name,id:i+1}));
 for(let i=36;i<=41;i++)assert.deepEqual(schema(rows.slice(0,i),names),names.slice(i));
 assert.throws(()=>schema(rows.slice(0,35),names));rows[21].name='distinta';assert.throws(()=>schema(rows,names))
});
