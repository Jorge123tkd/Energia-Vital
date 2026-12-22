import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepare} from './preparar-clave-pagos.mjs';
test('Solo alta inicial, comprobación sin escrituras y secreto sin exponer',()=>{
 const attempt=(mode,existing=[],count=0)=>{
  let writes=0;
  const message=prepare(mode,(args,input)=>{
   if(args[0]==='secret')return existing;
   if(args[0]==='d1')return [{success:true,results:[{guardadas:count}]}];
   assert.deepEqual(args,['versions','secret','put','BONAIRE_PAYMENT_MASTER','--name','energia-vital-api']);
   assert.equal(Buffer.from(input.trim(),'base64').length,32);writes++
  });
  assert.doesNotMatch(message,/[A-Za-z0-9+/]{43}=/);
  return writes
 };
 assert.throws(()=>attempt('no'),/Usa/);
 assert.equal(attempt('--comprobar'),0);
 assert.throws(()=>attempt('--preparar',[{name:'BONAIRE_PAYMENT_MASTER'}]),/Ya existe/);
 assert.throws(()=>attempt('--preparar',[],1),/cifradas/);
 assert.throws(()=>attempt('--preparar',null),/comprobar/);
 assert.equal(attempt('--preparar'),1);
});
