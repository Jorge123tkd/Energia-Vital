import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {applyScopedEdits,scopedSiteKeys} from '../src/lib/studio-v2-editor.js';
const source=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');
const start=source.indexOf('const SUB='),end=source.indexOf('const statuses=',start);
const menu=source.slice(start,end);
test('discipline menu preserves every canonical project view and finance guard',()=>{
 const data={page:'overview',site:()=>({}),E:String,arg:JSON.stringify,canSeeFinance:()=>false};
 const info=vm.runInNewContext(menu+'\n({views:SUB.map(v=>v[0]),groups:DISCIPLINE_GROUPS.map(g=>({id:g.id,items:g.items.map(v=>v[0])})),html:projectDisciplineNav({id:"p1"})})',data);
 const reachable=new Set(['overview',...info.groups.flatMap(g=>g.items)]);
 assert.deepEqual([...reachable].sort(),[...info.views].sort());
 assert.doesNotMatch(info.html,/Presupuesto privado/);
 assert.match(info.html,/aria-expanded="false"/);
 assert.equal(info.groups.filter(g=>g.items.includes('materials')).length,3);
});
test('V2 validates discipline records and never changes electrical values or sibling installations',()=>{
 const project={id:'p1',sites:[{id:'s1',panels:12,work:6,materials:[{id:'m1',name:'Panel',qty:12,unit:'ud'}],opaque:{keep:true}},{id:'s2',panels:8}]};
 const changes=[{site:'s1',key:'civilEngineering',value:{length:12.5,width:8,height:null,review:'Preliminar'}},{site:'s1',key:'developmentEngineering',value:{interfaces:'Revisar cubierta',review:'Pendiente'}},{site:'s1',key:'disciplineScope',value:{electrical:true,civil:true,development:false}}];
 const next=applyScopedEdits(project,changes);
 assert.equal(next.sites[0].civilEngineering.length,12.5);
 assert.equal(next.sites[0].disciplineScope.development,false);
 assert.equal(next.sites[0].panels,12);
 assert.deepEqual(next.sites[0].materials,project.sites[0].materials);
 assert.deepEqual(next.sites[0].opaque,{keep:true});
 assert.deepEqual(next.sites[1],project.sites[1]);
 assert.equal(project.sites[0].civilEngineering,undefined);
 for(const c of changes)assert.ok(scopedSiteKeys.includes(c.key));
 for(const value of [{length:-1},{width:10001},{height:'12'},{review:'Seguro'},{foreign:'x'},{source:'data:text/plain;base64,a'}])
  assert.throws(()=>applyScopedEdits(project,[{site:'s1',key:'civilEngineering',value}]));
 assert.throws(()=>applyScopedEdits(project,[{site:'s1',key:'disciplineScope',value:{civil:'true'}}]));
 assert.throws(()=>applyScopedEdits(next,[{site:'s1',key:'civilEngineering',value:{length:10}}]));
});

test('civil takeoff is explicit, bounded, preliminary and does not duplicate inventory',async()=>{
 const start=source.indexOf('const CIVIL_FIELDS='),end=source.indexOf('function civilElectricalSummary(',start);
 assert.ok(start>=0&&end>start);
 const site={disciplineScope:{civil:true},materials:[],civilTakeoff:{profileCount:4,profileLength:6,supportCount:100,anchorsPerSupport:2,concreteCount:2,concreteLength:1,concreteWidth:0.5,concreteDepth:0.2,reserve:10,source:'Plano QA'}};
 let writes=0,confirmations=0,confirmed=false;
 const context={site:()=>site,disciplineScope:s=>s.disciplineScope,uid:()=> 'm'+(site.materials.length+1),touch:()=>writes++,render:()=>{},toast:()=>{},engineeringDecision:()=>{confirmations++;return confirmed},E:String,fmt:(n)=>String(n),arg:JSON.stringify,B:(label)=>label};
 const fn=vm.runInNewContext(source.slice(start,end)+'\n({civilTakeoffRows,addCivilTakeoff,civilTakeoffResults,refreshCivilTakeoff,civilInventoryStale})',context);
 const rows=fn.civilTakeoffRows(site);assert.deepEqual(Array.from(rows,r=>r.qty),[26.4,110,220,0.22]);
 assert.equal(site.materials.length,0);
 await fn.addCivilTakeoff('profiles');assert.equal(writes,0);
 confirmed=true;await fn.addCivilTakeoff('profiles');assert.equal(writes,1);assert.equal(site.materials[0].qty,26.4);assert.equal(site.materials[0].discipline,'civil');assert.equal(site.materials[0].dataStatus,'Calculado preliminar');
 await fn.addCivilTakeoff('profiles');assert.equal(writes,1);assert.equal(confirmations,2);
 site.civilTakeoff.profileLength=5;assert.match(fn.civilTakeoffResults(site),/Cantidad\/unidad diferente/);assert.equal(site.materials[0].qty,26.4);
 assert.equal(fn.civilInventoryStale(site,site.materials[0]),true);
 confirmed=false;await fn.refreshCivilTakeoff('profiles');assert.equal(writes,1);
 confirmed=true;site.privateFinance={confirmed:true};const oldId=site.materials[0].id;
 await fn.refreshCivilTakeoff('profiles');assert.equal(writes,2);assert.equal(site.materials[0].qty,22);assert.equal(site.materials[0].id,oldId);assert.equal(site.privateFinance.confirmed,false);assert.equal(fn.civilInventoryStale(site,site.materials[0]),false);
 site.civilTakeoff.source='';await fn.addCivilTakeoff('anchors');assert.equal(writes,2);assert.equal(fn.civilInventoryStale(site,site.materials[0]),true);
 site.civilTakeoff.source='Plano QA';site.disciplineScope.civil=false;await fn.addCivilTakeoff('anchors');assert.equal(writes,2);
 site.civilTakeoff.supportCount=1.5;assert.equal(fn.civilTakeoffRows(site)[1].qty,null);
});
test('V2 civil takeoff fields reject invalid counts, dimensions and unknown fields',()=>{
 const project={id:'p1',sites:[{id:'s1',panels:12},{id:'s2',panels:8}]};
 const apply=value=>applyScopedEdits(project,[{site:'s1',key:'civilTakeoff',value}]);
 const value={profileCount:4,profileLength:6,reserve:10,source:'Plano QA'};
 const result=apply(value);assert.deepEqual(result.sites[0].civilTakeoff,value);assert.deepEqual(result.sites[1],project.sites[1]);assert.equal(project.sites[0].civilTakeoff,undefined);
 for(const bad of [{profileCount:1.2},{supportCount:-1},{anchorsPerSupport:1000001},{reserve:101},{concreteDepth:'1'},{source:'data:text/plain,abc'},{unsafe:true}])assert.throws(()=>apply(bad));
});

test('discipline cost groups keep currencies, missing prices and duplicate keys separate',()=>{
 const start=source.indexOf('function directCostAmount('),end=source.indexOf('function disciplineCostSummary(',start);
 const disciplines={electrical:'Eléctrica',civil:'Civil',development:'Desarrollo',shared:'Compartido',unclassified:'Sin clasificar'};
 const group=vm.runInNewContext(source.slice(start,end)+'\ndisciplineCostGroups',{DISCIPLINES:disciplines,disciplineValue:v=>Object.hasOwn(disciplines,v)?v:'unclassified'});
 const result=group([{key:'a',discipline:'civil',qty:4,cost:25,currency:'USD'},{key:'b',discipline:'civil',qty:2,cost:10,currency:'EUR'},{key:'c',discipline:'shared',qty:1,cost:5,currency:'USD'},{key:'d',discipline:'electrical',qty:1,cost:'',currency:'USD'},{key:'e',discipline:'civil',qty:1,cost:7,currency:'USD'},{key:'e',discipline:'electrical',qty:1,cost:7,currency:'USD'}]);
 const civil=result.find(g=>g.key==='civil');assert.equal(civil.count,3);assert.equal(civil.pending,1);assert.equal(civil.totals.get('USD'),100);assert.equal(civil.totals.get('EUR'),20);
 assert.equal(result.find(g=>g.key==='electrical').pending,2);assert.equal(result.find(g=>g.key==='shared').totals.get('USD'),5);
 assert.equal(result.reduce((n,g)=>n+g.count,0),6);
});
test('internal discipline report uses an allowlist, retains installations and excludes financial fields',()=>{
 const start=source.indexOf('function disciplineReportRows('),end=source.indexOf('function disciplineReportPanel(',start);
 const disciplines={electrical:'Eléctrica',civil:'Civil',development:'Desarrollo',shared:'Compartido',unclassified:'Sin clasificar'};
 const label=v=>Object.hasOwn(disciplines,v)?v:'unclassified';
 const fn=vm.runInNewContext(source.slice(start,end)+'\n({disciplineReportRows,disciplineReportBody})',{DISCIPLINES:disciplines,TECH_DISCIPLINES:['electrical','civil','development'],disciplineValue:label,matchesDiscipline:(r,f)=>f==='all'||label(r.discipline)===f,inventory:s=>s.materials,civilInventoryStale:()=>false,disciplineScope:s=>s.disciplineScope||{},disciplineCoordinationResults:()=>'<p>Estado documental</p>',E:v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
 const project={name:'Proyecto QA',privateFinance:'SECRET-FINANCE',sites:[{name:'Sede 1',disciplineScope:{civil:true},civilEngineering:{length:12,source:'SECRET-SOURCE'},materials:[{name:'Perfil <script>',discipline:'civil',qty:4,unit:'m',cost:'SECRET-COST',note:'SECRET-NOTE'},{name:'Panel QA',discipline:'electrical',qty:2,unit:'ud'}],files:[{name:'SECRET-FILE'}]},{name:'Sede 2',materials:[{name:'Perfil QA',discipline:'civil',qty:3,unit:'m'}]}]};
 const civil=fn.disciplineReportBody(project,'civil');assert.match(civil,/NO AUTORIZADO PARA ENTREGA/);assert.match(civil,/Perfil &lt;script&gt;/);assert.match(civil,/Sede 2/);assert.doesNotMatch(civil,/Panel QA|SECRET-|<script>/);
 const all=fn.disciplineReportBody(project,'all');assert.match(all,/Panel QA/);assert.doesNotMatch(all,/SECRET-/);
});
test('quote material selection shows discipline and preliminary state without copying private costs',async()=>{
 const {projectMaterialChoices,selectedQuoteMaterials}=await import('../src/lib/quote-materials.js');
 const choices=projectMaterialChoices({sites:[{id:'s1',name:'Sede QA',materials:[{id:'m1',name:'Perfil QA',discipline:'civil',dataStatus:'Calculado preliminar',qty:2,unit:'m',privateCost:800,note:'SECRET-NOTE'}]}]});
 assert.match(choices[0].source,/Ingeniería civil/);assert.match(choices[0].source,/Cantidad preliminar/);
 assert.doesNotMatch(JSON.stringify(choices),/800|SECRET-NOTE/);
 assert.deepEqual(selectedQuoteMaterials(choices,[choices[0].id],60),[{description:'Perfil QA · (m)',quantity:2}]);
 const civilSite={id:'civil',name:'Sede civil',civilTakeoff:{profileCount:4,profileLength:6,reserve:10,source:'Plano QA'},materials:[{id:'p',name:'Perfiles estructurales',civilTakeoffKey:'profiles',discipline:'civil',dataStatus:'Calculado preliminar',qty:26.4,unit:'m'}]};
 const current=projectMaterialChoices({sites:[civilSite]});assert.equal(current[0].quantity,26.4);assert.match(current[0].source,/Cantidad preliminar/);
 civilSite.civilTakeoff.profileLength=5;
 const stale=projectMaterialChoices({sites:[civilSite]});assert.equal(stale[0].quantity,null);assert.match(stale[0].source,/Desactualizado/);assert.match(stale[0].quantityNote,/recalcular/);
 assert.throws(()=>selectedQuoteMaterials(stale,[stale[0].id],60),/cantidad válida/);
 civilSite.civilTakeoff.profileLength=6;civilSite.materials.push({...civilSite.materials[0],id:'duplicate'});
 assert.equal(projectMaterialChoices({sites:[civilSite]})[0].quantity,null);
 civilSite.materials.pop();civilSite.disciplineScope={civil:false};
 assert.equal(projectMaterialChoices({sites:[civilSite]})[0].quantity,null);

});

test('internal discipline CSV export is an allowlisted materials-only artifact',()=>{
 const start=source.indexOf('function disciplineReportRows('),end=source.indexOf('function disciplineReportPanel(',start);
 assert.ok(start>=0&&end>start);
 const disciplines={electrical:'Eléctrica',civil:'Civil',development:'Desarrollo',shared:'Compartido',unclassified:'Sin clasificar'};
 const fn=vm.runInNewContext(source.slice(start,end)+'\ndisciplineReportCsvRows',{DISCIPLINES:disciplines,TECH_DISCIPLINES:['electrical','civil','development'],disciplineValue:v=>Object.hasOwn(disciplines,v)?v:'unclassified',matchesDiscipline:(r,f)=>f==='all'||(Object.hasOwn(disciplines,r.discipline)?r.discipline:'unclassified')===f,inventory:s=>s.materials,civilInventoryStale:()=>false,E:v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
 const p={sites:[{name:'Sede QA',materials:[{name:'Perfil QA',discipline:'civil',unit:'m',qty:12,dataStatus:'Calculado preliminar',cost:'SECRET-COST',note:'SECRET-NOTE'},{name:'Panel QA',discipline:'electrical',unit:'ud',qty:4,cost:'SECRET-COST'}]},{name:'Sucursal QA',materials:[{name:'Anclaje QA',discipline:'civil',unit:'ud',qty:8}]}]};
 const rows=fn(p,'civil');assert.deepEqual(Array.from(rows[0]),['Instalación','Disciplina','Material','Unidad','Cantidad','Estado']);assert.equal(rows.length,3);assert.equal(rows[1][0],'Sede QA');assert.equal(rows[2][0],'Sucursal QA');assert.doesNotMatch(JSON.stringify(rows),/SECRET-COST|SECRET-NOTE/);
});

test('QA private discipline archive uses confirmed metadata, escapes HTML and neutralizes spreadsheet formulas',async()=>{
 const {privateDisciplineReport}=await import('../src/lib/studio-v2-editor.js');
 const p={id:'p1',name:'Proyecto QA',privateFinance:'SECRET-FINANCE',sites:[{id:'s1',name:'Sede QA',autoMaterials:true,materials:[{name:'=HYPERLINK("bad")',discipline:'civil',qty:12,unit:'m',cost:'SECRET-COST',note:'SECRET-NOTE'},{name:'<script>unsafe</script>',discipline:'civil',qty:2,unit:'ud'},{name:'Panel QA',discipline:'electrical',qty:3,unit:'ud'}],images:[{data:'SECRET-IMAGE'}]}]};
 const report=privateDisciplineReport(p,'r1','civil');
 assert.equal(report.count,2);assert.match(report.html,/Revisión: r1/);assert.match(report.html,/&lt;script&gt;unsafe/);assert.match(report.html,/sugerencias no confirmadas/);
 assert.doesNotMatch(report.html,/SECRET-|Panel QA|<script>/);
 const bytes=Buffer.from(report.bytes);assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(bytes.includes(Buffer.from('materiales.csv')));assert.ok(bytes.includes(Buffer.from("'=HYPERLINK")));assert.ok(!bytes.includes(Buffer.from('SECRET-')));
 assert.throws(()=>privateDisciplineReport(p,'r1','../../unsafe'));
 assert.throws(()=>privateDisciplineReport(p,'','civil'));
});

test('scoped classification accepts canonical values and unchanged legacy rows only',()=>{
 const legacy={id:'m1',name:'Legado',qty:1,discipline:'old-custom'};
 const p={id:'p1',sites:[{id:'s1',materials:[legacy]}]};
 const apply=value=>applyScopedEdits(p,[{site:'s1',key:'materials',value}]);
 assert.equal(apply([legacy,{id:'m2',name:'Perfil',qty:2,discipline:'civil'}]).sites[0].materials.length,2);
 assert.throws(()=>apply([{...legacy,qty:3}]),/Clasificación/);
 assert.throws(()=>apply([legacy,{id:'m2',name:'Nuevo',qty:1,discipline:'all'}]),/Clasificación/);
 assert.equal(apply([{...legacy,qty:3,discipline:'unclassified'}]).sites[0].materials[0].qty,3);
 const asset={assetId:'a1',name:'Imagen QA',data:{__evAsset:'a'.repeat(64)}};
 const imageProject={id:'p1',sites:[{id:'s1',images:[asset]}]};
 const edit=discipline=>applyScopedEdits(imageProject,[{site:'s1',key:'images',value:[{...asset,discipline}]}]);
 assert.equal(edit('civil').sites[0].images[0].discipline,'civil');assert.throws(()=>edit('all'),/Clasificación/);
});

test('ordinary discipline CSV also protects leading whitespace and spreadsheet formulas',()=>{
 const line=source.split('\n').find(l=>l.startsWith('function csv(rows)'));
 assert.ok(line);
 const csv=vm.runInNewContext(line+'\ncsv');
 assert.equal(csv([['=1+2','  +1','\t@SUM(A1)','Normal']]),'"\'=1+2","\'  +1","\'\t@SUM(A1)","Normal"');
});
test('internal PDF is never preapproved or automatically printed',()=>{
 const from=source.indexOf('async function exportDisciplinePdf()'),end=source.indexOf('async function exportDisciplineZip()',from);
 const fn=vm.runInNewContext(source.slice(from,end)+'\nexportDisciplinePdf',{canSeeFinance:()=>true,project:()=>({name:'QA'}),selectiveAssets:false,dirty:false,copy:v=>v,disciplineReportFilter:'civil',clientPage:()=>'<p>QA</p>',disciplineReportBody:()=>'',slug:v=>v,openPrintable:(html,autoPrint,options)=>({autoPrint,options})});
 return fn().then(r=>{assert.equal(r.autoPrint,false);assert.equal(r.options.approved,false);assert.equal(r.options.internalPdf,true);assert.equal(r.options.intent,'pdf')});
});

test('confirmed discipline archive labels stale civil rows without changing the saved amount',async()=>{
 const {privateDisciplineReport}=await import('../src/lib/studio-v2-editor.js');
 const p={id:'p1',name:'QA',sites:[{id:'s1',name:'Sede',civilTakeoff:{profileCount:4,profileLength:5,reserve:10,source:'Plano QA'},materials:[{id:'m1',civilTakeoffKey:'profiles',discipline:'civil',name:'Perfil QA',unit:'m',qty:26.4,dataStatus:'Calculado preliminar'}]}]};
 const r=privateDisciplineReport(p,'r1','civil');assert.match(r.html,/Desactualizado · recalcular/);assert.match(r.html,/26.4/);assert.equal(p.sites[0].materials[0].qty,26.4);
});

test('stale civil cost stays pending rather than contributing to private totals',()=>{
 const start=source.indexOf('function costKey('),end=source.indexOf('function editLinked(',start);
 const p={materials:[{id:'m1',name:'Perfil',qty:26.4,discipline:'civil',civilTakeoffKey:'profiles'}],materialCosts:{'manual:m1':{cost:10,currency:'USD'}}};
 let stale=true;
 const fn=vm.runInNewContext(source.slice(start,end)+'\nlinkedCosts',{inventory:s=>s.materials,quoteSignature:()=>'',civilInventoryStale:()=>stale,disciplineValue:v=>v});
 assert.equal(fn(p)[0].qty,'');assert.equal(fn(p)[0].cost,10);
 stale=false;assert.equal(fn(p)[0].qty,26.4);assert.equal(p.materials[0].qty,26.4);
});

test('selective business navigation preserves project, pending writes, form changes and administrator guard',async()=>{
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const line=frame.split('\n').find(l=>l.includes("if(['contracts','residential','inventory','finance','team','publication'].includes(data.section)"));
 assert.ok(line);
 const run=new (async()=>{}).constructor('data','inspection','operations','scopedEditPending','scopedAlternativePending','projectCatalogPending','scopedProjectRevision','account','sessionStorage','ADMIN_TOKEN_KEY','token','showBusiness','section','businessInputChanged','askStudio',line);
 const base={data:{section:'residential',projectId:'p1'},inspection:{projectEdits:true,project:'p1'},operations:0,scopedEditPending:null,scopedAlternativePending:null,projectCatalogPending:null,scopedProjectRevision:'r1',account:{role:'admin'},sessionStorage:{getItem:()=> 'qa'},ADMIN_TOKEN_KEY:'token',token:'qa',section:'engineering',businessInputChanged:false,window:{confirm:()=>true}};
 const check=async(overrides,expected)=>{const c={...base,...overrides},opened=[];await run(c.data,c.inspection,c.operations,c.scopedEditPending,c.scopedAlternativePending,c.projectCatalogPending,c.scopedProjectRevision,c.account,c.sessionStorage,c.ADMIN_TOKEN_KEY,c.token,v=>opened.push(v),c.section,c.businessInputChanged,c.window.confirm);assert.equal(opened.length,expected?1:0);if(expected)assert.deepEqual(opened[0],{section:c.data.section,project:'p1'})};
 await check({},true);await check({data:{section:'contracts',projectId:'p1'}},true);
 await check({data:{section:'residential',projectId:'p2'}},false);
 for(const section of ['inventory','finance','team','publication']){
  await check({data:{section,projectId:'p1'}},true);
  await check({data:{section}},true);
  await check({data:{section,projectId:'p2'}},false);
 }
 await check({data:{section:'contracts'}},false);await check({data:{section:'backup'}},false);
 await check({inspection:{...base.inspection,projectEdits:false}},false);
 for(const k of ['operations','scopedEditPending','scopedAlternativePending','projectCatalogPending'])await check({[k]:1},false);
 await check({scopedProjectRevision:''},false);
 await check({account:{role:'worker'}},false);await check({sessionStorage:{getItem:()=>null}},false);
 await check({section:'residential'},false);
 await check({section:'finance',businessInputChanged:true,window:{confirm:()=>false}},false);
 await check({section:'finance',businessInputChanged:true},true);
 assert.match(frame,/residentialOnly=\{section==='residential'\}/);
 assert.match(frame,/focus=\{section==='inventory'\?'materials':section==='finance'\?'finance'/);
});
test('scoped residential commercial view rejects incorrect classification and uses residential link endpoint',()=>{
 const ui=readFileSync(new URL('../src/components/StudioContracts.svelte',import.meta.url),'utf8');
 const gate=ui.split('\n').find(l=>l.includes("if(residentialOnly&&(!qaScope||c.type!=='Residencial'))"));
 assert.ok(gate);
 const check=new Function('residentialOnly','qaScope','c',gate);
 check(true,{}, {type:'Residencial'});
 assert.throws(()=>check(true,null,{type:'Residencial'}));
 assert.throws(()=>check(true,{}, {type:'Empresa privada'}));
 check(false,null,{type:'Empresa privada'});
 const linkLine=ui.split('\n').find(l=>l.includes('const linkRoute='));
 const link=new Function('residentialOnly','projectId','projectRoute',linkLine+';return linkRoute();');
 assert.equal(link(true,'p1',()=>'/contracts/p1'),'/api/quotes/residential/project/p1/link');
 assert.equal(link(false,'p1',()=>'/contracts/p1'),'/contracts/p1/link');
 assert.match(ui,/residentialOnly&&found\.customer_type!=='persona'/);
 assert.match(ui,/residentialOnly&&directType!=='persona'/);
 assert.match(ui,/residentialOnly&&row\.customer_type!=='persona'/);
 assert.match(ui,/customer_type:'persona'/);
 assert.match(ui,/result\.requests\.some\(\(r:Entry\)=>r\.customer_type!=='persona'\)/);
 assert.equal((ui.match(/linkRoute\(\)\+qaQuery\(\)/g)||[]).length,2);
});

test('scoped residential survey uses the confirmed request and never mounts an unscoped quote editor',()=>{
 const survey=readFileSync(new URL('../src/components/ResidentialCommercial.svelte',import.meta.url),'utf8');
 const center=readFileSync(new URL('../src/components/StudioContracts.svelte',import.meta.url),'utf8');
 assert.match(survey,/if\(projectId&&!scopeQuery\)/);
 assert.match(survey,/const surveyPath=\(\)=>base\+'\/requests\/'\+encodeURIComponent\(id\)\+scopeQuery/);
 assert.match(survey,/apply\(await call\(surveyPath\(\)\)\)/);
 assert.match(survey,/call\(surveyPath\(\),\{expected_revision:revision,survey:body\}\)/);
 assert.match(survey,/onProposal\?\.\(ready&&!dirty&&!busy&&!error\?proposal:null\)/);
 assert.match(survey,/\{#if id&&!scopeQuery&&!onProposal\}/);
 assert.match(center,/ResidentialCommercial \{token\} requestId=\{link\.request_id\} canReview=\{true\} scopeQuery=\{draftQuery\(\)\}/);
 assert.match(center,/residentialProposal=\{residentialOnly\?residentialProposal:null\} scopeQuery=\{draftQuery\(\)\}/);
});

test('scoped residential materials retain revision context and permit only project material and procurement actions',()=>{
 const read=name=>readFileSync(new URL('../src/components/'+name+'.svelte',import.meta.url),'utf8');
 const panel=read('ResidentialMaterials'),actions=read('StudioCommercialActions'),center=read('StudioContracts');
 assert.match(panel,/encodeURIComponent\(requestId\)\+scopeQuery/);
 assert.match(panel,/encodeURIComponent\(projectId\)\+scopeQuery\+\(more&&cursor\?/);
 assert.match(panel,/if\(scopeQuery\)\{busy=false;return\}/);
 assert.match(panel,/projectScoped=\{true\} \{scopeQuery\} onSaved/);
 assert.match(actions,/scopeQuery&&!?\['requirement','movement','order','decision'\]\.includes/);
 assert.match(actions,/scopeQuery&&!\['reserve','release','issue','consume','return'\]\.includes\(kind\)/);
 assert.match(actions,/commit\(base\+'\/movements'\+scopeQuery,/);
 assert.match(actions,/commit\(base\+'\/projects\/'\+encodeURIComponent\(project\)\+'\/requirements'\+scopeQuery,/);
 assert.match(actions,/collect\(base\+'\/procurement\/orders'\+scopeQuery,'orders'\)/);
 assert.match(actions,/commit\(base\+'\/procurement\/orders'\+scopeQuery,/);
 assert.match(actions,/commit\(base\+'\/procurement\/receipts'\+scopeQuery,/);
 assert.match(actions,/encodeURIComponent\(orderId\)\+'\/decision'\+scopeQuery/);
 assert.match(center,/ResidentialMaterials \{token\} \{projectId\} \{projectName\} requestId=\{link\.request_id\} scopeQuery=\{draftQuery\(\)\}/);
 assert.match(center,/residential=\{residentialOnly\|\|link\.customer_type==='persona'\}/);
 assert.match(panel,/if\(!residential&&!scopeQuery\)/);
 assert.match(panel,/if\(residential\)\{\s*try\{const r=await get\('\/api\/quotes\/residential\/requests\//);
 assert.match(panel,/!closed&&!surveyError&&\(!residential\|\|revision!==null\)/);
});


test('scoped finance uses confirmed project, separate amounts and exact revision-bound actions',()=>{
 const read=name=>readFileSync(new URL('../src/components/'+name+'.svelte',import.meta.url),'utf8');
 const panel=read('StudioProjectFinance'),actions=read('StudioCommercialActions'),center=read('StudioContracts');
 const api=readFileSync(new URL('../../api/src/routes/business-finance.ts',import.meta.url),'utf8');
 assert.match(panel,/encodeURIComponent\(projectId\)\+scopeQuery/);
 assert.match(panel,/r\.project\?\.project_id!==projectId\|\|r\.project\?\.request_id!==requestId/);
 assert.match(panel,/r\.manualEvidenceOnly!==true\|\|r\.currencyConversion!==false\|\|r\.profitCalculated!==false/);
 assert.match(panel,/projectScoped=\{true\} \{scopeQuery\}/);
 assert.match(center,/StudioProjectFinance \{token\} \{projectId\} \{projectName\} requestId=\{link\.request_id\} scopeQuery=\{draftQuery\(\)\}/);
 assert.match(actions,/collect\(finance\+'\/payables'\+scopeQuery,'payables'\)/);
 assert.match(actions,/encodeURIComponent\(project\)\+'\/contract'\+scopeQuery/);
 assert.match(actions,/commit\(finance\+'\/obligations'\+scopeQuery,/);
 assert.match(actions,/commit\(finance\+'\/supplier-payments'\+scopeQuery,/);
 assert.match(api,/verifyStudioQuoteRevisionBinding\(c.env,b.quoteId,proof\)/);
 assert.match(api,/d\.decision='accept'/);
 assert.match(api,/STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED!=='true'/);
});

test('V2 member management and publication avoid legacy technical writes',()=>{
 const read=name=>readFileSync(new URL('../src/components/'+name+'.svelte',import.meta.url),'utf8');
 const center=read('StudioContracts'),team=read('StudioManagement'),publication=read('StudioPublication');
 assert.match(center,/StudioManagement \{token\} projects=\{\[\{id:projectId,name:projectName\}\]\} membersOnly=\{!qaDraftAllowed\} fixedProject=\{projectId\} scopeQuery=\{qaDraftAllowed\?draftQuery\(\):''\}/);
 assert.match(team,/project=\$state\(untrack\(\(\)=>fixedProject\)\)/);
 assert.match(team,/scopeQuery&&project!==fixedProject/);
 assert.match(team,/encodeURIComponent\(project\)\+'\/assignments'\+scopeQuery,'assignments'/);
 assert.match(team,/encodeURIComponent\(target\)\+scopeQuery,add\?'PUT':'DELETE'/);
 assert.match(team,/bind:value=\{project\} disabled=\{busy\|\|!!scopeQuery\}/);
 assert.match(team,/if\(membersOnly\|\|!project\|\|!requestId\.trim\(\)\|\|scopeQuery\)/);
 assert.match(team,/if\(membersOnly\|\|!project\)return/);
 assert.match(team,/if\(membersOnly\|\|!project\|\|!target/);
 
 assert.match(publication,/if\(accessDenied\|\|!project\|\|kind!=='catalog'\)/);
 assert.match(publication,/if\(scopeQuery\)\{\s*const q=new URLSearchParams\(scopeQuery\)/);
 assert.match(publication,/view:'commercial'/);
 assert.match(publication,/response\.revision!==rev/);
 assert.match(publication,/m\.catalogId!==''/);
 assert.match(publication,/id:'v2:'\+JSON\.stringify\(\[g,d,rev,site\.id,m\.id\]\)/);
 assert.match(publication,/scopeQuery&&r\.proposals\.some/);
 assert.match(publication,/scopeQuery&&project!==fixedProject/);
 assert.match(publication,/p\.source_section_id\?\.startsWith\('v2:'\)/);
 assert.match(publication,/api\('publication-proposals'\+scopeQuery,/);
 assert.match(publication,/scopeQuery&&!proposals\.some/);
 assert.match(publication,/encodeURIComponent\(id\)\+'\/decision'\+scopeQuery/);
 assert.match(center,/fixedProject=\{projectId\} scopeQuery=\{draftQuery\(\)\}/);
});

test('V2 collaboration writes only to the selected project and retains the pending receipt across retries',()=>{
 const read=name=>readFileSync(new URL('../src/components/'+name+'.svelte',import.meta.url),'utf8');
 const share=read('StudioTechnicalShare'),center=read('StudioContracts'),frame=read('StudioEngineeringFrame');
 assert.match(share,/if\(!scopeQuery\)return call\('engineering\/manifest'\)/);
 assert.match(share,/q\.get\('project'\)!==fixedProject/);
 assert.match(share,/r\.revision!==t\.revision/);
 assert.match(share,/const sectionCall=.*call\(path\+scopeQuery,method,body\)/);
 assert.match(share,/if\(scopeQuery\)throw e;/);
 assert.match(share,/sectionCall\(path,'PUT',\{operationId:crypto\.randomUUID\(\),baseRevision:0/);
 assert.match(share,/if\(record\.revision!==c\.revision\)/);
 assert.match(share,/scopedTeamEdits\(original\.project,records,chosen\)/);
 assert.match(share,/mergePending=\{\.\.\.prepareProjectWrite\(applyScopedEdits\(original\.project,edits\),t\.d,rev\)/);
 assert.match(share,/teamRows:records\.map\(record=>\(\{id:record\.section_id,revision:record\.revision,body:JSON\.stringify\(record\.body\)\}\)\)/);
 assert.match(share,/const payload=mergePending;/);
 assert.match(share,/confirmedWrite\(await apiRequest\(t\.path,\{method:'PUT'/);
 assert.match(share,/mergePending=null;reopenRequired=true/);
 assert.match(share,/onLock\?\.\(!!scopeQuery&&\(busy\|\|!!mergePending\)\)/);
 assert.match(share,/onclick=\{abandonPending\}/);
 assert.match(center,/StudioTechnicalShare \{token\}.*fixedProject=\{projectId\} scopeQuery=\{draftQuery\(\)\}.*onLock=\{onTeamLock\}/);
 assert.match(frame,/onTeamLock=\{\(locked\)=>teamLocked=locked\}/);
 assert.match(frame,/function showEngineering\(\)\{if\(teamLocked\)/);
 assert.match(frame,/routePending\|\|operations\|\|reportOutput\|\|closePending\|\|busy\|\|teamLocked/);
 assert.match(frame,/if\(closePending\|\|reportOutput\|\|routePending\)return;if\(teamLocked\)/);
 assert.match(frame,/if\(businessInputChanged\|\|teamLocked\|\|operations/);
});

test('original web renderer opens only one discipline and overview starts collapsed',()=>{
 const ctx={page:'overview',site:()=>({}),E:String,arg:JSON.stringify,canSeeFinance:()=>false,renderNav:()=>{},$:()=>({querySelector:()=>null}),B:(label)=>label};
 const api=vm.runInNewContext(menu+'\n({projectDisciplineNav,selectDisciplineGroup,disciplineOverview,open:()=>Array.from(disciplineNavigation)})',ctx);
 api.projectDisciplineNav({id:'legacy-p1'});
 assert.equal(api.open().length,0);
 api.selectDisciplineGroup('electrical');assert.equal(api.open().join(','),'electrical');
 api.selectDisciplineGroup('civil');assert.equal(api.open().join(','),'civil');
 api.selectDisciplineGroup('civil');assert.equal(api.open().length,0);
 api.selectDisciplineGroup('development');api.projectDisciplineNav({id:'legacy-p2'});assert.equal(api.open().length,0);
 const html=api.disciplineOverview();
 assert.equal((html.match(/<details name="ev-project-discipline"/g)||[]).length,5);
 assert.doesNotMatch(html,/<details[^>]*\sopen(?:\s|>)/);
 assert.doesNotMatch(html,/Presupuesto privado/);
});

test('supplier RFQ is a scoped preliminary projection, never a private project export',async()=>{
 const {supplierRequestDraft}=await import('../src/lib/studio-v2-editor.js');
 const p={id:'project-qa',name:'PRIVATE_PROJECT_TITLE',objective:'PRIVATE_OBJECTIVE',sites:[{id:'a',name:'PRIVATE_SITE',materials:[{id:'one',name:'Perfil & soporte',unit:'ud',qty:3,brand:'Marca QA',model:'M1',cost:999,price:888,note:'PRIVATE_NOTE',datasheet:'PRIVATE_ATTACHMENT',dataStatus:'Confirmado'},{id:'old',name:'REMOVED_PIECE',qty:0,dataStatus:'Retirado del diseño'},{id:'pending',name:'Pendiente',qty:null,unit:'m'}]},{id:'b',materials:[{id:'other',name:'OTHER_SITE',qty:1}]}]};
 const result=supplierRequestDraft(p,'r1',['a']);assert.equal(result.count,2);
 assert.match(result.html,/Perfil &amp; soporte/);assert.match(result.html,/Marca QA/);assert.match(result.html,/Por confirmar/);
 for(const hidden of ['PRIVATE_','REMOVED_PIECE','OTHER_SITE','999','888'])assert.ok(!result.html.includes(hidden),hidden);
 assert.throws(()=>supplierRequestDraft(p,'r1',['outside']),/fuera del proyecto/);
 assert.throws(()=>supplierRequestDraft(p,'r1',['a','a']),/válidas/);
});

test('supplier workbook and ZIP use the same reviewed projection, with inert text cells and numeric quantities',async()=>{
 const {supplierRequestDraft}=await import('../src/lib/studio-v2-editor.js');
 const p={id:'rfq-test',sites:[{id:'a',name:'PRIVATE_SITE',materials:[{name:'=1+1',qty:3.5,unit:'m',cost:999,notes:'PRIVATE_NOTE'},{name:'Pendiente',qty:null,unit:'ud'},{name:'Retirado',qty:0,dataStatus:'Retirado del diseño'}]}]};
 const result=supplierRequestDraft(p,'r1',['a']);
 const unzip=b=>{const view=new DataView(b.buffer,b.byteOffset,b.byteLength),files=new Map();let i=0;while(view.getUint32(i,true)===0x04034b50){assert.equal(view.getUint16(i+8,true),0);const size=view.getUint32(i+18,true),len=view.getUint16(i+26,true),extra=view.getUint16(i+28,true),name=new TextDecoder().decode(b.slice(i+30,i+30+len));assert.ok(!files.has(name));const start=i+30+len+extra;files.set(name,b.slice(start,start+size));i=start+size}assert.equal(view.getUint32(i,true),0x02014b50);return files};
 const workbook=unzip(result.xlsx),sheet=new TextDecoder().decode(workbook.get('xl/worksheets/sheet1.xml'));
 assert.equal(workbook.size,5);assert.match(sheet,/<c r="E2"><v>3.5<\/v><\/c>/);assert.match(sheet,/<t xml:space="preserve">=1\+1<\/t>/);assert.doesNotMatch(sheet,/<f[ >]|PRIVATE_|999|Retirado/);assert.match(sheet,/Por confirmar/);
 const bundle=unzip(result.bytes);assert.deepEqual([...bundle.keys()],['solicitud.html','materiales.xlsx','LEEME.txt']);
 assert.deepEqual(bundle.get('materiales.xlsx'),result.xlsx);
 assert.equal(new TextDecoder().decode(bundle.get('solicitud.html')),result.html);
});

test('Survey, design and day plan can be saved together without widening file, price or project permissions',()=>{
 const original={id:'p',sites:[{id:'s',materials:[{id:'a',qty:2}],proview:{__evAsset:'a'.repeat(64)}},{id:'t',phases:3}]};
 const edit=(key,value)=>({site:'s',key,value});
 const entries={vLN1:111,roomTemperature:-2,phases:2,dcPerInverter:40,designLoad:'Solo P1 críticas',designPF:.92,
  dataSources:{vLN1:{status:'Medido',source:'Prueba',value:111}},tasks:[{id:'t1',start:'2026-12-19',end:'2026-12-20',name:'Techo',progress:40}],autoMaterials:false,
  pvAssignments:[{unit:1,mppt:2,strings:1,series:10}],grounding:{earthOhms:5}};
 const next=applyScopedEdits(original,Object.entries(entries).map(([k,v])=>edit(k,v)));
 assert.deepEqual(next.sites[0],{...original.sites[0],...entries});assert.deepEqual(next.sites[1],original.sites[1]);
 for(const [k,v] of [['phases','2'],['roomHumidity',101],['vLN1',NaN],['dataSources',{vLN1:{status:'Medido',value:100,source:''}}],
  ['pvAssignments',[{series:-2}]],['designCircuits',[{__evAsset:'a'.repeat(64)}]],['grounding',{field:'data:fake'}],['commercialOffers',[]],['proview',null],['companyId','other']])
   assert.throws(()=>applyScopedEdits(original,[edit(k,v)]));
 const controls=source.split('\n').filter(line=>line.includes('formDesign(s,[')).flatMap(line=>[...line.matchAll(/\['(\w+)','[^']+','/g)].map(x=>x[1]));
 assert.ok(controls.length>80);
 for(const field of controls)assert.ok(scopedSiteKeys.includes(field),field+' not persisted');
});

test('Day plan includes ongoing jobs, excludes wrong dates and escapes activity names',()=>{
 const entries=source.slice(source.indexOf('function agendaRows('),source.indexOf('function addAgendaTask('));
 const list=vm.runInNewContext(entries+'\nagendaRows',{E:value=>String(value).replaceAll('<','&lt;')});
 const tasks=[{name:'<Montaje>',start:'2026-12-19',end:'2026-12-21'},{name:'Otro día',start:'2026-12-23'},{name:'Incompleta',start:''}];
 const html=list({tasks},'2026-12-20');
 assert.match(html,/&lt;Montaje/);assert.doesNotMatch(html,/<Montaje|Otro día/);assert.match(html,/Revisa las fechas/);
 assert.match(list({tasks},'2026-12-23'),/Otro día/);
});
