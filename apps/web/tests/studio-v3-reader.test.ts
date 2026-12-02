import test from 'node:test';
import assert from 'node:assert/strict';
import {listPath,detailPath,pageResult,detailResult,attachments,attachmentResult,projectEdit,editReceipt,siteEdit,companyEdit,archiveEdit} from '../src/lib/studio-v3-reader.ts';
import {createHash} from 'node:crypto';
const generation='g-'+'a'.repeat(64),meta={mode:'qa-read-only',generation,sourceRevision:'test'};
const raw='data:image/png;base64,YQ==',hash=createHash('sha256').update(raw).digest('hex');
test('bounded pages and direct individual routes are encoded; no legacy workspace path',()=>{
 assert.equal(listPath('companies'),'/api/studio/v1/engineering/v3/companies?limit=20');
 const p=new URL('https://test.invalid'+listPath('projects','Ál & x','c1',{name:'alamo',id:'p1'}));
 assert.equal(p.searchParams.get('q'),'Ál & x');assert.equal(p.searchParams.get('parent'),'c1');assert.equal(p.searchParams.get('afterId'),'p1');
 assert.equal(detailPath('projects','p1',hash),'/api/studio/v1/engineering/v3/projects/p1/assets/'+hash);
 assert.throws(()=>detailPath('projects','../x'));assert.throws(()=>detailPath('companies','c1',hash));
});
test('generation, identity, pagination and strict metadata validation',()=>{
 const row={id:'p1',name:'Project',parent_id:'c1',revision:'r1',object_key:'private'};
 const p=pageResult({...meta,records:[row],next:{name:'project',id:'p1'}});
 assert.equal('object_key' in p.records[0],false);
 assert.throws(()=>pageResult({...meta,records:[row,row],next:null}));
 assert.throws(()=>pageResult({...meta,records:[row],next:null},'g-'+'b'.repeat(64)));
 const d=detailResult({...meta,record:{id:'p1',companyId:'c1',name:'Project',sites:[]},revision:'r1',attachmentCount:0},'projects','p1',generation);
 assert.equal(d.record.id,'p1');
 assert.throws(()=>detailResult({...d,record:{...d.record,id:'p2'}},'projects','p1',generation));
});
test('find attachment references without downloading; decode only a verified requested file',async()=>{
 const project={sites:[{name:'Sede',images:[{name:'foto.png',data:{__evAsset:hash}}],files:[{name:'duplicate',data:{__evAsset:hash}}]}]};
 const result=attachments(project);assert.deepEqual(result,[{hash,name:'foto.png',site:'Sede',kind:'image'}]);
 const b=await attachmentResult({...meta,hash,data:raw},hash,generation);assert.equal(b.type,'image/png');assert.equal(await b.text(),'a');
 await assert.rejects(()=>attachmentResult({...meta,hash,data:'data:image/png;base64,Yg=='},hash,generation));
 const html='data:text/html;base64,PGgxPng8L2gxPg==',h=createHash('sha256').update(html).digest('hex');
 assert.equal((await attachmentResult({...meta,hash:h,data:html},h,generation)).type,'application/octet-stream');
});

test('minimal project patch and strict receipt; never serialize unseen technical data',()=>{
 const d=detailResult({...meta,record:{id:'p1',companyId:'c1',name:'Project',objective:'Old',sites:[{images:[{data:{__evAsset:hash}}]}]},revision:'r1',attachmentCount:1,canEdit:true},'projects','p1',generation);
 assert.equal(projectEdit(d,'Project','Old','op'),null);
 const patch=projectEdit(d,'Changed','Old','op')!;
 assert.deepEqual(patch,{generation,expectedRevision:'r1',operationId:'op',changes:{name:'Changed'}});
 assert.equal(editReceipt({ok:true,mode:'qa-write',generation,id:'p1',revision:'v3-op',replayed:false},'p1',patch),'v3-op');
 assert.throws(()=>editReceipt({ok:true,mode:'qa-write',generation,id:'p2',revision:'v3-op',replayed:false},'p1',patch));
 assert.throws(()=>projectEdit({...d,canEdit:false},'Changed','Old','op'));
});

test('technical patch contains only permitted changed fields of one installation and material',()=>{
 const record={id:'p1',companyId:'c1',name:'Project',objective:'Old',sites:[{id:'s1',panels:10,materials:[{id:'m1',qty:1,note:'Old',cost:20}],images:[{data:{__evAsset:hash}}]}]};
 const detail=detailResult({...meta,record,revision:'r1',attachmentCount:1,canEdit:true,technical:[{siteId:'s1',fields:['panels','notes'],material:true}]},'projects','p1',generation);
 const site=siteEdit(detail,'s1',{panels:'120'},'m1',{qty:'4'});
 assert.deepEqual(site,{siteId:'s1',fields:{panels:120},material:{id:'m1',fields:{qty:4}}});
 assert.deepEqual(projectEdit(detail,'Project','Old','op',site)?.changes,{site});
 assert.throws(()=>siteEdit(detail,'s1',{panels:'1.5'},'',{}));
 assert.throws(()=>siteEdit(detail,'s1',{battery:'20'},'',{}));
 assert.throws(()=>siteEdit(detail,'s1',{},'m1',{cost:'0'}));
});

test('archive and company metadata are independent revision-bound changes',()=>{
 const d=detailResult({...meta,record:{id:'c1',name:'Cliente',phone:'123'},revision:'r1',attachmentCount:0,canEdit:true,canArchive:true,archived:false},'companies','c1',generation);
 assert.deepEqual(companyEdit(d,'Cliente',{phone:'456'},'op')?.changes,{phone:'456'});
 assert.deepEqual(archiveEdit(d,'Trabajo concluido','op2').changes,{lifecycle:{archived:true,reason:'Trabajo concluido'}});
 assert.throws(()=>archiveEdit(d,'','op3'));
 assert.equal(new URL('https://qa.invalid'+listPath('companies','',null,null,'archived')).searchParams.get('state'),'archived');
});
