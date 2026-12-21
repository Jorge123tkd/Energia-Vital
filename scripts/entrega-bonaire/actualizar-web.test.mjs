import {test} from 'node:test';
import assert from 'node:assert/strict';
import {update} from './actualizar-web.mjs';
const cfg={previous:'prev',candidate:'next'};
const old={web:'prev',id:'1'},next={web:'next',id:'2'};
function mock(state=old){
 const log={sends:0,probes:[],saved:''};
 const ops={
  current:async()=>state,probe:async ok=>log.probes.push(ok),send:async()=>{log.sends++;state=next},
  save:x=>log.saved=x.id,wait:async()=>{},readOnly:false
 };
 return {ops,log}
}
test('A single Pages send followed by domain and version checks',async()=>{
 const {ops,log}=mock();
 assert.equal(await update(cfg,ops),'ACTUALIZACION_WEB_VERIFICADA');
 assert.deepEqual(log,{sends:1,probes:[false,true],saved:'2'});
 assert.equal(await update(cfg,ops),'YA_PUBLICADO_Y_VERIFICADO');assert.equal(log.sends,1)
});
test('No write on review or on a different baseline',async()=>{
 const {ops,log}=mock();ops.readOnly=true;
 assert.equal(await update(cfg,ops),'REVISION_CORRECTA_SIN_CAMBIOS');
 ops.readOnly=false;ops.current=async()=>({id:'3',web:'other'});
 await assert.rejects(update(cfg,ops),/otra versión/);assert.equal(log.sends,0)
});
test('A version change during the baseline probe stops the send',async()=>{
 const {ops,log}=mock();ops.probe=async()=>{ops.current=async()=>({...old,id:'4'})};
 await assert.rejects(update(cfg,ops),/cambió/);assert.equal(log.sends,0)
});
test('No second send if propagation is unconfirmed',async()=>{
 const {ops,log}=mock();ops.current=async()=>old;
 await assert.rejects(update(cfg,ops),/propagación/);
 assert.equal(log.sends,1);assert.equal(log.saved,'')
});
test('No reissue on an interrupted operation',async()=>{
 const {ops,log}=mock();ops.send=async()=>{log.sends++;throw Error('interrupted')};
 await assert.rejects(update(cfg,ops),/interrupted/);assert.equal(log.sends,1);assert.equal(log.saved,'')
});
test('Refuse incomplete resource checks',async()=>{
 const {ops,log}=mock();ops.probe=async()=>{throw Error('resource changed')};
 await assert.rejects(update(cfg,ops),/resource/);assert.equal(log.sends,0)
});
