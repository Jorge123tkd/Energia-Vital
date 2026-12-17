// Fixed, synthetic scene used only by the optional portable preview.
import {readFileSync} from 'node:fs';
import {createScene,objectFromMaterial} from '../src/lib/proview/geometry.js';
import {createMaterialLibrary} from '../src/lib/proview/material-library.js';
import {templatePoints} from '../src/lib/proview/modeling.js';
import {sizePack} from '../src/lib/proview/module-size.js';
import {encodeProject} from '../src/lib/proview/project-package.js';
import {proposeInventory} from '../src/lib/proview/inventory-proposal.js';

export function exampleWorkshop(){
 const file=name=>readFileSync(new URL('../../../docs/proview/'+name,import.meta.url),'utf8');
 const library=createMaterialLibrary(JSON.parse(file('material-package.schema.json')));
 for(const name of ['taller','equipos-electricos','urbanizacion','exteriores','paisajismo'])library.import(file(name+'.evp-materials.json'));
 library.import(JSON.stringify(sizePack(620)));
 const scene=createScene('estacion-de-ejemplo',20,12);
 function put(groupName,key,x,y,base,options={}){
  const m=library.get('ev.proview.'+key,1).material;
  const d=options.dimensions??m.dimensions;
  const o=objectFromMaterial(m,'pieza-'+(scene.objects.length+1),{x,y,z:base+d.heightM/2});
  scene.objects.push({...o,groupName,...options});
 }
 const size=(lengthM,widthM,heightM)=>({lengthM,widthM,heightM});
 put('Pavimento','civil.urbano.asfalto',10,6,0,{dimensions:size(17,10,.12)});
 put('Taquilla','taller.taquilla',5,3.1,.12);
 put('Taquilla','taller.mostrador',5,3.95,.25);
 put('Sala técnica','taller.tecnico',11,3.1,.12);
 for(const x of [9,10,11])put('Sala técnica','electrical.inversor.verde',x,2.2,.25);
 for(const y of [2.51,3.69])for(const x of [9.72,12.28])put('Paneles','solar.orientativo.w620',x,y,2.75);
 put('Vehículos','civil.exterior.auto',11.4,7.85,.12);
 put('Vehículos','civil.exterior.moto',5,6.65,.12);
 put('Jardín','civil.paisaje.arbol',16.5,4,.12);
 put('Jardín','civil.exterior.banco',16.5,6.9,.12);
 put('Formas','taller.caja',5,9.45,.12,{name:'Banco semicircular',form:{kind:'half',points:templatePoints('half')},dimensions:size(3,1.1,.55),color:'#eda751'});
 for(const x of [7.7,8.45])put('Formas','taller.caja',x,9.45,.12,{name:'Cono',form:{kind:'cone',points:templatePoints('cone')},dimensions:size(.42,.42,.8),color:'#ed612c'});
 const proposal=proposeInventory(scene,library);
 if(proposal.items.reduce((sum,r)=>sum+r.quantity,0)!==scene.objects.length)throw Error('El inventario del ejemplo no cuadra');
 return encodeProject(scene,library);
}
