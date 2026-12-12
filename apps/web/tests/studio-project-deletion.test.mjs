import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('// Selection is scoped'),source.indexOf('\nfunction projectList()'));
function fixture(admin=true){
 const state={companies:[{id:'c1',name:'Cliente 1'},{id:'c2',name:'Cliente 2'}],projects:Array.from({length:15},(_,i)=>({id:'p'+i,companyId:'c1',name:'Proyecto '+i,status:'Borrador',updated:'r1'})).concat({id:'q',companyId:'c2',name:'Otro',status:'Borrador',updated:'r1'})};
 let dialog=null,saves=0,touches=0;
 const ctx={state,page:'projects',companyId:'c1',pid:null,sid:null,filter:'Todos',query:'',canSeeFinance:()=>admin,company:id=>state.companies.find(c=>c.id===id),cname:p=>p.companyId,E:String,B:()=>'',arg:JSON.stringify,toast(){},modal:(title,body,fn)=>{dialog={title,body,fn}},touch:()=>touches++,nav:p=>ctx.page=p,render(){},renderProjectList(){},manualSaveNow:async()=>saves++};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {ctx,state,run:s=>vm.runInContext(s,ctx),dialog:()=>dialog,saves:()=>saves,touches:()=>touches,confirm:()=>dialog.fn({has:k=>k==='confirmed'})};
}
test('bulk selection covers all pages of current search, confirmation required, one save',()=>{
 const f=fixture();f.ctx.query='Cliente'; // use company id text instead
 f.ctx.query='c1';f.run('toggleProjectSelection();selectAllProjects();deleteSelectedProjects()');
 assert.equal(f.state.projects.length,16);assert.match(f.dialog().body,/15/);
 assert.throws(()=>f.dialog().fn({has:()=>false}));assert.equal(f.state.projects.length,16);
 f.confirm();assert.deepEqual(f.state.projects.map(p=>p.id),['q']);assert.equal(f.state.companies.length,2);assert.equal(f.saves(),1);assert.equal(f.touches(),1);
});
test('delete dossier cascades only its engineering projects; cancellation does nothing',()=>{
 const f=fixture();f.run('confirmProjectDeletion([],"c1")');assert.equal(f.state.projects.length,16);assert.equal(f.state.companies.length,2);f.confirm();
 assert.deepEqual(f.state.companies.map(c=>c.id),['c2']);assert.deepEqual(f.state.projects.map(p=>p.id),['q']);assert.equal(f.saves(),1);
});
test('individual delete and stale target/permission checks',()=>{
 const f=fixture();f.run('confirmProjectDeletion(["p1"],null)');f.state.projects[1].updated='r2';assert.throws(()=>f.confirm());assert.equal(f.state.projects.length,16);assert.equal(f.saves(),0);
 f.run('confirmProjectDeletion(["p1"],null)');f.confirm();assert.equal(f.state.projects.length,15);
 const g=fixture(false);g.run('confirmProjectDeletion([],"c1")');assert.equal(g.dialog(),null);assert.equal(g.state.projects.length,16);
});
