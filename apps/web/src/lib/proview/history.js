// P1 bounded, local-only undo/redo. No persisted user data or cloud operations.
import {encodeScene,decodeScene} from './geometry.js';
export function createHistory(initial,{maxSteps=20,maxChars=8*1024*1024,validateCommit=()=>{}}={}){
 if(typeof validateCommit!=='function')throw Error('Validador de historial inválido');
 if(!Number.isSafeInteger(maxSteps)||maxSteps<1||maxSteps>100||!Number.isSafeInteger(maxChars)||maxChars<1024||maxChars>32*1024*1024)throw Error('Límite de historial inválido');
 let current=encodeScene(initial),past=[],future=[];
 if(current.length>maxChars)throw Error('Escena supera límite local');
 validateCommit(initial);
 function trim(){while(past.length>maxSteps||past.reduce((n,s)=>n+s.length,0)+future.reduce((n,s)=>n+s.length,0)+current.length>maxChars){if(past.length)past.shift();else if(future.length)future.shift();else break}}
 return Object.freeze({
  read:()=>decodeScene(current),
  status:()=>({undo:past.length,redo:future.length}),
  commit(next){const encoded=encodeScene(next);if(encoded.length>maxChars)throw Error('Escena supera límite local');if(encoded===current)return false;validateCommit(next);past.push(current);current=encoded;future=[];trim();return true},
  undo(){if(!past.length)return false;future.push(current);current=past.pop();return true},
  redo(){if(!future.length)return false;past.push(current);current=future.pop();return true}
 });
}
