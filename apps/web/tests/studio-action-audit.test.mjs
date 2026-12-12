import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const source=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');
const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
test('project menu has one actual action per destination and contracts only for enabled admins',()=>{
 const availability=extract('function contractProjectAvailable()','\nfunction openCustomerContract');
 const projectMenu=extract('function projectMenu(p)','\nfunction projectCard');
 for(const [role,enabled] of [['admin',true],['admin',false],['moderator',true],['customer',true],[null,true]]){
  const context={arg:JSON.stringify,menu:items=>items,centralAccount:role?{role}:null};
  if(enabled)context.EVContractProject={open(){}};
  vm.createContext(context);
  const items=vm.runInContext(availability+'\n'+projectMenu+'\nprojectMenu({id:"p1"})',context);
  assert.equal(new Set(items.map(x=>x[1])).size,items.length);
  assert.equal(items.filter(x=>x[1].includes("'export'")).length,1);
  assert.equal(items.filter(x=>x[1].includes("'projectBackup'")).length,1);
  assert.equal(items.some(x=>x[1]==='openProject("p1")'),false);
  assert.equal(items.filter(x=>x[1]==='openCustomerContract("p1")').length,role==='admin'&&enabled?1:0);
 }
});
test('company creation and delivery are on company detail; backups remain private',()=>{
 const cards=extract('function companyList()','\nfunction showCompany');
 assert.doesNotMatch(cards,/companyExportDialog|projectDialog\(|backupCompany\(/);
 const detail=extract('function companyView()','\nfunction addContact');
 assert.match(detail,/companyExportDialog/);assert.match(detail,/backupCompany/);
 const delivery=extract('function exportProfiles(p)','\n\nfunction canSeeFinance');
 assert.equal((delivery.match(/supplierDialog\(\)/g)||[]).length,1);
 assert.doesNotMatch(delivery,/internalZip\(/);
 const backup=extract('function projectBackup()','\nasync function restoreFile');
 assert.match(backup,/internalZip\(/);assert.match(backup,/nav\('backups'\)/);assert.doesNotMatch(backup,/restoreFile\(/);
});
test('one RFQ chooser retains format-specific review and actual output handlers',()=>{
 const rfq=extract("function supplierDialog(mode='choose')",'\nfunction supplierPrintable');
 assert.match(rfq,/name="format"/);assert.match(rfq,/supplierExcelPreview\(selected,opts,rows\)/);
 assert.match(rfq,/!f\.has\('review'\)/);assert.match(rfq,/openPrintable\(html\)/);
 assert.match(rfq,/zip\(\{'index.html':html\}\)/);
 assert.match(source,/function supplierExcelDialog\(\)\{return supplierDialog\('xlsx'\)\}/);
});
test('ZIP share is offered only when it is not another download',()=>{
 assert.match(source,/function supportsZipShare\(\)/);
 assert.match(source,/supportsZipShare\(\)\?B\('Compartir ZIP'/);
});
test('online settings describe actual central storage, not local SQLite or ZIP updater',()=>{
 assert.match(source,/function settings\(\)\{if\(globalThis\.EVEngineeringStore\)/);
 assert.match(source,/Actualizaciones|actualizaciones se publican desde Bonaire/);
});

test('managed sessions retain identity and preferences without local browser storage',()=>{
 assert.match(source,/EVEngineeringAccount\.info\(\)/);
 assert.match(source,/function engineeringCanLeave\(\).*pendingSave\(\)/);
 assert.match(source,/centralAccountAction\('logout'\)/);
 assert.match(source,/snap\.__evStudioPrefs=\{autoSaveEnabled,defaults:centralDefaults\}/);
 assert.match(source,/centralDefaults=raw\?\.__evStudioPrefs/);
 assert.match(source,/async function init\(\)\{if\(globalThis\.EVEngineeringStore\)/);
});

// Compare vendored assets to the recorded Git blob IDs, not just file names.
test('Bonaire ships the recorded EV Pro engineering assets without drift',()=>{
 const dir=new URL('../public/studio-engineering/',import.meta.url);
 const manifest=JSON.parse(readFileSync(new URL('source-version.json',dir),'utf8'));
 assert.equal(manifest.repository,'Jorge123tkd/EV-Pro-Estudio');
 assert.match(manifest.commit,/^[a-f0-9]{40}$/);
 for(const file of ['app.js','engine.js','library.js','style.css','favicon.svg','updater.js','business-menu.js']){
  // Git stores canonical LF text; Windows checkouts may use CRLF.
  const bytes=Buffer.from(readFileSync(new URL(file,dir),'utf8').replace(/\r\n/g,'\n'),'utf8');
  const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(hash,manifest.files[file], 'Engineering asset diverged: '+file);
 }
 // index.html is deliberately adapted to the sandboxed Bonaire bridge.
 const html=readFileSync(new URL('index.html',dir),'utf8');
 assert.match(html,/connect-src 'none'/);
 assert.ok(html.indexOf('src="bridge.js?')>=0 && html.indexOf('src="bridge.js?')<html.indexOf('src="app.js?'));
});

test('company detail keeps two primary actions and puts extra actions in one menu',()=>{
 const detail=extract('function companyView()','\nfunction addContact');
 const toolbar=detail.slice(0,detail.indexOf("+panel("));
 assert.match(toolbar,/B\('Editar expediente'/);
 assert.match(toolbar,/B\('\+ Nuevo proyecto'/);
 assert.match(toolbar,/menu\(\[/);
 assert.doesNotMatch(toolbar,/B\('Resumen integral ZIP'|B\('Proveedor · RFQ'|B\('Contratos con clientes'|B\('Respaldo integral del expediente'/);
});
test('global action menus close outside, on selection and Escape without touching other details',()=>{
 const code=extract('function closeActionMenus(', 'function menu(items)');
 const make=()=>({open:true,focus:false,querySelector(){return {focus:()=>{this.focus=true}}}});
 const a=make(),b=make(),ordinary=make(),listeners={};
 const doc={activeElement:null,querySelectorAll(sel){assert.equal(sel,'details.dots[open]');return [a,b].filter(x=>x.open)},querySelector(){return [a,b].find(x=>x.open)},addEventListener(type,fn){listeners[type]=fn}};
 vm.runInNewContext(code,{document:doc});
 const target=(menu,action=false)=>({closest:s=>s==='details.dots'?menu:s==='.dropdown button'&&action?{}:null});
 listeners.pointerdown({target:target(a)});assert.equal(a.open,true);assert.equal(b.open,false);
 listeners.click({target:target(a,true)});assert.equal(a.open,false);
 a.open=true;b.open=true;listeners.pointerdown({target:target(null)});assert.equal(a.open,false);assert.equal(b.open,false);
 a.open=true;listeners.keydown({key:'Escape',defaultPrevented:false});assert.equal(a.open,false);assert.equal(a.focus,true);assert.equal(ordinary.open,true);
});


test('contract center separates quote approval, contractual approval and optional web issue',()=>{
 const read=p=>readFileSync(new URL('../src/components/'+p,import.meta.url),'utf8');
 const q=read('QuoteManager.svelte'),c=read('ServiceContract.svelte'),s=read('StudioContracts.svelte');
 assert.match(q,/async function approveDraft[\s\S]*?await apiRequest\([^\n]*?\/submit'\+scopeQuery[^\n]*?;const r=await apiRequest\([^\n]*?\/review'\+scopeQuery[^\n]*?decision:'approve'/);
 assert.match(q,/if\(scopeQuery&&!deliveryEnabled\|\|!canReview\|\|busy\|\|v.issued_at\)return/);
 assert.match(c,/body!==undefined\?scopeQuery/);
 assert.match(c,/NO AUTORIZADA PARA ENTREGA NI FIRMA/);
 assert.match(c,/delivery-capability'\+scope/);
 assert.match(c,/response\.edit_token!==data\.draft\.edit_token/);
 assert.match(c,/scopeQuery\?\{revision:data\.draft\.revision\}:\{\}/);
 assert.match(s,/qaDeliveryAllowed=qaDraftAllowed&&capabilities.can_deliver===true/);
 assert.match(s,/capabilities.can_edit_drafts===true&&capabilities.request_id===link.request_id/);
 assert.match(q,/if\(!linked.customer_id\)throw Error/);
 assert.match(q,/v.valid_until<info.today/);
 assert.match(q,/Usar presupuesto y preparar contrato/);
 assert.match(s,/onUseContract=\{useContract\}/);
 assert.match(c,/reviewNote.trim\(\).length>=15&&legalReviewed/);
 assert.match(c,/bind:this=\{reviewPanel\}/);
 assert.match(c,/Ver \/ imprimir \/ guardar contrato PDF/);
 assert.match(c,/\['cancelled','completed'\]\.includes\(data.quote.request_status\)/);
});


test('private contract messaging normalizes Cuban contacts, uses exact request, and does not publish PDFs',async()=>{
 const {internationalPhone,requestPhone,deliveryLink,contractPdfName,validPdfBytes,contractEmail,contractEmailLink}=await import('../src/lib/contract-delivery.js');
 assert.equal(internationalPhone(' 5555-1234 '),'5355551234');
 assert.equal(internationalPhone('+1 (305) 555-1234'),'13055551234');
 assert.equal(internationalPhone('5355551234'),'5355551234');
 assert.equal(internationalPhone('3055551234'),'');
 assert.equal(internationalPhone('https://example.org'),'');
 assert.equal(requestPhone([{id:'other',customer_id:'c',phone:'+13055551234'},{id:'r1',description:'[Contacto por WhatsApp - sin cuenta]\nNombre: Cliente QA\nTeléfono: 55551234\n\nSolicitud'}],'r1'),'5355551234');
 assert.equal(requestPhone([{id:'r1',description:'Texto libre\nTeléfono: 55551234'}],'r1'),'');
 assert.equal(requestPhone([{id:'r1',description:'[Contacto por WhatsApp - sin cuenta]\nNombre: Cliente QA\nTeléfono: No informado\n\nTeléfono: 55551234'}],'r1'),'');
 assert.equal(requestPhone([{id:'other',customer_id:'c',phone:'+13055551234'}],'r1'),'');
 assert.equal(deliveryLink('whatsapp','+5355551234'),'https://wa.me/5355551234');
 assert.equal(deliveryLink('telegram','+5355551234'),'https://t.me/+5355551234');
 assert.throws(()=>deliveryLink('other','+5355551234'));
 assert.equal(contractPdfName('CTR/QA',2),'Contrato-CTR-QA-R2.pdf');
 assert.equal(contractEmail(' cliente+qa@example.com '),'cliente+qa@example.com');
 for(const bad of ['a@example.com,b@example.com','a@example.com\r\nBcc:x@example.com','a@example.com?bcc=x','a..b@example.com','a@-example.com'])assert.equal(contractEmail(bad),'');
 const mail=new URL(contractEmailLink('cliente+qa@example.com','CTR/QA',2));assert.equal(mail.protocol,'mailto:');assert.equal(decodeURIComponent(mail.pathname),'cliente+qa@example.com');assert.match(mail.searchParams.get('subject'),/CTR-QA-R2/);assert.equal(mail.searchParams.has('attachment'),false);assert.equal(mail.searchParams.has('bcc'),false);assert.throws(()=>contractEmailLink('a@example.com,b@example.com','x',1));
 assert.equal(validPdfBytes(new TextEncoder().encode('%PDF-1.4')),true);
 assert.equal(validPdfBytes(new TextEncoder().encode('<html>not pdf')),false);
 const source=readFileSync(new URL('../src/components/ServiceContract.svelte',import.meta.url),'utf8');
 assert.match(source,/navigator.share\(\{files:\[deliveryPdf!\]/);
 assert.match(source,/deliveryRevision===currentDeliveryKey\(\)/);
 assert.match(source,/requestPhone\(result.requests,requestId\)/);
 assert.match(source,/window.open\(url,'_blank','noopener,noreferrer'\)/);
 assert.match(source,/if\(!deliveryFileReady\(\)\|\|!deliveryChecked/);
 assert.match(source,/currentDeliveryKey\(\)!==key\|\|contactEmail!==recipient\|\|!emailReviewed/);
 assert.match(source,/Guardar PDF y abrir correo/);
});


test('Studio URL codec validates every original main and project module and commercial project route',async()=>{
 const {engineeringHash,parseStudioRoute,studioHash}=await import('../src/lib/studio-route.js');
 for(const page of ['home','companies','projects','library','tools','templates','backups','settings']){const route='#/'+page;assert.equal(engineeringHash(route),route);const v={kind:'engineering',route};assert.deepEqual(parseStudioRoute(studioHash(v)),v)}
 for(const page of ['overview','survey','loads','simulation','engineering','materials','originals','visuals','docs','schedule','budget','versions','export','projectBackup']){const v={kind:'engineering',route:'#/proyectos/p1/s1/'+page};assert.deepEqual(parseStudioRoute(studioHash(v)),v)}
 for(const section of ['contracts','residential','catalog','team','inventory','finance','backup','publication']){const v={kind:'business',section,project:['contracts','residential'].includes(section)?'p1':''};assert.deepEqual(parseStudioRoute(studioHash(v)),v)}
 assert.deepEqual(parseStudioRoute('#/directorio'),{kind:'directory'});
 assert.deepEqual(parseStudioRoute('#/ingenieria/empresas/c1'),{kind:'engineering',route:'#/empresas/c1'});
 for(const h of ['#/comercial/contracts','#/comercial/contracts/a/b','#/comercial/team/x','#/ingenieria/proyectos/p1/s1/invalid','#/ingenieria/empresas/%2f','#/ingenieria/../../x','#/comercial/logout','#/ingenieria/home?token=x'])assert.equal(parseStudioRoute(h),null);
});


test('versioned contract renderer keeps two models, private price data and explicit blank acceptance annex',async()=>{
 const {renderModelContract}=await import('../src/lib/contract-model-print.js');
 const terms={template_id:'marco-empresarial-v1',template_sha256:'qa',supplier:'<script>QA</script>',customer:'Cliente QA',subject:'Proyecto',document_date:'2026-12-06',cost_materials:'100',cost_labor:'50',cost_fuel:'0',cost_other:'0'};
 const model={id:terms.template_id,digest:'qa',title:'Contrato marco',sections:Array.from({length:16},(_,i)=>({number:i+1,title:'Cláusula '+(i+1),paragraphs:['Texto de prueba']})),annexes:['Equipos','Cronograma','Solicitud','Presupuesto','Acta de conformidad']};
 const html=renderModelContract(model,{terms,reference:'CTR-QA',revision:1},{items:[{description:'Equipo QA',quantity:1,unit_price_usd_cents:150,line_total_usd_cents:150}],total_cents:150,internal_notes:'COSTO PRIVADO QA'},false,'','');
 assert.match(html,/Cláusula 16/);assert.match(html,/Anexo 5/);assert.match(html,/FORMULARIO SIN DILIGENCIAR/);assert.match(html,/Mano de obra/);assert.doesNotMatch(html,/<script>QA/);assert.doesNotMatch(html,/COSTO PRIVADO QA/);
 assert.throws(()=>renderModelContract({...model,digest:'wrong'},{terms}, {},false,'',''));
 const api=readFileSync(new URL('../../api/src/contract-models.ts',import.meta.url),'utf8');
 assert.match(api,/type==='persona'\?\['simplificado-v1'\]/);assert.match(api,/\(type==='empresa_privada'\|\|type==='mipyme'\)\?\['simplificado-v1','marco-empresarial-v1'\]/);assert.match(api,/type==='estatal'\?\['marco-empresarial-v1'\]/);
 const route=readFileSync(new URL('../../api/src/routes/contracts.ts',import.meta.url),'utf8');
 assert.match(route,/!modelIds\(classification.customer_type\).includes\(selected\)/);
 assert.match(route,/body.length>16000/);
});


test('enterprise budget accepts numeric cent strings, not a literal backslash',()=>{const route=readFileSync(new URL('../../api/src/routes/contracts.ts',import.meta.url),'utf8');const expr=route.match(/costs\.some\(k=>typeof b\[k\]!=='string'\|\|!([^\n]+?)\.test\(b\[k\]\)/)?.[1];assert.ok(expr);const re=vm.runInNewContext(expr);assert.equal(re.test('125000'),true);assert.equal(re.test('0'),true);assert.equal(re.test('-1'),false);assert.equal(re.test('1.2'),false);assert.equal(re.test('x'),false)});


test('actual immutable contract source includes sixteen original enterprise clauses and five annexes',async()=>{
 const raw=readFileSync(new URL('../../api/src/contract-models.ts',import.meta.url),'utf8');
 const json=raw.match(/CONTRACT_MODELS=([\s\S]*?) as const;/)?.[1];assert.ok(json);
 const models=JSON.parse(json);assert.deepEqual(Object.keys(models).sort(),['marco-empresarial-v1','simplificado-v1']);
 const enterprise=models['marco-empresarial-v1'];assert.deepEqual(enterprise.sections.map(s=>s.number),Array.from({length:16},(_,i)=>i+1));assert.equal(enterprise.annexes.length,5);
 assert.match(enterprise.sections[4].paragraphs.join(' '),/90 días naturales/);assert.match(enterprise.sections[4].paragraphs.join(' '),/15 días naturales/);
 assert.match(enterprise.sections[9].paragraphs.join(' '),/0,14 por ciento/);assert.equal(models['simplificado-v1'].sections.length,9);
 const {renderModelContract}=await import('../src/lib/contract-model-print.js');
 for(const model of Object.values(models)){
  const digest=createHash('sha256').update(JSON.stringify(model)).digest('hex');
  const terms={template_id:model.id,template_sha256:digest,supplier:'Empresa QA',customer:'Cliente QA',subject:'Proyecto QA',document_date:'2026-12-06',coordinator_supplier:'Coordinador QA',coordinator_customer:'Representante QA',notices_supplier:'Aviso QA',notices_customer:'Contacto QA',cost_materials:'0',cost_labor:'100',cost_fuel:'0',cost_other:'0'};
  const html=renderModelContract({...model,digest},{terms,reference:'CTR-QA',revision:1},{items:[],total_cents:100},false,'','');
  assert.doesNotMatch(html,/\{\{(?:coordinator|notices)_/);assert.match(html,/BORRADOR PARA REVISIÓN/);for(const a of model.annexes)assert.ok(html.includes(a),a);
 }
});


test('contract steps report exact missing fields and enforce commercial annex totals',async()=>{
 const {contractStepIssues}=await import('../src/lib/contract-flow.js');
 const v={modelId:'',allowedModels:['simplificado-v1','marco-empresarial-v1'],legacy:false,reference:'CTR-QA',terms:{subject:'Proyecto QA',document_date:'2026-12-06',customer:'Cliente QA',coordinator:'Coordinador QA'},groups:[{fields:[['customer','Cliente']]},{fields:[['scope','Alcance']]},{fields:[['payment','Pago']]}],modelFields:[['coordinator','Coordinador']],costFields:[['a','Materiales'],['b','Mano de obra']],costs:{a:10,b:20},total:3000};
 assert.match(contractStepIssues(0,v).join(' '),/Selecciona/);
 v.modelId='marco-empresarial-v1';assert.deepEqual(contractStepIssues(0,v),[]);assert.deepEqual(contractStepIssues(1,v),[]);
 assert.match(contractStepIssues(2,v).join(' '),/Alcance/);assert.deepEqual(contractStepIssues(4,v),[]);v.costs.b=21;assert.match(contractStepIssues(4,v).join(' '),/suma/);
});


test('quote material import is explicitly selected and never copies private costs',async()=>{const {projectMaterialChoices,selectedQuoteMaterials}=await import('../src/lib/quote-materials.js');const rows=projectMaterialChoices({sites:[{id:'s1',name:'Sede QA',materials:[{id:'a',name:'Panel',qty:3,unit:'ud',cost:999,price:888,note:'PRIVATE-QA'},{id:'b',name:'Cable',qty:'',suggestionKey:'wire'},{id:'c',name:'Breaker',qty:2,dataStatus:'Incompatible'}]}]});assert.equal(rows.length,2);assert.equal(rows[1].quantity,null);assert.doesNotMatch(JSON.stringify(rows),/PRIVATE-QA|999|888/);assert.deepEqual(selectedQuoteMaterials(rows,[rows[0].id],60),[{description:'Panel · (ud)',quantity:3}]);assert.throws(()=>selectedQuoteMaterials(rows,[rows[1].id],60));assert.throws(()=>selectedQuoteMaterials(rows,[rows[0].id],0));});


test('new technical inventories are opt-in and selected suggestions are not duplicated',()=>{const source=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');const start=source.indexOf('function automaticInventory(s)'),end=source.indexOf('function addInventorySuggestion',start);assert.ok(start>=0&&end>start);const suggestions=[{key:'pv',name:'Panel'},{key:'wire',name:'Cable'}];const context=vm.createContext({suggestions:()=>suggestions});vm.runInContext(source.slice(start,end),context);const s={autoMaterials:false,materials:[{id:'m',suggestionKey:'pv',name:'Panel seleccionado'}]};assert.equal(context.inventory(s).length,1);s.autoMaterials=true;assert.equal(context.inventory(s).length,2);assert.equal(context.inventory(s)[0].key,'wire');assert.match(source,/scenarios:\[\],autoMaterials:false/);});


test('fixing a suggestion keeps the same private cost and supplier quote identity',()=>{const source=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');const start=source.indexOf('function costKey('),end=source.indexOf('function linkedCosts(',start);const context=vm.createContext({});vm.runInContext(source.slice(start,end),context);assert.equal(context.costKey({key:'pv',designCatalogId:'ref'},0),context.costKey({id:'m',suggestionKey:'pv',designCatalogId:'ref'},0));assert.equal(context.costKey({id:'m'},0),'manual:m');assert.match(source,/function freezeAutomaticInventory\(\)/);assert.match(source,/s\.materials\.push\(\.\.\.rows\.map\(fixedSuggestion\)\);s\.autoMaterials=false/);assert.match(source,/f\.inventorySignature===financeInventorySignature\(s\)/);assert.match(source,/Preparar presupuesto del cliente/);assert.match(source,/Exportar ofertas anteriores/);});
