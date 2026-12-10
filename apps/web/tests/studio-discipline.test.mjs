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

test('civil takeoff is explicit, bounded, preliminary and does not duplicate inventory',()=>{
 const start=source.indexOf('const CIVIL_FIELDS='),end=source.indexOf('function civilElectricalSummary(',start);
 assert.ok(start>=0&&end>start);
 const site={disciplineScope:{civil:true},materials:[],civilTakeoff:{profileCount:4,profileLength:6,supportCount:100,anchorsPerSupport:2,concreteCount:2,concreteLength:1,concreteWidth:0.5,concreteDepth:0.2,reserve:10,source:'Plano QA'}};
 let writes=0,confirmations=0,confirmed=false;
 const context={site:()=>site,disciplineScope:s=>s.disciplineScope,uid:()=> 'm'+(site.materials.length+1),touch:()=>writes++,render:()=>{},toast:()=>{},confirm:()=>{confirmations++;return confirmed},E:String,fmt:(n)=>String(n),arg:JSON.stringify,B:(label)=>label};
 const fn=vm.runInNewContext(source.slice(start,end)+'\n({civilTakeoffRows,addCivilTakeoff,civilTakeoffResults})',context);
 const rows=fn.civilTakeoffRows(site);assert.deepEqual(Array.from(rows,r=>r.qty),[26.4,110,220,0.22]);
 assert.equal(site.materials.length,0);
 fn.addCivilTakeoff('profiles');assert.equal(writes,0);
 confirmed=true;fn.addCivilTakeoff('profiles');assert.equal(writes,1);assert.equal(site.materials[0].qty,26.4);assert.equal(site.materials[0].discipline,'civil');assert.equal(site.materials[0].dataStatus,'Calculado preliminar');
 fn.addCivilTakeoff('profiles');assert.equal(writes,1);assert.equal(confirmations,2);
 site.civilTakeoff.profileLength=5;assert.match(fn.civilTakeoffResults(site),/Cantidad\/unidad diferente/);assert.equal(site.materials[0].qty,26.4);
 site.civilTakeoff.source='';fn.addCivilTakeoff('anchors');assert.equal(writes,1);
 site.civilTakeoff.source='Plano QA';site.disciplineScope.civil=false;fn.addCivilTakeoff('anchors');assert.equal(writes,1);
 site.civilTakeoff.supportCount=1.5;assert.equal(fn.civilTakeoffRows(site)[1].qty,null);
});
test('V2 civil takeoff fields reject invalid counts, dimensions and unknown fields',()=>{
 const project={id:'p1',sites:[{id:'s1',panels:12},{id:'s2',panels:8}]};
 const apply=value=>applyScopedEdits(project,[{site:'s1',key:'civilTakeoff',value}]);
 const value={profileCount:4,profileLength:6,reserve:10,source:'Plano QA'};
 const result=apply(value);assert.deepEqual(result.sites[0].civilTakeoff,value);assert.deepEqual(result.sites[1],project.sites[1]);assert.equal(project.sites[0].civilTakeoff,undefined);
 for(const bad of [{profileCount:1.2},{supportCount:-1},{anchorsPerSupport:1000001},{reserve:101},{concreteDepth:'1'},{source:'data:text/plain,abc'},{unsafe:true}])assert.throws(()=>apply(bad));
});
