// Regression: partial device lists persist across serialized Telegram/web turns.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const m={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/solar-guidance.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {advanceSolarGuidance,parseLoads,resumeSolarGuidance}=m.exports;
const start={stage:'simple-loads',level:'basico',sector:'residencial'};
const turn=(text,state)=>advanceSolarGuidance(text,JSON.parse(JSON.stringify(state)));
let r=turn('tres refrigeradores, dos aires acondicionados, 2 aparatox, 6 luces LED, 1 equipox',start);
assert.equal(r.state.stage,'simple-loads');
assert.equal(r.state.simpleLoads.reduce((n,x)=>n+x.units,0),11);
assert.deepEqual(r.state.pendingLoads,['2 aparatox','1 equipox']);
assert.match(r.reply,/Ya guardé/);
assert.match(resumeSolarGuidance(r.state),/3 × Refrigerador/);
let unchanged=turn('no conozco el nombre',r.state);
assert.deepEqual(unchanged.state,r.state);
r=turn('ventiladores',r.state);
assert.equal(r.state.pendingLoads.length,1);
assert.equal(r.state.simpleLoads.find(x=>x.name==='Ventilador').units,2);
r=turn('equipo: motor especial 500 W 3 h',r.state);
assert.equal(r.state.stage,'essential');
assert.equal(r.state.pendingLoads.length,0);
assert.equal(r.state.simpleLoads.find(x=>x.name==='Refrigerador').units,3);
assert.equal(r.state.simpleLoads.find(x=>x.name==='Aire acondicionado').units,2);
assert.equal(r.state.simpleLoads.find(x=>x.name==='Bombilla LED').units,6);
assert.equal(r.state.simpleLoads.find(x=>x.name==='Motor especial').watts,500);
r=turn('añadir: 1 olla reina, 1 cafetera',r.state);
assert.equal(r.state.stage,'essential');
assert.equal(r.state.simpleLoads.length,7);
let done=turn('2',r.state);done=turn('4',done.state);
assert.equal(done.state,null);
assert.match(done.reply,/3 × Refrigerador/);
assert.match(done.reply,/2 × Aire acondicionado/);
assert.match(done.reply,/2 × Ventilador/);
assert.match(done.reply,/1 × Motor especial/);
assert.match(done.reply,/1 × Olla eléctrica a presión/);
assert.match(done.reply,/5340 W/);
let pending=turn('1 nevera, 1 cosa rara',start);
assert.deepEqual(turn('1 ventilador, 1 cafetera',pending.state).state,pending.state);
let reset=turn('lista completa: 2 neveras, 1 televisor',pending.state);
assert.equal(reset.state.stage,'essential');
assert.deepEqual(reset.state.simpleLoads.map(x=>[x.name,x.units]),[['Refrigerador',2],['Televisor',1]]);
assert.equal(turn('1000 neveras',start).state.stage,'simple-loads');
assert.equal(parseLoads('1 equipo: molino 500 W').length,0);
assert.equal(parseLoads('2 equipo: molino 500 W 3 h').length,0);
assert.equal(parseLoads('2 equipo: molino 500 W cada uno 3 h')[0].units,2);
assert.equal(parseLoads('2 refrigeradores y un aparato desconocido').length,0);
assert.equal(parseLoads('1 arrocera, 1 hornilla, 1 freidora de aire, 1 freezer, 1 laptop, 1 cajita, 1 bomba de agua, 1 ducha eléctrica').length,8);
console.log('PASS shared solar conversation: partial lists, pending corrections, serialized state, manual loads, additions, replacement and final total');

const synonyms=[
 ['2 micro wave','Microondas',2],['1 microwave','Microondas',1],['1 horno microondas','Microondas',1],
 ['dos splits','Aire acondicionado',2],['1 mini-split inverter','Aire acondicionado',1],['1 aire','Aire acondicionado',1],
 ['1 frio','Refrigerador',1],['1 fridge','Refrigerador',1],['1 frizer','Congelador',1],
 ['1 air fryer','Freidora de aire',1],['1 rice cooker','Arrocera',1],
 ['1 hornilla de inducción','Cocina de inducción',1],['1 cocina vitrocerámica','Cocina vitrocerámica',1],
 ['1 robot aspirador','Robot aspirador',1],['1 starlink','Internet satelital',1],
 ['1 tv box','Decodificador de TV',1],['1 computadora portátil','Laptop',1],['1 ps5','Consola de videojuegos',1],
 ['1 ventilador recargable','Ventilador recargable',1],['1 calentador eléctrico de agua 2000 W 1 h','Calentador eléctrico de agua',1],
 ['1 wallbox 7000 W 2 h','Cargador de vehículo eléctrico',1]
];
for(const [input,name,units] of synonyms){
 const loads=parseLoads(input);assert.equal(loads.length,1,input);assert.equal(loads[0].name,name,input);assert.equal(loads[0].units,units,input);
}
assert.equal(parseLoads('1 microondas, 1 microwave')[0].units,2);
assert.equal(parseLoads('1 wallbox').length,0);
assert.equal(parseLoads('1 concentrador de oxígeno').length,0);
assert.equal(parseLoads('1 calentador de gas').length,0);
assert.equal(parseLoads('1 split 12000 BTU').length,0);
assert.equal(parseLoads('1 cocina de inducción y 1 nevera').length,0);
console.log('PASS Cuban appliance aliases, modern loads and explicit electrical data gates');

assert.equal(parseLoads('1 nevera starlink').length,0);

for(const [input,name] of [
 ['1 portátil','Laptop'],['2 computadoras portátiles','Laptop'],
 ['1 monitor','Monitor'],['1 purificador de agua','Purificador de agua'],
 ['1 secadora de cabello','Secador de pelo'],['tengo 3 neveras','Refrigerador'],
 ['1 aire 900 W','Aire acondicionado']
]){assert.equal(parseLoads(input)[0]?.name,name,input);}
assert.equal(parseLoads('tengo 3 neveras')[0].units,3);
assert.equal(parseLoads('1 aire 900 W')[0].watts,900);

for(const [input,name] of [
 ['1 decodificador','Decodificador de TV'],['1 dispensador de agua','Dispensador de agua'],
 ['1 grabador de vigilancia','Grabador de vigilancia'],['1 altavoz inteligente','Altavoz inteligente'],
 ['1 enfriador evaporativo','Enfriador evaporativo'],['1 enfriador de bebidas','Enfriador de bebidas'],
 ['1 concentrador de oxígeno 300 W 8 h','Equipo médico'],
 ['1 calentador de agua 2000 W 1 h','Calentador eléctrico de agua']
])assert.equal(parseLoads(input)[0]?.name,name,input);

// The public canonical name must itself be accepted, for every catalogue entry.
for(const [name,needsData] of [["Refrigerador",false],["Congelador",false],["Televisor",false],["Ventilador",false],["Bombilla LED",false],["Router",false],["Aire acondicionado",false],["Bomba de agua",false],["Computadora",false],["Lavadora",false],["Microondas",false],["Laptop",false],["Arrocera",false],["Olla eléctrica a presión",false],["Cocina eléctrica",false],["Horno eléctrico",false],["Freidora de aire",false],["Cafetera",false],["Hervidor eléctrico",false],["Licuadora",false],["Plancha de ropa",false],["Secadora de ropa",false],["Secador de pelo",false],["Ducha eléctrica",false],["Cargador de teléfono",false],["Monitor",false],["Impresora",false],["Cámara de seguridad",false],["Grabador de vigilancia",false],["Equipo de sonido",false],["Decodificador de TV",false],["Aspiradora",false],["Dispensador de agua",false],["Enfriador de bebidas",false],["Caja registradora",false],["Compresor",false],["Purificador de agua",false],["Cocina de inducción",false],["Cocina vitrocerámica",false],["Robot aspirador",false],["Lavavajillas",false],["Consola de videojuegos",false],["Internet satelital",false],["Iluminación inteligente",false],["Altavoz inteligente",false],["Proyector",false],["Deshumidificador",false],["Enfriador evaporativo",false],["Ventilador recargable",false],["Cargador de moto eléctrica",true],["Cargador de vehículo eléctrico",true],["Calentador eléctrico de agua",true],["Servidor informático",true],["Equipo de soldadura",true],["Máquina de hielo",true],["Máquina de coser",false],["Equipo médico",true]]){
 const loads=parseLoads('1 '+name+(needsData?' 500 W 2 h':''));assert.equal(loads.length,1,name);assert.equal(loads[0].name,name,name);
}
