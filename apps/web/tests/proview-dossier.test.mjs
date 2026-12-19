import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dossierOutput} from '../src/lib/studio-v2-editor.js';
const company={name:'privado01',phone:'5550100',address:'Otra dirección',contacts:[{name:'Persona privada'}]};
const projects=['A','B'].map((id,i)=>({id,name:'Obra '+id,sites:[{id:'s',name:'sitio privado',materials:[{name:'Cable Obra A 5550100',unit:'m',qty:1.2+i,note:'nota interna',cost:778.21}]}]}));
const data={company,projects},selection=['A|s','B|s'];
test('Pide partidas por instalación y agrupa solo unidades iguales, sin información privada',()=>{
 const opts={kind:'rfq',group:true};
 const x=dossierOutput(data,selection,opts);
 assert.equal(x.count,1);assert.match(x.html,/>3.4</);
 for(const file of [x.bytes,x.xlsx])assert.doesNotMatch(Buffer.from(file).toString(),/nota interna|Obra A|5550100|sitio privado|778.21|privado01/i);
 assert.equal(dossierOutput(data,selection,{...opts,group:false}).count,2);
 const copy=structuredClone(data);copy.projects[0].sites[0].materials[0].unit='ud';
 assert.equal(dossierOutput(copy,selection,opts).count,2);
 assert.throws(()=>dossierOutput(data,['A|s','C|s'],opts));assert.throws(()=>dossierOutput(data,[],opts));
});
test('Exporta solamente las instalaciones marcadas y detecta inventarios vacíos',()=>{
 const x=dossierOutput(data,['B|s'],{kind:'summary'});
 assert.match(x.html,/Obra B/);assert.doesNotMatch(x.html,/Obra A|nota interna|778.21/);
 const copy=structuredClone(data);copy.projects[1].sites[0].materials=[];
 assert.equal(dossierOutput(copy,selection,{kind:'rfq'}).missing,1);
});
