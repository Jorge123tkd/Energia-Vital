const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache={};
function load(name){
 if(cache[name])return cache[name];
 const src=fs.readFileSync(path.join(__dirname,'../src',name+'.ts'),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',js)(id=>load(id.replace(/^\.\//,'')),mod,mod.exports);
 return cache[name]=mod.exports;
}
const {advanceCommercialIntake:advance}=load('commercial-intake');
let d=null;
function say(message){const result=advance(message,d,'case-test');if(result)d=result.draft;return result;}
assert.equal(say('¿Qué venden?'),null);
assert.equal(say('Registrar solicitud comercial').draft.stage,'kind');
assert.equal(say('mipyme').draft.stage,'company');
assert.equal(say('Empresa ficticia').draft.stage,'need');
assert.equal(say('Proyecto de respaldo industrial').draft.stage,'location');
assert.equal(say('La Habana').draft.stage,'payment');
assert.equal(say('transferencia').draft.stage,'budget');
assert.equal(say('1000 CUP').draft.stage,'budget');
assert.equal(say('2500.50').draft.stage,'review');
assert.equal(say('sí').submit,undefined);
assert.equal(say('¿confirmar solicitud comercial?').submit,undefined);
assert.equal(say('confirmar solicitud comercial').submit,true);
d={...d,stage:'submitted'};
assert.equal(say('confirmar solicitud comercial').submit,undefined);
assert.match(say('confirmar solicitud comercial').reply,/case-test/);
d=null;say('Registrar solicitud comercial');
assert.equal(say('cancelar borrador').draft,null);
assert.equal(advance('confirmar solicitud comercial',null,'new'),null);
console.log('PASS commercial intake: explicit confirmation, cancellation, USD validation, repeated confirmation');


// Reproduce the reported conversation: menu, free text, multiple labelled fields,
// no repeated generic guidance, explicit confirmation only.
d=null;
assert.equal(say('🏢 Empresas y negocios').draft.stage,'need');
let natural=say('respaldo solar y somos de Boyeros');
assert.equal(natural.draft.need,'respaldo solar');
assert.equal(natural.draft.location,'Boyeros');
assert.equal(natural.draft.stage,'kind');
assert.equal(say('privada').draft.stage,'company');
assert.equal(say('La entidad es Trinity, la persona de contacto es María').draft.company,'Trinity');
assert.equal(d.contact,'María');
assert.equal(d.stage,'payment');
assert.equal(say('transferencia').draft.stage,'budget');
assert.equal(say('por definir').draft.stage,'review');
assert.equal(say('confirmar solicitud comercial').submit,true);
assert.equal(d.kind,'empresa_privada');
assert.match(say('corregir ubicación: La Habana').reply,/La Habana/);
assert.equal(d.location,'La Habana');
assert.equal(advance('¿Qué productos venden?',null,'q'),null);
console.log('PASS natural business intake, multi-field extraction, explicit correction and consent');

d=null;
assert.equal(say('solicitar servicio').draft.stage,'need');
say('Necesito reparar el inversor y estamos en Boyeros');
assert.equal(say('vivienda').draft.kind,'persona');
say('Nombre: Ana Pérez; contacto: Ana');
say('Forma de pago: transferencia; moneda: CUP; presupuesto: 2500 USD');
assert.equal(d.currency,'CUP');assert.equal(d.budget,'2500');assert.equal(d.stage,'review');
assert.equal(say('enviar solicitud').submit,true);
d={...d,stage:'submitted'};assert.match(say('confirmar solicitud').reply,/case-test/);
d=null;assert.equal(say('quiero ser proveedor').draft.stage,'need');assert.equal(d.kind,'otro');
assert.equal(say('cancelar borrador').draft,null);
console.log('PASS residential and supplier journeys, payment currency, confirmation aliases');

const {recoverLegacyCommercialIntake}=load('commercial-intake');
const old=[{role:'user',content:'Empresas y negocios'},{role:'assistant',content:'Atención empresarial · Bonaire'},{role:'user',content:'respaldo solar y somos de Boyeros'},{role:'assistant',content:'Atención empresarial · Bonaire'}];
const recovered=recoverLegacyCommercialIntake(old,'Privada','recover-1');
assert.equal(recovered.draft.need,'respaldo solar');assert.equal(recovered.draft.location,'Boyeros');assert.equal(recovered.draft.stage,'company');
assert.equal(recoverLegacyCommercialIntake(old,'confirmar solicitud comercial','recover-2').submit,undefined);
assert.equal(recoverLegacyCommercialIntake([{role:'assistant',content:'Atención empresarial · Bonaire'}],'Privada','no-anchor'),null);
console.log('PASS legacy conversation recovery without replaying consent');

d=null;say('Empresas y negocios');say('Necesitamos respaldo solar y somos de Boyeros');
say('Privada. Somos una MIPYME llamada Empresa Ejemplo. Contacto: María. Pagamos por transferencia en CUP y tenemos 5000 USD de presupuesto.');
assert.equal(d.company,'Empresa Ejemplo');assert.equal(d.contact,'María');assert.equal(d.currency,'CUP');assert.equal(d.payment,'transferencia');assert.equal(d.budget,'5000');assert.equal(d.stage,'review');
console.log('PASS free-form multi-field business answer in a single message');

const {commercialSummary}=load('commercial-intake');
for(const kind of ['empresa_privada','mipyme','tcp','cooperativa']){
 const summary=commercialSummary({id:'q',stage:'review',kind,company:'Entidad',need:'Respaldo',location:'Boyeros',payment:'Transferencia',budget:'1000'});
 assert.match(summary,/Tipo: Privado/);
 assert.doesNotMatch(summary,/Mipyme|TCP|Cooperativa|Residencial/);
}
assert.match(commercialSummary({id:'q',stage:'review',kind:'estatal'}),/Tipo: Estatal/);
assert.match(commercialSummary({id:'q',stage:'review',kind:'persona'}),/Tipo: Residencial/);
console.log('PASS customer classification: residential, state and private; business subtypes remain internal');

for(const [menu,kind] of [['🏠 Atención residencial','persona'],['🏢 Atención estatal','estatal'],['🏪 Atención privada','empresa_privada']]){
 d=null;say(menu);assert.equal(d.kind,kind);assert.equal(d.stage,'need');
 say('Necesito respaldo solar y estamos en Boyeros');assert.equal(d.stage,'company');
 say('Nombre: Cliente QA');say('transferencia');say('1500 USD');assert.equal(d.stage,'review');
 const before={...d};say(kind==='persona'?'🏢 Atención estatal':'🏠 Atención residencial');assert.equal(d.kind,before.kind);assert.equal(d.need,before.need);
 assert.equal(say('confirmar solicitud comercial').submit,true);
}
d=null;say('Atención residencial');say('Necesito respaldo solar y estamos en Boyeros');say('Nombre: Ana Pérez');say('efectivo');say('1000 USD');d.contactMode='phone';
say('corregir presupuesto: 1200 USD');assert.equal(d.budget,'1200');assert.equal(d.contactMode,undefined);
say('corregir tipo: estatal');assert.equal(d.kind,'estatal');assert.equal(d.company,undefined);assert.equal(d.stage,'company');
assert.equal(advance('¿Cómo calculo un sistema para mi casa?',null,'advice'),null);
console.log('PASS sector-specific conversations, explicit sector correction, preserved draft and advisory separation');

const {commercialDraftActions,commercialQuestionReply}=load('commercial-intake');
d=null;say('Atención residencial');
say('Necesito paneles y baterías. Vivo en Boyeros. Me llamo Ana Pérez. Tengo 2500 USD y pago en efectivo.');
assert.equal(d.kind,'persona');assert.equal(d.company,'Ana Pérez');assert.equal(d.location,'Boyeros');assert.equal(d.payment,'efectivo');assert.equal(d.budget,'2500');assert.equal(d.stage,'review');
const untouched=JSON.stringify(d);
for(const question of ['¿Tengo que pagar anticipo?','Aceptan transferencia','¿Para qué necesitan mi presupuesto?','¿Cuándo confirman la cita?','¿Qué garantía tienen?']){
 const result=say(question);assert.equal(JSON.stringify(d),untouched);assert.equal(result.submit,undefined);assert.ok(commercialQuestionReply(question));assert.match(result.reply,/solicitud|presupuesto|garantía|pago/i);
}
assert.deepEqual(commercialDraftActions(d),['Confirmar solicitud comercial','Cancelar borrador']);
assert.equal(say('continuar solicitud').draft.id,d.id);
assert.equal(say('confirmar solicitud comercial').submit,true);
d=null;say('Atención privada');say('Necesito mantenimiento y estamos en Boyeros');say('Nombre: Negocio QA');
assert.deepEqual(commercialDraftActions(d),['Transferencia','Efectivo','Por definir']);
say('Por definir');assert.deepEqual(commercialDraftActions(d),['Por definir']);
say('No lo sé');assert.equal(d.stage,'review');
assert.equal(d.budget,'');assert.equal(d.payment,'');
console.log('PASS shared autonomous commercial conversation: multiple fields, factual questions, no draft mutation, contextual actions and unknown budget');
