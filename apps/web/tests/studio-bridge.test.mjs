import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/api/studio/[[path]].js';
import {applyScopedEdits,prepareScopedAssetEdits,prepareScopedAlternative,validateScopedHistory,privateProjectZip} from '../src/lib/studio-v2-editor.js';
test('V2 renderer deltas preserve unrelated data and reject out-of-scope edits',()=>{
 const original={id:'p1',companyId:'c1',name:'Privado',sites:[{id:'s1',work:10,opaque:{private:true},docs:{'Memoria descriptiva':'Antes','campo legado':'No borrar'},images:[{data:{__evAsset:'a'.repeat(64)}}]},{id:'s2',work:20}]};
 const baseline=structuredClone(original);
 const changes=[{site:'s1',key:'work',value:42},{site:'s1',key:'docs',document:'Memoria descriptiva',value:'Actualizada'}];
 const updated=applyScopedEdits(original,changes);
 assert.deepEqual(original,baseline);assert.equal(updated.sites[0].work,42);assert.equal(updated.sites[0].docs['Memoria descriptiva'],'Actualizada');assert.equal(updated.sites[0].docs['campo legado'],'No borrar');assert.deepEqual(updated.sites[0].opaque,original.sites[0].opaque);assert.deepEqual(updated.sites[0].images,original.sites[0].images);assert.deepEqual(updated.sites[1],original.sites[1]);
 for(const bad of [[...changes,changes[0]],[{site:'s3',key:'work',value:5}],[{site:'s1',key:'name',value:5}],[{site:'s1',key:'work',value:NaN}],[{site:'s1',key:'hours',value:25}],[{site:'s1',key:'panels',value:1.5}],[{site:'s1',key:'docs',document:'__proto__',value:'x'}],[{site:'s1',key:'work',value:1,extra:true}],[{site:'s1',key:'docs',document:'Memoria descriptiva',value:'x'.repeat(100001)}]])assert.throws(()=>applyScopedEdits(original,bad));
 assert.deepEqual(original,baseline);
});
test('V2 expanded technical collections preserve original and reject embedded assets and invalid rows',()=>{
 const original={id:'p1',sites:[{id:'s1',materials:[],privateFinance:{confirmed:false},commercialOffers:[{id:'issued'}]},{id:'s2',work:2}]};
 const changes=[{site:'s1',key:'materials',value:[{id:'m1',name:'Panel',qty:'2',opaque:'preserved'}]},{site:'s1',key:'loads',value:[{name:'Bomba',kw:1,qty:2,sim:80,start:8,hours:4}]},{site:'s1',key:'tasks',value:[{id:'t1',name:'Montaje',progress:25}]},{site:'s1',key:'budget',value:[{name:'Mano de obra',qty:1,cost:20,currency:'USD'}]},{site:'s1',key:'materialCosts',value:{m1:{cost:'10',currency:'USD'}}},{site:'s1',key:'privateFinance',value:{confirmed:false,labor:20}},{site:'s1',key:'pvAmbient',value:-5},{site:'s1',key:'simHours',value:48},{site:'s1',key:'workDays',value:[0,1,2]}];
 const updated=applyScopedEdits(original,changes);for(const c of changes)assert.deepEqual(updated.sites[0][c.key],c.value);assert.deepEqual(updated.sites[0].commercialOffers,original.sites[0].commercialOffers);assert.deepEqual(updated.sites[1],original.sites[1]);assert.deepEqual(original.sites[0].materials,[]);
 for(const c of [{key:'materials',value:[{id:'m1',qty:-1}]},{key:'materials',value:[{data:{__evAsset:'a'.repeat(64)}}]},{key:'tasks',value:[{progress:101}]},{key:'budget',value:[{cost:-2}]},{key:'materialCosts',value:{m1:{cost:'abc'}}},{key:'workDays',value:[1,1]},{key:'commercialOffers',value:[]},{key:'privateFinance',value:{labor:-1}},{key:'scenarios',value:[{name:'x',data:'data:image/png;base64,AA=='}]}])assert.throws(()=>applyScopedEdits(original,[{site:'s1',...c}]));
 assert.throws(()=>applyScopedEdits({id:'p1',sites:[{id:'s1',materials:[{data:{__evAsset:'a'.repeat(64)}}]}]},[{site:'s1',key:'materials',value:[]}]));
});
test('V2 existing attachment metadata supports edits and unlinking but never foreign hashes',()=>{
 const hash='a'.repeat(64),other='b'.repeat(64);
 const original={id:'p1',sites:[{id:'s1',images:[{name:'Original',data:{__evAsset:hash},publish:false}],files:[{name:'Documento',data:{__evAsset:other}}]}]};
 const result=applyScopedEdits(original,[{site:'s1',key:'images',value:[{...original.sites[0].images[0],caption:'Revisada',publish:true}]},{site:'s1',key:'files',value:[]}]);
 assert.equal(result.sites[0].images[0].caption,'Revisada');assert.deepEqual(result.sites[0].files,[]);assert.equal(original.sites[0].files.length,1);
 for(const v of [[{name:'Ajeno',data:{__evAsset:other}}],[{name:'Nuevo',data:'data:image/png;base64,AA=='}],[...original.sites[0].images,...original.sites[0].images],[{name:'Original',data:{__evAsset:hash},publish:'yes'}]])assert.throws(()=>applyScopedEdits(original,[{site:'s1',key:'images',value:v}]));
});
test('V2 new attachment preparation hashes bytes before admitting new references',async()=>{
 const old='a'.repeat(64),raw='data:text/plain;base64,SG9sYQ==';
 const project={id:'p1',sites:[{id:'s1',files:[{name:'Original',data:{__evAsset:old}}]},{id:'s2',files:[]}]};
 const changes=[{site:'s1',key:'files',value:[...project.sites[0].files,{name:'Nuevo',data:raw,assetId:'new-id'}]}];
 const result=await prepareScopedAssetEdits(project,changes);
 const h=result.mappings[0].hash;
 assert.match(h,/^[a-f0-9]{64}$/);assert.equal(result.assets.get(h),raw);assert.deepEqual(result.project.sites[0].files[1].data,{__evAsset:h});assert.equal(changes[0].value[1].data,raw);assert.equal(project.sites[0].files.length,1);
 await assert.rejects(()=>prepareScopedAssetEdits(project,[{site:'s2',key:'files',value:[{name:'Ajeno',data:{__evAsset:h}}]}]));
 await assert.rejects(()=>prepareScopedAssetEdits(project,[{site:'s1',key:'images',value:[{name:'Incorrecta',data:raw}]}]));
 await assert.rejects(()=>prepareScopedAssetEdits(project,[{site:'s1',key:'files',value:[{name:'HTML',data:'data:text/html;base64,AA=='}]}]));
 await assert.rejects(()=>prepareScopedAssetEdits(project,[{site:'s1',key:'files',value:[{name:'Invalido',data:'data:text/plain;base64,!'}]}]));
});
test('V2 private thumbnail is a separately hashed image asset and cannot borrow a reference',async()=>{
 const old='a'.repeat(64),raw='data:image/jpeg;base64,/9j/2Q==';
 const original={id:'p1',sites:[{id:'s1',images:[{name:'Original',assetId:'image1',data:{__evAsset:old}},{name:'Otra',assetId:'image2',data:{__evAsset:'b'.repeat(64)}}]}]};
 const changes=[{site:'s1',key:'images',value:[{...original.sites[0].images[0],thumbnail:raw},original.sites[0].images[1]]}];
 const out=await prepareScopedAssetEdits(original,changes),h=out.mappings[0].hash;
 assert.equal(out.mappings[0].field,'thumbnail');assert.equal(out.assets.get(h),raw);assert.notEqual(h,old);assert.deepEqual(out.project.sites[0].images[0].data,{__evAsset:old});assert.deepEqual(out.project.sites[0].images[0].thumbnail,{__evAsset:h});
 assert.doesNotThrow(()=>applyScopedEdits(out.project,[{site:'s1',key:'images',value:out.project.sites[0].images}]));
 await assert.rejects(()=>prepareScopedAssetEdits(original,[{site:'s1',key:'images',value:[{...original.sites[0].images[0],thumbnail:{__evAsset:h}}]}]));
 assert.throws(()=>applyScopedEdits(out.project,[{site:'s1',key:'images',value:[{...out.project.sites[0].images[1],thumbnail:{__evAsset:h}}]}]));
 await assert.rejects(()=>prepareScopedAssetEdits(original,[{site:'s1',key:'images',value:[{...original.sites[0].images[0],thumbnail:'data:image/svg+xml;base64,AA=='}]}]));
});
test('V2 alternative and history isolate metadata and private ZIP contains fixed entries',()=>{
 let n=0;const source={company:{id:'c1',name:'Empresa'},projects:[{id:'p1',companyId:'c1',name:'Original',sites:[{id:'s1',work:12,files:[{name:'privado'}],budget:[{cost:100}],docs:{x:'privado'}}],commercialOffers:[{id:'issued'}]}]};
 const result=prepareScopedAlternative(source,'c1','p1','Alternativa','r0',()=> 'new-'+(++n));
 assert.deepEqual(result.payload.snapshot.projects[0],source.projects[0]);assert.equal(source.projects.length,1);
 const p=result.payload.snapshot.projects[1];assert.equal(p.parentId,'p1');assert.equal(p.sites[0].work,12);assert.deepEqual(p.sites[0].files,[]);assert.deepEqual(p.sites[0].budget,[]);assert.equal(p.commercialOffers,undefined);assert.deepEqual(result.payload.added,[result.id]);assert.deepEqual(result.payload.removed,[]);
 const history=validateScopedHistory({generation:'g1',currentRevision:'r1',deleted:false,items:[{revision:'r1',expected:'r0',action:'save',private:'x'}],next:null},'g1');assert.deepEqual(history.items,[{revision:'r1',expected:'r0',action:'save'}]);assert.throws(()=>validateScopedHistory({generation:'g2'},'g1'));
 const json=new TextEncoder().encode('{"private":true}'),z=privateProjectZip(json);const v=new DataView(z.buffer);assert.equal(v.getUint32(0,true),0x04034b50);const first=30+v.getUint16(26,true)+v.getUint32(18,true);assert.equal(v.getUint32(first,true),0x04034b50);const nameLen=v.getUint16(first+26,true),length=v.getUint32(first+18,true);assert.equal(new TextDecoder().decode(z.subarray(first+30,first+30+nameLen)),'Proyecto_privado.json');assert.deepEqual(z.subarray(first+30+nameLen,first+30+nameLen+length),json);assert.equal(v.getUint32(z.length-22,true),0x06054b50);
});
test('Pages routes cover the same-origin API and sharing; bridge policies remain separate', () => {
 const config=JSON.parse(readFileSync(new URL('../public/_routes.json',import.meta.url),'utf8'));
 assert.equal(config.version,1);
 assert.deepEqual(config.include.sort(),['/api/*','/compartir/*','/sitemap.xml'].sort());
 assert.deepEqual(config.exclude,[]);
});
test('Studio service bindings exist only in Pages production configuration', () => {
 const config=readFileSync(new URL('../wrangler.toml',import.meta.url),'utf8');
 assert.match(config,/\[\[env\.production\.services\]\]\s*binding\s*=\s*"ADMIN_SESSION_API"\s*service\s*=\s*"energia-vital-api"/);
 assert.match(config,/\[\[env\.production\.services\]\]\s*binding\s*=\s*"STUDIO_API"\s*service\s*=\s*"evpro-sync-api"/);
 assert.doesNotMatch(config,/\[\[env\.preview\.services\]\]/);
});
test('release refuses Pages preview deployment and verifies actual production branch',()=>{
 const workflow=readFileSync(new URL('../../../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('id: pages-production'));
 assert.ok(workflow.includes('/pages/projects/energia-vital-web'));
 assert.ok(workflow.includes('production_branch'));
 assert.ok(workflow.includes('"$branch" != "$GITHUB_REF_NAME"'));
 assert.ok(workflow.includes('--branch "${{ steps.pages-production.outputs.branch }}"'));
 const api=workflow.slice(workflow.indexOf('  deploy-api:'),workflow.indexOf('  deploy-web:'));
 const web=workflow.slice(workflow.indexOf('  deploy-web:'));
 assert.ok(api.includes('id: check-pages-production'),'La validación previa debe estar en deploy-api');
 assert.ok(api.indexOf('id: check-pages-production') < api.indexOf('run: npx wrangler deploy'),'No desplegar Worker antes de comprobar Pages');
 assert.ok(web.includes('id: pages-production'),'Comprobar de nuevo la rama antes de desplegar Pages');
 assert.ok(web.indexOf('id: pages-production') < web.indexOf('run: npx wrangler pages deploy'),'Comprobar Pages antes de publicarlo');
 assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
});
const origin='https://bnergiv.com';
const auth='Bearer fake.header.signature';
test('Studio bridge read-only and fail closed',async()=>{
 let calls=[];
 const env={ADMIN_SESSION_API:{fetch:async req=>{calls.push(req);return Response.json({user:{id:'staff-1',role:'admin'}})}},STUDIO_API:{fetch:async req=>{calls.push(req);return Response.json({error:'Studio aún no habilitado'},{status:503,headers:{'Set-Cookie':'bad=1','Cache-Control':'public'}})}}};
 const call=(path='/api/studio/v1/me',opts={})=>onRequest({request:new Request((opts.origin||origin)+path,{method:opts.method||'GET',headers:{...(opts.auth===false?{}:{Authorization:auth}),...(opts.headers||{})}}),env:opts.env??env});
 assert.equal((await call(undefined,{auth:false})).status,401);assert.equal(calls.length,0);
 assert.equal((await call(undefined,{method:'POST'})).status,405);
 assert.equal((await call(undefined,{origin:'https://preview.example'})).status,403);
 assert.equal((await call(undefined,{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 assert.equal((await call('/api/studio/v1/devices')).status,404);
 assert.equal((await call(undefined,{env:{}})).status,503);
 assert.equal(calls.length,0);
 let res=await call('/api/studio/v1/catalog?search=panel',{headers:{Cookie:'private=secret'}});
 assert.equal(res.status,503);assert.equal(res.headers.get('set-cookie'),null);assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.equal(calls.length,2);assert.equal(new URL(calls[1].url).pathname,'/v1/catalog');assert.equal(calls[1].headers.get('Cookie'),null);assert.equal(calls[1].headers.get('Authorization'),auth);assert.equal(calls[1].redirect,'manual');
 env.ADMIN_SESSION_API.fetch=async()=>new Response(null,{status:401});assert.equal((await call()).status,401);assert.equal(calls.length,2);
 env.ADMIN_SESSION_API.fetch=async()=>Response.json({user:{role:'operator'}});assert.equal((await call()).status,403);assert.equal(calls.length,2);
 env.ADMIN_SESSION_API.fetch=async()=>Response.json({user:{role:'customer'}});assert.equal((await call()).status,403);
 env.ADMIN_SESSION_API.fetch=async()=>Response.json({user:{role:'admin'}});env.STUDIO_API.fetch=async()=>Response.redirect('https://evil.invalid');assert.equal((await call()).status,502);
});

test('native activation bridge: existing staff only, no cookies or refresh token, gate closed, limited routes',async()=>{
 const calls=[];
 let enabled=false,allowed=true,centralRole='operator';
 const env={ADMIN_SESSION_API:{fetch:async req=>{
   calls.push({service:'central',req});
   const p=new URL(req.url).pathname;
   if(p.endsWith('/login'))return Response.json({access_token:'fake.header.signature',refresh_token:'never-forward',user:{id:'staff-1',email:'staff@invalid.test',role:centralRole}});
   if(p.endsWith('/logout'))return Response.json({ok:true});
   return Response.json({user:{id:'staff-1',role:centralRole}});
 }},STUDIO_API:{fetch:async req=>{
   calls.push({service:'studio',req});
   const p=new URL(req.url).pathname;
   if(!enabled)return Response.json({error:'disabled'},{status:503});
   if(p==='/v1/me')return req.headers.get('Authorization')===auth&&allowed?Response.json({user:{id:'staff-1',email:'staff@invalid.test',role:'worker'}}):Response.json({error:'denied'},{status:403});
   return Response.json({ok:true});
 }}};
 const call=(p,method='GET',data,extra={})=>onRequest({request:new Request(origin+'/api/studio/native'+p,{method,headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.5',...(p==='/login'?{}:{Authorization:auth}),...extra},body:data===undefined?undefined:JSON.stringify(data)}),env});
 const credentials={email:'staff@invalid.test',password:'not-a-real-password'};
 assert.equal((await call('/login','POST',credentials)).status,503);assert.equal(calls.filter(c=>c.service==='central').length,0);
 enabled=true;
 assert.equal((await call('/login','POST',credentials,{Origin:origin})).status,403);
 assert.equal((await call('/login','POST',credentials,{Cookie:'secret=x'})).status,403);
 assert.equal((await call('/login','POST',credentials)).status,403);centralRole='admin';
 let res=await call('/login','POST',credentials);assert.equal(res.status,200);
 const result=await res.json();assert.equal(result.access_token,'fake.header.signature');assert.equal(result.refresh_token,undefined);assert.equal(result.user.role,'worker');
 const centralLogin=calls.find(c=>new URL(c.req.url).pathname.endsWith('/login'));assert.equal(centralLogin.req.headers.get('CF-Connecting-IP'),'192.0.2.5');assert.deepEqual(await centralLogin.req.json(),credentials);
 allowed=false;assert.equal((await call('/login','POST',credentials)).status,403);assert.ok(new URL(calls.at(-1).req.url).pathname.endsWith('/logout'));
 allowed=true;centralRole='customer';assert.equal((await call('/login','POST',credentials)).status,403);assert.ok(new URL(calls.at(-1).req.url).pathname.endsWith('/logout'));centralRole='admin';
 assert.equal((await call('/v1/activation/challenge','POST',{deviceId:'pc'})).status,200);
 assert.equal((await call('/v1/devices/pc/projects/p/changes?after=2')).status,200);
 assert.equal((await call('/v1/projects/p/sections/task-1','PUT',{})).status,404);
 assert.equal((await call('/v1/admin/members/a/devices/pc','DELETE')).status,404);
 assert.equal((await call('/logout','POST',{})).status,200);
});

test('enterprise bridge confines backups and conflict reviews to central admin',async()=>{
 const seen=[];let role='operator';
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},STUDIO_API:{fetch:async req=>{seen.push(req);return Response.json({ok:true})}}};
 const call=(path,method='GET',body)=>onRequest({request:new Request(origin+'/api/studio'+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}),env});
 assert.equal((await call('/v1/admin/conflicts')).status,403);
 assert.equal((await call('/v1/admin/projects/p/backups/b','POST',{})).status,403);
 role='admin';
 assert.equal((await call('/v1/admin/conflicts')).status,200);
 assert.equal((await call('/v1/admin/projects/p/backups/b','POST',{})).status,200);
 assert.equal(seen.at(-1).method,'POST');
 assert.equal((await call('/v1/admin/projects/p/backups/b/preview')).status,200);
 assert.equal((await call('/v1/admin/conflicts/1/resolve','POST',{choice:'remote'})).status,200);
 assert.equal((await call('/v1/projects/p/sections/task-1','PUT',{})).status,200); // Bridge permits typed row; Studio independently validates its payload and gate.
});

test('project and member administration uses exact allowed methods and role',async()=>{
 let role='operator';const seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},STUDIO_API:{fetch:async req=>{seen.push(req);return Response.json({ok:true})}}};
 const call=(path,method='GET',body)=>onRequest({request:new Request(origin+'/api/studio'+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}),env});
 assert.equal((await call('/v1/projects','POST',{id:'p',name:'Proyecto'})).status,403);
 for(const [path,method,body] of [['/v1/admin/members','GET'],['/v1/admin/members/a','PUT',{role:'worker',active:true}],['/v1/projects/p/assignments','GET'],['/v1/projects/p/assignments/a','PUT',{}],['/v1/projects/p/assignments/a','DELETE']])assert.equal((await call(path,method,body)).status,403,path);
 assert.equal(seen.length,0);
 role='admin';
 assert.equal((await call('/v1/projects','POST',{id:'p',name:'Proyecto'})).status,200);
 assert.equal((await call('/v1/admin/members')).status,200);
 assert.equal((await call('/v1/admin/members/a','PUT',{role:'worker',active:true})).status,200);
 assert.equal((await call('/v1/projects/p/assignments')).status,200);
 assert.equal((await call('/v1/projects/p/assignments/a','PUT',{})).status,200);
 assert.equal((await call('/v1/projects/p/assignments/a','DELETE')).status,200);
 assert.equal((await call('/v1/projects/p/sections/budget','PUT',{})).status,405);
});

test('internal publication suggestions never publish directly and review requires central admin',async()=>{
 let role='operator';const seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'staff',role}})},
 STUDIO_API:{fetch:async req=>{seen.push(req);return Response.json({automaticPublishing:false})}}};
 const call=(route,method='GET',data)=>onRequest({request:new Request(origin+'/api/studio'+route,{method,headers:{Authorization:auth,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)}),env});
 assert.equal((await call('/v1/publication-proposals')).status,403);
 assert.equal((await call('/v1/publication-proposals','POST',{kind:'catalog'})).status,403);
 assert.equal(seen.length,0);role='admin';
 assert.equal((await call('/v1/publication-proposals')).status,200);
 assert.equal((await call('/v1/publication-proposals','POST',{kind:'catalog'})).status,200);
 assert.equal(seen.at(-1).method,'POST');
 role='operator';assert.equal((await call('/v1/admin/publication-proposals/abc/decision','POST',{decision:'accept'})).status,403);
 role='admin';
 assert.equal((await call('/v1/admin/publication-proposals/abc/decision','POST',{decision:'reject'})).status,200);
 assert.equal((await call('/v1/publication-proposals/abc','DELETE')).status,405);
 assert.equal((await call('/v1/products','POST',{})).status,405);
});

test('assigned staff may submit only validated task/material row routes through bridge',async()=>{
 let role='operator';const requests=[];const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'staff',role}})},
 STUDIO_API:{fetch:async req=>{requests.push(req);return Response.json({revision:2})}}};
 const call=(path,method='GET',data)=>onRequest({request:new Request(origin+'/api/studio'+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)}),env});
 assert.equal((await call('/v1/projects/p/sections/task-one','PUT',{})).status,403);assert.equal(requests.length,0);role='admin';
 assert.equal((await call('/v1/projects/p/sections/task-one','PUT',{baseRevision:1,operationId:'op',data:{title:'One',status:'pending',dueDate:''}})).status,200);
 assert.equal(requests.at(-1).method,'PUT');
 assert.equal((await call('/v1/projects/p/sections/material-one','PUT',{baseRevision:1,operationId:'op'})).status,200);
 assert.equal((await call('/v1/projects/p/sections/budget','PUT',{})).status,405);
 assert.equal((await call('/v1/projects/p/sections/engineering','PUT',{})).status,405);
 assert.equal((await call('/v1/projects/p/sections/task-one','DELETE')).status,405);
 assert.equal((await call('/v1/projects/p/sections/task-one','POST',{})).status,405);
});

test('first administrator bootstrap requires an existing central admin session',async()=>{
 let role='operator';const upstream=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'operator',role}})},
 STUDIO_API:{fetch:async req=>{upstream.push(req);return Response.json({member:{user_id:'operator',role:'admin'}})}}};
 const request=()=>onRequest({request:new Request(origin+'/api/studio/v1/bootstrap/initial-admin',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:'{}'}),env});
 assert.equal((await request()).status,403);assert.equal(upstream.length,0);
 role='admin';assert.equal((await request()).status,200);
 assert.equal(upstream[0].method,'POST');
 assert.equal(new URL(upstream[0].url).pathname,'/v1/bootstrap/initial-admin');
});

test('online engineering gateway only permits admin GET and revisioned PUT on exact workspace route',async()=>{
 let role='operator',forwarded=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},
  STUDIO_API:{fetch:async req=>{
   forwarded.push({path:new URL(req.url).pathname,method:req.method,auth:req.headers.get('Authorization'),cookie:req.headers.get('Cookie'),body:req.method==='PUT'?await req.json():null});
   return Response.json(req.method==='PUT'?{ok:true,rev:'test:1'}:{snapshot:null,rev:''});
  }}};
 const path='/api/studio/v1/engineering/workspace';
 const call=(method='GET',body,headers={},route=path)=>onRequest({request:new Request(origin+route,{method,headers:{Authorization:auth,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}),env});
 assert.equal((await call()).status,403);assert.equal(forwarded.length,0);
 role='admin';
 assert.equal((await call('GET',undefined,{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await call('GET',undefined,{},path+'?account=other')).status,404);
 assert.equal((await call('POST',{})).status,405);
 const read=await call();assert.equal(read.status,200);assert.equal(read.headers.get('Cache-Control'),'private, no-store');
 const payload={snapshot:{companies:[],projects:[],library:[],templates:[]},expected:'',rev:'test:1'};
 assert.equal((await call('PUT',payload,{Cookie:'irrelevant=1'})).status,200);
 assert.deepEqual(forwarded.at(-1),{path:'/v1/engineering/workspace',method:'PUT',auth,cookie:null,body:payload});
});
test('original engineering frame does not expose session credentials or use same-origin sandbox',()=>{
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 assert.match(frame,/new MessageChannel/);assert.doesNotMatch(frame,/allow-same-origin/);
 assert.match(frame,/sessionStorage\.getItem\(ADMIN_TOKEN_KEY\)!==token/);
 assert.match(bridge,/event\.source!==parent/);assert.match(bridge,/event\.origin!==expectedParentOrigin/);
 assert.doesNotMatch(bridge,/Authorization:|sessionStorage\.getItem\(/);
});

test('native Windows engineering uses identical workspace API without exposing session cookies',async()=>{
 let role='operator',seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},
 STUDIO_API:{fetch:async req=>{seen.push({method:req.method,path:new URL(req.url).pathname,cookie:req.headers.get('Cookie'),auth:req.headers.get('Authorization')});return Response.json({snapshot:null,rev:''})}}};
 const path='/api/studio/native/v1/engineering/workspace';
 const call=(method='GET',body,headers={})=>onRequest({request:new Request(origin+path,{method,headers:{Authorization:auth,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}),env});
 assert.equal((await call()).status,403);assert.equal(seen.length,0);
 role='admin';
 assert.equal((await call('GET',undefined,{Origin:origin})).status,403);
 assert.equal((await call('GET',undefined,{Cookie:'x=y'})).status,403);
 assert.equal((await call()).status,200);
 assert.equal((await call('PUT',{snapshot:{companies:[],projects:[],library:[],templates:[]},expected:'',rev:'test-1'})).status,200);
 assert.deepEqual(seen.map(x=>x.path),['/v1/engineering/workspace','/v1/engineering/workspace']);
 assert.ok(seen.every(x=>x.cookie===null&&x.auth===auth));
 assert.equal((await call('DELETE')).status,404);
});

test('engineering attachment routes are exact, private and administrator-only for browser and native clients',async()=>{
 let role='operator',seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},
  STUDIO_API:{fetch:async req=>{seen.push({path:new URL(req.url).pathname,method:req.method,body:req.method==='GET'?null:await req.json()});return Response.json({ok:true})}}};
 const hash='a'.repeat(64),payload={data:'data:application/pdf;base64,SGVsbG8='};
 const call=(prefix,path,method='GET',body)=>onRequest({request:new Request(origin+prefix+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}),env});
 for(const prefix of ['/api/studio','/api/studio/native']){
  assert.equal((await call(prefix,'/v1/engineering/manifest')).status,403);
  assert.equal((await call(prefix,'/v1/engineering/assets/'+hash,'PUT',payload)).status,403);
 }
 assert.equal(seen.length,0);role='admin';
 for(const prefix of ['/api/studio','/api/studio/native']){
  assert.equal((await call(prefix,'/v1/engineering/manifest')).status,200);
  assert.equal((await call(prefix,'/v1/engineering/assets/check','POST',{hashes:[hash]})).status,200);
  assert.equal((await call(prefix,'/v1/engineering/assets/'+hash,'PUT',payload)).status,200);
  assert.deepEqual(seen.at(-1).body,payload);
  assert.ok([404,405].includes((await call(prefix,'/v1/engineering/assets/not-a-hash')).status));
  assert.ok([404,405].includes((await call(prefix,'/v1/engineering/assets/'+hash,'DELETE')).status));
 }
});

test('web engineering uses an explicit module export and full viewport isolated dialog',async()=>{
 const {transport}=await import('../src/lib/engineering-assets.js');
 const calls=[];
 const sync=transport(async(method,path)=>{calls.push([method,path]);return {snapshot:null,rev:''}});
 assert.deepEqual(await sync('GET'),{snapshot:null,rev:''});
 assert.deepEqual(calls,[['GET','/manifest']]);
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 assert.match(frame,/import \{transport\} from/);
 assert.match(frame,/position:fixed;inset:0/);
 assert.match(frame,/height:100dvh/);
 assert.match(frame,/event\.source!==frame\.contentWindow/);
 assert.match(frame,/event\.origin!=='null'/);
 assert.match(frame,/evpro-engineering-ready-v2/);
 assert.match(bridge,/evpro-engineering-ready-v2/);
 assert.match(bridge,/check-close/);
 assert.doesNotMatch(frame,/EVEngineeringAssets/);
});

test('Studio route is a dedicated app, not a nested commercial admin page',()=>{
 const admin=readFileSync(new URL('../src/AdminPage.svelte',import.meta.url),'utf8');
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const entry=readFileSync(new URL('../src/components/StudioEntrance.svelte',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 assert.match(admin,/\{#if token && ownId && tab === 'studio' && staffRole==='admin' && studioUiEnabled\}[\s\S]*?<StudioEntrance[\s\S]*?\{:else\}[\s\S]*?<header class="sticky/);
 assert.doesNotMatch(frame,/Abrir EV Pro Online|<dialog[^>]*>\s*<iframe/);
 assert.match(frame,/function saveDialog[\s\S]*?node\.showModal\(\)/);
 assert.match(frame,/\{@render business\(section,commercialProject\)\}/);
 const menu=readFileSync(new URL('../public/studio-engineering/business-menu.js',import.meta.url),'utf8');
 assert.match(menu,/OPERACIONES BONAIRE/);assert.match(bridge,/EVBusinessMenu/);
 assert.match(bridge,/studio-navigation/);
 assert.match(entry,/StudioOperations[\s\S]*initialMode=/);
});

test('online Studio groups overlapping functions without a second project creation flow',()=>{
 const bridge=readFileSync(new URL('../public/studio-engineering/business-menu.js',import.meta.url),'utf8');
 const entry=readFileSync(new URL('../src/components/StudioEntrance.svelte',import.meta.url),'utf8');
 const management=readFileSync(new URL('../src/components/StudioManagement.svelte',import.meta.url),'utf8');
 assert.doesNotMatch(bridge,/\['assigned',|\['orders',|\['suppliers',|\['shortages',|\['conflicts',/);
 assert.match(bridge,/'Colaboración y permisos','projects'/);
 assert.match(bridge,/'Catálogo comercial','library'/);
 assert.match(bridge,/'Copias de secciones compartidas','backups'/);
 assert.match(bridge,/'Almacén y compras'/);
 assert.match(entry,/procurementGroup=\{section==='inventory'\}/);
 assert.match(entry,/section!=='catalog'/);
 assert.doesNotMatch(management,/Crear proyecto|function create\(/);
});

test('Studio account actions use the real authenticated parent session and guard unsaved work',()=>{
 const admin=readFileSync(new URL('../src/AdminPage.svelte',import.meta.url),'utf8');
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 assert.match(admin,/onLogout=\{logout\}/);
 assert.match(frame,/data\.action==='account'/);assert.match(frame,/email:account\.email/);
 assert.match(frame,/if\(action==='logout'\)void onLogout\(\)/);
 assert.match(bridge,/!engineeringCanLeave\(\)/);
 assert.match(bridge,/section:'logout'/);
});

test('authenticated account is supplied to the top bar independently of the renderer RPC; back remains separate',()=>{
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/studio-engineering/index.html',import.meta.url),'utf8');
 assert.match(frame,/evpro-engineering-connect-v1',account:\{email:account.email,role:account.role\}/);
 assert.match(bridge,/verifiedAccount=Object.freeze\(\{email:identity.email,role:identity.role/);
 assert.match(bridge,/document.getElementById\('top'\)/);
 assert.match(bridge,/email.textContent=verifiedAccount.email/);
 assert.match(bridge,/logout.textContent='Cerrar sesión'/);
 assert.match(bridge,/\.session-tools:not\(#ev-web-account-fallback\) \.logout-btn/);
 assert.match(bridge,/section:'logout'/);
 assert.match(readFileSync(new URL('../public/studio-engineering/business-menu.js',import.meta.url),'utf8'),/\['exit','←','Volver a Bonaire'\]/);
 assert.match(frame,/requestClose\(data.section\)/);
 assert.match(frame,/if\(data.pending===false&&operations===0\)\{finishClose\(\);return\}/);
 assert.match(bridge,/!engineeringCanClose\(\)/);
 assert.match(frame,/index\.html\?v=studio-3.9.0-beta.16/);
 assert.match(html,/bridge\.js\?v=studio-3.9.0-beta.16/);
 assert.match(html,/app\.js\?v=studio-3.9.0-beta.16/);
});

test('web account fallback renders once from trusted parent and sends logout, not back',async()=>{
 const {runInNewContext}=await import('node:vm');
 const source=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 let receiver,refreshTop,native=false;
 const sent=[];
 class Node {
  constructor(){this.children=[];this.events={};this.id='';this.className='';this.textContent=''}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node)}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
  setAttribute(){}
  addEventListener(type,cb){this.events[type]=cb}
  querySelector(selector){
   if(selector==='#ev-web-account-fallback')return this.children.find(x=>x.id==='ev-web-account-fallback')||null;
   if(selector.includes('.session-tools:not'))return native?{}:null;
   return null;
  }
 }
 const top=new Node(),parent={postMessage(){}},window={addEventListener(_type,cb){receiver=cb},removeEventListener(){}};
 const port={postMessage(value){sent.push(value)},start(){}};
 runInNewContext(source,{window,parent,location:{href:'https://bnergiv.com/studio-engineering/index.html'},URL,
  document:{getElementById(id){return id==='top'?top:null},createElement(){return new Node()}},
  MutationObserver:class{constructor(cb){refreshTop=cb}observe(){}},
  setInterval(){return 1},clearInterval(){},setTimeout,clearTimeout});
 const data={type:'evpro-engineering-connect-v1',account:{email:'qa@example.invalid',role:'admin'}};
 receiver({source:parent,origin:'https://untrusted.invalid',data,ports:[port]});
 assert.equal(top.children.length,0);
 receiver({source:parent,origin:'https://bnergiv.com',data,ports:[port]});
 assert.equal(top.children.length,1);
 const group=top.children[0];
 assert.equal(group.children[0].children[1].textContent,'qa@example.invalid');
 assert.equal(group.children[1].textContent,'Cerrar sesión');
 group.children[1].events.click();
 assert.equal(sent[0].type,'studio-navigation');assert.equal(sent[0].section,'logout');
 refreshTop();assert.equal(top.children.length,1);
 native=true;refreshTop();assert.equal(top.children.length,0,'No duplicar los controles del núcleo compartido');
 native=false;refreshTop();assert.equal(top.children.length,1,'Recuperar controles tras redibujar la cabecera');
});

test('web transport uses the expanded attachment capacity and batches checks',async()=>{
 const {transport}=await import('../src/lib/engineering-assets.js');
 const data='data:image/png;base64,'+Buffer.alloc(11*1024*1024,67).toString('base64');
 const snapshot={companies:[],projects:[{images:Array.from({length:4},()=>({data}))},{images:Array.from({length:70},(_,i)=>({data:'data:image/png;base64,'+Buffer.from('image-'+i).toString('base64')}))}],library:[],templates:[]};
 const batches=[];const sync=transport(async(method,path,payload)=>{
  if(path==='/assets/check'){batches.push(payload.hashes.length);return {present:payload.hashes}}
  if(path==='/manifest'&&method==='PUT')return {ok:true,rev:payload.rev};
  throw Error('unexpected '+path);
 });
 assert.equal((await sync('PUT',{snapshot,expected:'',rev:'qa-large'})).ok,true);
 assert.deepEqual(batches,[32,32,7]);
});

test('web uses same explicit confirmation for large backup downloads and restores',async()=>{
 const {runInNewContext}=await import('node:vm');
 const source=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');
 const begin=source.indexOf('const recommendedBackupBytes='),end=source.indexOf('function backupProject(',begin);
 let answer=false,calls=0;
 const ctx={TextEncoder,engineeringDecision:()=>{calls++;return answer}};
 runInNewContext(source.slice(begin,end),ctx);
 assert.equal(await ctx.confirmLargeBackup(40*1024*1024,'importar'),true);
 assert.equal(calls,0);
 assert.equal(await ctx.confirmLargeBackup(48*1024*1024,'importar'),false);
 answer=true;
 assert.equal(await ctx.confirmLargeBackup(48*1024*1024,'importar'),true);
 assert.equal(calls,2);
 // Exercise cancellation and acceptance in both modes, rather than counting
 // identical text sequences that no longer describe selective persistence.
 const importer=source.slice(source.indexOf('async function importWorkspace('),source.indexOf('\n',source.indexOf('async function importWorkspace(')));
 for(const scoped of [false,true]){
  const initial={companies:[{id:'c1'}],projects:[],library:[{id:'m1',name:'Original'}],templates:[]};
  let checks=0,mutations=0,touches=0,approved=false;
  const c={state:structuredClone(initial),pid:'p1',sid:'s1',scopedCatalogRevision:scoped?'r1':'',copy:structuredClone,uid:()=>'m2',commitVisualInput(){},validImportedValue:()=>true,approveImportedWorkspace(next){checks++;assert.equal(next.library.length,2);return approved},catalogEditorChange(kind,fn){mutations++;assert.equal(kind,'library');fn(c.state.library)},touch(){touches++},nav(){}};
  runInNewContext(importer,c);
  assert.equal(await c.importWorkspace({kind:'library',library:[{name:'Nuevo'}]}),false);
  assert.deepEqual(c.state,initial);assert.equal(c.pid,'p1');assert.equal(mutations+touches,0);
  approved=true;assert.equal(await c.importWorkspace({kind:'library',library:[{name:'Nuevo'}]}),true);assert.equal(checks,2);assert.equal(c.state.library[1].name,'Nuevo');
  assert.equal(mutations,scoped?1:0);assert.equal(touches,scoped?0:1);
  if(scoped)await assert.rejects(()=>c.importWorkspace({kind:'workspace'}),/solo se admite importar biblioteca/);
 }
 assert.match(importer,/if\(!await approveImportedWorkspace\(next\)\)return false;pid=sid=null;state=next;touch\(\);nav\('projects'\)/);
});

test('desktop operations reuse exactly the authenticated web modules and managed version',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('src/App.svelte'),entry=read('src/components/StudioEntrance.svelte'),desktop=read('src/components/StudioDesktopOperations.svelte'),api=read('src/lib/api.ts');
 assert.match(app,/currentRoute === '\/studio-desktop-operations'/);
 assert.match(desktop,/<StudioEntrance token="desktop-session" desktopSection=/);
 assert.match(desktop,/desktopProject=/);
 assert.match(entry,/\{@render business\(desktopSection,desktopProject\)\}/);
 assert.match(api,/desktop\.request\(path,options\.method/);
 assert.match(read('src/components/StudioTechnicalShare.svelte'),/!isDesktopStudio\(\)/);
 const manifest=JSON.parse(read('public/studio-engineering/source-version.json'));
 assert.ok(read('src/lib/studio-release.ts').includes(manifest.release));
 assert.match(read('src/components/StudioEngineeringFrame.svelte'),/version:STUDIO_RELEASE/);
});

test('revision polling reads manifest without fetching attachments, and browser forms remain isolated',async()=>{
 const {transport}=await import('../src/lib/engineering-assets.js');
 const calls=[];const sync=transport(async(method,path)=>{calls.push([method,path]);return {rev:'rev-1',snapshot:{projects:[{data:{__evAsset:'a'.repeat(64)}}]}}});
 assert.deepEqual(await sync('REV'),{rev:'rev-1'});assert.deepEqual(calls,[['GET','/manifest']]);
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/studio-engineering/index.html',import.meta.url),'utf8');
 assert.match(frame,/sandbox="[^"]*allow-forms/);assert.doesNotMatch(frame,/allow-same-origin/);assert.match(html,/form-action 'none'/);
 assert.match(frame,/data\.action==='revision'\?'REV'/);
 const app=readFileSync(new URL('../public/studio-engineering/app.js',import.meta.url),'utf8');assert.match(app,/MANAGED_SYNC_INTERVAL=15000/);
});

test('all Studio application routes are passed to their authenticated upstream with exact methods',async()=>{
 const calls=[];let role='admin';
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'qa-admin',role}})},STUDIO_API:{fetch:async req=>{calls.push({path:new URL(req.url).pathname,method:req.method,auth:req.headers.get('Authorization')});return Response.json({ok:true})}}};
 const hash='a'.repeat(64);
 const routes=[
 ['GET','/v1/me'],['GET','/v1/catalog?page=1&search=panel'],['GET','/v1/projects?after=example'],['POST','/v1/projects',{id:'p',name:'QA'}],
 ['GET','/v1/projects/p/sections'],['GET','/v1/projects/p/sections/task-a'],['PUT','/v1/projects/p/sections/task-a',{}],['PUT','/v1/projects/p/sections/material-a',{}],
 ['GET','/v1/admin/members'],['PUT','/v1/admin/members/a',{}],['GET','/v1/projects/p/assignments'],['PUT','/v1/projects/p/assignments/a',{}],['DELETE','/v1/projects/p/assignments/a'],
 ['GET','/v1/admin/conflicts'],['POST','/v1/admin/conflicts/1/resolve',{}],['GET','/v1/admin/projects/p/backups/b/preview'],['POST','/v1/admin/projects/p/backups/b',{}],
 ['GET','/v1/publication-proposals?project=p'],['POST','/v1/publication-proposals',{}],['POST','/v1/admin/publication-proposals/p/decision',{}],
 ['GET','/v1/engineering/manifest'],['PUT','/v1/engineering/manifest',{}],['POST','/v1/engineering/assets/check',{hashes:[hash]}],['GET','/v1/engineering/assets/'+hash],['PUT','/v1/engineering/assets/'+hash,{data:'data:image/png;base64,QQ=='}]];
 for(const [method,path,body] of routes){
  const prefixes=path.startsWith('/v1/engineering/')?['/api/studio','/api/studio/native']:['/api/studio'];
  for(const prefix of prefixes){
   const r=await onRequest({request:new Request(origin+prefix+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}),env});
   assert.equal(r.status,200,method+' '+prefix+path);
   assert.deepEqual(calls.at(-1),{path:path.split('?')[0],method,auth});
  }
 }
});
test('web attachment cache reuses verified bytes across successive revisions',async()=>{
 const {transport,createCache,pack}=await import('../src/lib/engineering-assets.js');
 const snapshot={companies:[],projects:[{data:'data:image/png;base64,SGVsbG8='}],library:[],templates:[]};
 const packed=await pack(snapshot),hash=[...packed.assets.keys()][0];let downloads=0,rev='one';
 const request=async(method,path)=>{
  if(path==='/manifest')return {snapshot:packed.snapshot,rev};
  if(path==='/assets/'+hash){downloads++;return {data:packed.assets.get(hash)}}
  throw Error('Unexpected '+path);
 };
 const cache=createCache();
 assert.deepEqual((await transport(request,{cache})('GET')).snapshot,snapshot);rev='two';
 assert.deepEqual((await transport(request,{cache})('GET')).snapshot,snapshot);assert.equal(downloads,1);
});

test('business modules distinguish saved engineering and linked project records and isolate catalog failures',()=>{
 const entry=readFileSync(new URL('../src/components/StudioEntrance.svelte',import.meta.url),'utf8');
 assert.match(entry,/engineeringProjects\.filter\(p=>!projects\.some\(r=>r\.id===p\.id\)\)/);
 assert.match(entry,/id:original\.id,name:original\.name/);
 assert.match(entry,/await Promise\.all\(jobs\)/);
 assert.match(entry,/catalogError/);
 assert.match(entry,/onBusinessOpen=\{refreshBusiness\}/);
 assert.match(entry,/Vincular expediente/);
 assert.match(entry,/teamTab==='staff'/);
});

 test('business modules register existing IDs and use scoped central write paths',()=>{
 const read=p=>readFileSync(new URL('../src/components/'+p,import.meta.url),'utf8');
 const a=read('StudioCommercialActions.svelte'),e=read('StudioEntrance.svelte'),o=read('StudioOperations.svelte'),m=read('StudioManagement.svelte'),p=read('StudioPublication.svelte'),r=read('StudioProjectReader.svelte');
 assert.match(e,/async function registerAll/);assert.match(e,/id:p\.id,name:p\.name/);
 assert.match(o,/<StudioCommercialActions /);assert.match(a,/method:'POST'/);assert.doesNotMatch(a,/window\.confirm/);assert.match(a,/await askStudio\(/);assert.match(a,/pending\.fingerprint!==fingerprint/);assert.match(a,/\$state\.snapshot\(pending!/);
 for(const path of ['/movements','/procurement/orders','/procurement/receipts','/obligations','/supplier-payments'])assert.ok(a.includes(path),path);
 assert.match(m,/present!==add/);assert.match(p,/productId===null/);assert.match(r,/function pickProduct/);
 assert.doesNotMatch(a,/localStorage\.|sessionStorage\./);
 });


test('managed reports use an explicit user-controlled web output capability without changing engineering isolation',()=>{
 const frame=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 const output=readFileSync(new URL('../src/components/StudioReportOutput.svelte',import.meta.url),'utf8');
 const helper=readFileSync(new URL('../src/lib/studio-report-output.ts',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../public/studio-engineering/bridge.js',import.meta.url),'utf8');
 assert.match(frame,/outputRequest\(data.action,data.payload\)/);assert.match(frame,/account.role!=='admin'/);
 assert.doesNotMatch(frame,/allow-same-origin/);assert.match(output,/sandbox="allow-same-origin allow-modals"/);
 assert.doesNotMatch(output,/allow-scripts/);assert.match(output,/w.print\(\)/);assert.match(output,/disabled=\{!approved\|\|!ready\|\|pdfBusy\}/);assert.match(output,/pdfRender\(request.document\)/);assert.match(output,/encode\(request.document\)/);
 assert.match(helper,/createElement\('template'\)/);assert.match(helper,/script-src/);assert.match(helper,/a.click\(\)/);
 assert.match(bridge,/EVEngineeringReports/);assert.match(bridge,/call\('save-file'/);
});

 test('private web PDF requires both central and Studio admin, explicit activation, and no scripts or external network',async()=>{
 const {renderStudioPdf,pdfEnabled}=await import('../lib/studio-private-pdf.js');
 const env={STUDIO_PDF_ENABLED:'true',STUDIO_PDF_TOKEN:'qa-only-token-not-a-real-secret'};
 assert.equal(pdfEnabled({}),false);
 let calls=0;const make=()=>new Request('https://bnergiv.com/api/studio/v1/engineering/pdf',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({html:'<html><head></head><body>QA</body></html>'})});
 const mock=async(url,options)=>{calls++;const b=JSON.parse(options.body);assert.ok(url.endsWith('/browser-rendering/pdf?cacheTTL=0'));assert.equal(b.setJavaScriptEnabled,false);assert.equal(b.pdfOptions.preferCSSPageSize,true);assert.match(b.html,/Content-Security-Policy/);assert.ok(b.rejectRequestPattern.length);assert.ok(b.allowRequestPattern.length);return new Response('%PDF-1.7 fake fixture')};
 assert.equal((await renderStudioPdf(make(),{},mock)).status,503);assert.equal(calls,0);
 const result=await renderStudioPdf(make(),env,mock);assert.equal(result.status,200);assert.match((await result.json()).pdf,/^JVBER/);assert.equal(calls,1);
 const source=readFileSync(new URL('../functions/api/studio/[[path]].js',import.meta.url),'utf8');assert.match(source,/adminOnly=pdfRoute/);assert.match(source,/member.role!=='admin'/);
 const {onRequest}=await import('../functions/api/studio/[[path]].js');
 const auth='Bearer aaa.bbb.ccc';
 const endpoint='https://bnergiv.com/api/studio/v1/engineering/pdf';
 const status=(staffRole,memberRole,memberId='qa')=>onRequest({request:new Request(endpoint,{headers:{Authorization:auth}}),env:{...env,ADMIN_SESSION_API:{fetch:async()=>new Response(JSON.stringify({user:{id:'qa',role:staffRole}}))},STUDIO_API:{fetch:async()=>new Response(JSON.stringify({user:{id:memberId,role:memberRole}}))}}});
 assert.equal((await onRequest({request:new Request(endpoint),env})).status,401);
 assert.equal((await status('operator','admin')).status,403);
 assert.equal((await status('admin','worker')).status,403);
 assert.equal((await status('admin','admin','other')).status,403);
 const permitted=await status('admin','admin');assert.equal(permitted.status,200);assert.equal((await permitted.json()).available,true);

 });

test('web PDF rejects oversized JSON, including streamed requests, before contacting the renderer',async()=>{
 const {renderStudioPdf}=await import('../lib/studio-private-pdf.js');
 const env={STUDIO_PDF_ENABLED:'true',STUDIO_PDF_TOKEN:'qa-only-token-not-a-real-secret'};
 const limit=12*1024*1024;
 let calls=0;const render=async()=>{calls++;throw Error('unexpected remote call')};
 const url='https://bnergiv.com/api/studio/v1/engineering/pdf';
 const make=(body,headers={})=>new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body,...(body instanceof ReadableStream?{duplex:'half'}:{})});
 assert.equal((await renderStudioPdf(make('{}',{'content-length':String(limit+1)}),env,render)).status,413);
 const bytes=new TextEncoder().encode(JSON.stringify({html:'"'.repeat(limit/2)}));
 assert.ok(bytes.length>limit);
 const stream=new ReadableStream({start(controller){controller.enqueue(bytes.subarray(0,limit));controller.enqueue(bytes.subarray(limit));controller.close()}});
 assert.equal((await renderStudioPdf(make(stream),env,render)).status,413);
 assert.equal((await renderStudioPdf(make('{bad JSON'),env,render)).status,400);
 assert.equal(calls,0);
 const source=readFileSync(new URL('../src/components/StudioEngineeringFrame.svelte',import.meta.url),'utf8');
 assert.match(source,/encode\(body\)\.length>12\*1024\*1024/);
});

test('residential operations open only from a saved engineering project, not a duplicate menu',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('public/studio-engineering/app.js'),frame=read('src/components/StudioEngineeringFrame.svelte'),component=read('src/components/StudioResidential.svelte');
 assert.match(app,/dossierTypes=\['Residencial','Empresa estatal','Empresa privada'\]/);
 assert.match(app,/EVResidentialProject\.open/);
 assert.doesNotMatch(read('public/studio-engineering/business-menu.js'),/\['residential',/);
 assert.match(frame,/showBusiness\(\{section:data.section,project:data.projectId\}\)/);
 assert.match(frame,/commercialProject=next.project;section=next.section/);
 assert.match(frame,/account.role!=='admin'\|\|typeof data.projectId!=='string'/);
 assert.match(component,/p\?\.companyId/);
 assert.match(component,/c\.type!=='Residencial'/);
 assert.match(component,/\/api\/quotes\/residential\/project\//);
 assert.match(component,/pendingLink=r\.id/);
});

test('customer contracts are project scoped and require administrator approval',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('public/studio-engineering/app.js'),bridge=read('public/studio-engineering/bridge.js'),frame=read('src/components/StudioEngineeringFrame.svelte'),component=read('src/components/StudioContracts.svelte');
 assert.match(app,/function companyContractDialog/);
 assert.match(app,/function openCustomerContract/);
 assert.match(bridge,/verifiedAccount\?\.role!=='admin'/);
 assert.match(frame,/data.section==='contracts'/);
 assert.match(component,/decision\(v\.customer_decision\)==='accept'/);
 assert.match(component,/typeof v==='string'\?v:v\?\.decision\|\|null/);
 assert.match(component,/qaScope&&!qaLinkAllowed/);
 assert.match(component,/capabilities\.can_link===true&&capabilities\.can_create_contact===true/);
 assert.match(component,/projectRoute\(\)\+'\/direct'\+qaQuery\(\)/);
 assert.match(component,/const linkRoute=\(\)=>residentialOnly\?[^;\n]+:projectRoute\(\)\+'\/link'/);
 assert.match(component,/linkRoute\(\)\+qaQuery\(\)/);
 assert.match(component,/\/api\/quotes\/residential\/project\//);
 assert.match(component,/\{#if !qaScope\}\s*\{#if link\}/);
 assert.match(component,/ServiceContract/);
 assert.match(read('src/components/ServiceContract.svelte'),/Enviar contrato al cliente/);
});

test('engineering startup downloads bounded parallel groups and reports verified progress',async()=>{
 const {pack,transport,createCache}=await import('../src/lib/engineering-assets.js');
 const source={projects:Array.from({length:9},(_,i)=>({image:'data:image/png;base64,'+Buffer.from('fixture-'+i).toString('base64')}))};
 const packed=await pack(source),progress=[];let active=0,peak=0,calls=0;
 const cache=createCache();
 const sync=transport(async(method,path)=>{
  if(path==='/manifest')return {snapshot:packed.snapshot,rev:'one'};
  active++;peak=Math.max(peak,active);calls++;
  await new Promise(resolve=>setTimeout(resolve,5));active--;
  return {data:packed.assets.get(path.split('/').at(-1))};
 },{cache,onProgress:(done,total)=>progress.push([done,total])});
 assert.deepEqual((await sync('GET')).snapshot,source);
 assert.equal(peak,4);assert.equal(calls,9);assert.deepEqual(progress,Array.from({length:10},(_,i)=>[i,9]));
 assert.deepEqual((await sync('GET')).snapshot,source);assert.equal(calls,9);
 const bad=transport(async(method,path)=>path==='/manifest'?{snapshot:packed.snapshot,rev:'one'}:{data:'data:image/png;base64,QQ=='});
 await assert.rejects(()=>bad('GET'),/Integridad/);
});

test('web engineering starts without optional business calls; assigned staff retain their catalog',()=>{
 const entry=readFileSync(new URL('../src/components/StudioEntrance.svelte',import.meta.url),'utf8');
 const load=entry.slice(entry.indexOf('async function load(){'),entry.indexOf('async function find('));
 assert.doesNotMatch(load,/desktopSection\|\|'all'/);
 assert.match(load,/else if\(!isAdministrator\)void refreshBusiness\('assigned'\)/);
 assert.match(entry,/wantCatalog=\['all','catalog','assigned'\]/);
 assert.match(entry,/onBusinessOpen=\{refreshBusiness\}/);
});
test('rolling download slots advance while a slow first attachment remains pending',async()=>{
 const {pack,transport,createCache}=await import('../src/lib/engineering-assets.js');
 const snapshot={photos:Array.from({length:7},(_,i)=>'data:image/png;base64,'+Buffer.from('rolling-'+i).toString('base64'))};
 const packed=await pack(snapshot),hashes=[...packed.assets.keys()],calls=[];let release;
 const gate=new Promise(r=>release=r);const cache=createCache();
 const sync=transport(async(method,path)=>{
  if(path==='/manifest')return {snapshot:packed.snapshot,rev:'test'};
  const hash=path.split('/').at(-1);calls.push(hash);if(hash===hashes[0])await gate;
  return {data:packed.assets.get(hash)};
 },{cache});
 const pending=sync('GET');
 try{
  for(let i=0;i<100&&calls.length<7;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(calls.length,7);assert.equal(cache.values.size,0,'Do not cache a partly verified workspace');
 }finally{release();}
 assert.deepEqual((await pending).snapshot,snapshot);assert.equal(cache.values.size,7);
});

test('contract center presents a staged workflow and keeps the exact protected actions',()=>{
 const read=p=>readFileSync(new URL('../src/components/'+p,import.meta.url),'utf8');
 const center=read('StudioContracts.svelte'),editor=read('ServiceContract.svelte');
 for(const label of ['Confirmar datos del cliente','Continuar al presupuesto','Presupuesto aprobado','Gestionar presupuesto','Paso 2'])assert.ok(center.includes(label),label);
 for(const label of ['Identificación y objeto','Términos y condiciones','Garantías y pago','Resumen del contrato','Estado del documento','Paso 4 · Entrega y firma'])assert.ok(editor.includes(label),label);
 for(const action of ['advance','approve','deleteDraft','sendContract','upload','downloadSigned','downloadPdf','recordAcceptance'])assert.match(editor,new RegExp('(?:onsubmit|onclick)=\\{'+action+'\\}'));
 assert.match(editor,/function advance\(e:SubmitEvent\)[\s\S]*?for\(let i=0;i<5;i\+\+\)[\s\S]*?void create\(e\)/);
 assert.match(editor,/if\(historyOnly\|\|busy\|\|!modelValid\|\|!await confirmAction\(/);
 assert.match(editor,/confirmAction=.+=>bnDecision\(/);
 assert.doesNotMatch(editor,/window\.confirm\(/);
 assert.match(editor,/expected_edit_token/);
 assert.match(editor,/!data\.approved/);
 assert.match(editor,/data\.quote\.customer_decision!=='accept'/);
});

test('commercial correction keeps editable drafts and exposes historical contracts without mutation',()=>{
 const read=p=>readFileSync(new URL('../src/components/'+p,import.meta.url),'utf8');
 const center=read('StudioContracts.svelte'),quote=read('QuoteManager.svelte'),contract=read('ServiceContract.svelte');
 assert.match(center,/manageContractHistory=\{true\}/);
 assert.match(quote,/function begin\(source\?:Version\)/);
 assert.match(quote,/expectedLatest=latest\?\.id/);
 assert.match(quote,/historyOnly=\{true\}/);
 assert.match(quote,/draftAction\(v,'withdraw-review',false\)/);
 assert.match(contract,/data\.draft&&!data\.approved\}<div class="rounded-xl border border-red-200/);
 assert.match(contract,/if\(historyOnly\|\|busy\|\|!reviewReady/);
 // The new readiness predicate requires BOTH the original explicit review
 // confirmation and a meaningful review note before the protected action.
 assert.match(contract,/reviewReady=\$derived\(reviewNote\.trim\(\)\.length>=15&&legalReviewed\)/);
 assert.match(contract,/disabled=\{busy\|\|!reviewReady\}/);
 assert.match(contract,/call\('\/approve',\{revision:data\.draft\.revision,expected_edit_token:data\.draft\.edit_token,review_note:reviewNote,reviewed:true\}\)/);
 assert.match(contract,/if\(scopeQuery&&!deliveryEnabled\|\|historyOnly\|\|busy\|\|!data\?\.approved/);
});


test('directory projects 300000 synthetic dossier rows without reading attachments',async()=>{const {buildDirectory,directoryPage}=await import('../src/lib/studio-directory.js');const companies=Array.from({length:300000},(_,i)=>({id:'c'+i,name:'Expediente '+i}));const rows=buildDirectory({companies,projects:[{id:'p1',name:'Proyecto final',companyId:'c299999',files:[{__evAsset:'a'.repeat(64)}]}]});assert.equal(directoryPage(rows,'',299950).items.length,50);assert.equal(directoryPage(rows,'Proyecto final').total,1);assert.equal(rows.at(-1).projects[0].id,'p1');assert.equal(Object.hasOwn(rows.at(-1).projects[0],'files'),false);});


test('Studio production certification fails closed and cannot be bypassed by green CI alone',async()=>{const {assessRelease,verifyCandidateTree}=await import('../../../scripts/studio-release-gate.mjs');const state=JSON.parse(readFileSync(new URL('../../../docs/STUDIO_RELEASE_GATE.json',import.meta.url),'utf8'));assert.equal(assessRelease(state).ready,false);assert.equal(assessRelease(state).blockers.length,6);assert.throws(()=>assessRelease({...state,requirements:[]}));const fake={...state,status:'APROBADO',requirements:state.requirements.map(r=>({...r,approved:true}))};assert.equal(assessRelease(fake).ready,false);const candidate={web:'a'.repeat(40),windows:'b'.repeat(40),worker:'c'.repeat(40)};const complete={...fake,candidate,requirements:fake.requirements.map(r=>({...r,evidence:'QA fixture',candidate:{...candidate}}))};assert.equal(assessRelease(complete).ready,true);assert.equal(assessRelease({...complete,candidate:{...candidate,worker:'d'.repeat(40)}}).ready,false);assert.equal(assessRelease({...complete,requirements:complete.requirements.map(r=>({...r,candidate:undefined}))}).ready,false);const git=changes=>args=>args[0]==='diff'?changes: '';assert.equal(verifyCandidateTree(candidate.web,git('docs/STUDIO_RELEASE_GATE.json\n')),true);assert.throws(()=>verifyCandidateTree(candidate.web,git('apps/web/src/main.ts\n')));assert.throws(()=>verifyCandidateTree(candidate.web,args=>args[0]==='status'?' M package.json':''));const script=readFileSync(new URL('../../../scripts/pages-publicacion-controlada.ps1',import.meta.url),'utf8');assert.match(script,/if\(\$HabilitarStudio\)\{\s*if\(\$Publicar\)\{\s*& node scripts\/studio-release-gate.mjs --require-approved/);assert.ok(script.indexOf('--require-approved')<script.indexOf('wrangler@4.151.2 pages deploy dist'));});


test('V2 engineering index is exact GET-only on web/native, forwards cursor and requires central admin',async()=>{
 let role='operator';const seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'admin1',role}})},STUDIO_API:{fetch:async req=>{seen.push(req);return Response.json({generation:'g1',items:[],next:null},{headers:{'Cache-Control':'public','Set-Cookie':'must-not-forward=1'}})}}};
 const call=(prefix,path,method='GET',authorization=auth)=>onRequest({request:new Request(origin+prefix+path,{method,headers:{Authorization:authorization}}),env});
 const index='/v2/engineering/dossiers',projects=index+'/c1/projects',query='?q=Panel&generation=g1&after=p1&limit=20';
 for(const prefix of ['/api/studio','/api/studio/native']){
  role='operator';assert.equal((await call(prefix,index)).status,403);assert.equal(seen.length,0);
  role='admin';assert.equal((await call(prefix,index,'GET','')).status,401);
  const result=await call(prefix,projects+query);assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'private, no-store');assert.equal(result.headers.get('set-cookie'),null);assert.equal(new URL(seen.at(-1).url).pathname,projects);assert.equal(new URL(seen.at(-1).url).search,query);
  assert.equal((await call(prefix,index+'/c1?generation=g1')).status,200);
  assert.ok([404,405].includes((await call(prefix,index,'PUT')).status));
  assert.equal((await call(prefix,index+'?q='+'x'.repeat(1025))).status,prefix.endsWith('native')?400:404);
  seen.length=0;
 }
});


test('V2 dossier relay accepts only GET/PUT with central admin, preserves generation and body',async()=>{
 let role='operator';const seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},STUDIO_API:{fetch:async req=>{seen.push({url:req.url,method:req.method,body:req.method==='PUT'?await req.json():null});return Response.json({ok:true})}}};
 const route='/v2/engineering/dossiers/c1?generation=g1',payload={expected:'r0',revision:'r1',operationId:'op1',snapshot:{company:{id:'c1'},projects:[]}};
 for(const prefix of ['/api/studio','/api/studio/native']){
  const call=(method,path=route)=>onRequest({request:new Request(origin+prefix+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},...(method==='PUT'?{body:JSON.stringify(payload)}:{})}),env});
  role='operator';assert.equal((await call('GET')).status,403);assert.equal((await call('PUT')).status,403);
  role='admin';assert.equal((await call('PUT')).status,200);assert.deepEqual(seen.at(-1),{url:'https://studio.internal'+route,method:'PUT',body:payload});
  assert.equal((await call('GET')).status,200);
  assert.ok([404,405].includes((await call('DELETE')).status));
  assert.ok([404,405].includes((await call('PUT','/v2/engineering/dossiers/c1/projects?generation=g1')).status));
 }
});


test('V2 individual project relay accepts exact GET/PUT, verifies admin and never caches',async()=>{
 let role='operator';const seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},STUDIO_API:{fetch:async req=>{seen.push({url:req.url,method:req.method,body:req.method==='PUT'?await req.json():null});return Response.json({ok:true},{headers:{'Cache-Control':'public','Set-Cookie':'private=1'}})}}};
 const route='/v2/engineering/dossiers/c1/projects/p1?generation=g1',payload={expected:'r0',revision:'r1',operationId:'op1',project:{id:'p1',companyId:'c1',sites:[]}};
 for(const prefix of ['/api/studio','/api/studio/native']){
  const call=(method,path=route)=>onRequest({request:new Request(origin+prefix+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},...(method==='PUT'?{body:JSON.stringify(payload)}:{})}),env});
  seen.length=0;role='operator';assert.equal((await call('GET')).status,403);assert.equal((await call('PUT')).status,403);assert.equal(seen.length,0);
  role='admin';const read=await call('GET');assert.equal(read.status,200);assert.equal(read.headers.get('cache-control'),'private, no-store');assert.equal(read.headers.get('set-cookie'),null);
  assert.equal((await call('PUT')).status,200);assert.deepEqual(seen.at(-1),{url:'https://studio.internal'+route,method:'PUT',body:payload});
  for(const path of [route,route.replace('/p1',''),route.replace('/p1','/p1/extra')])assert.ok([404,405].includes((await call('DELETE',path)).status));
  assert.ok([404,405].includes((await call('PUT',route.replace('/p1',''))).status));
  assert.ok([404,405].includes((await call('PUT',route.replace('/p1','/p1/extra'))).status));
 }
});


test('V2 structural mutation is POST-only with verified central admin in both clients',async()=>{
 let role='operator';const seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role}})},STUDIO_API:{fetch:async req=>{seen.push({url:req.url,method:req.method,body:await req.json()});return Response.json({ok:true})}}};
 const route='/v2/engineering/dossiers/c1/mutations?generation=g1',payload={action:'delete',expected:'r1',revision:'r2',operationId:'o1',snapshot:null,added:[],removed:['p1','p2']};
 for(const prefix of ['/api/studio','/api/studio/native']){
  const call=(method,path=route)=>onRequest({request:new Request(origin+prefix+path,{method,headers:{Authorization:auth,'Content-Type':'application/json'},...(['POST','PUT'].includes(method)?{body:JSON.stringify(payload)}:{})}),env});
  role='operator';assert.equal((await call('POST')).status,403);
  role='admin';assert.equal((await call('POST')).status,200);assert.deepEqual(seen.at(-1),{url:'https://studio.internal'+route,method:'POST',body:payload});
  for(const method of ['GET','PUT','DELETE'])assert.ok([404,405].includes((await call(method)).status));
 }
});

test('V2 relay enforces actual body size without trusting Content-Length in both channels',async()=>{
 const limit=8*1024*1024,seen=[];
 const env={ADMIN_SESSION_API:{fetch:async()=>Response.json({user:{id:'a',role:'admin'}})},STUDIO_API:{fetch:async req=>{seen.push(new Uint8Array(await req.arrayBuffer()));return Response.json({ok:true})}}};
 const route='/v2/engineering/dossiers/c1/projects/p1?generation=g1';
 const bytes=new TextEncoder().encode('{"notes":"áé"}');
 for(const prefix of ['/api/studio','/api/studio/native']){
  const call=(body,declared)=>onRequest({request:new Request(origin+prefix+route,{method:'PUT',headers:{Authorization:auth,'Content-Type':'application/json',...(declared===undefined?{}:{'Content-Length':String(declared)})},body,duplex:'half'}),env});
  seen.length=0;
  const stream=new ReadableStream({start(c){c.enqueue(bytes.subarray(0,5));c.enqueue(bytes.subarray(5));c.close()}});
  assert.equal((await call(stream)).status,200);assert.deepEqual(seen[0],bytes);
  const oversized=()=>new ReadableStream({start(c){c.enqueue(new Uint8Array(limit));c.enqueue(new Uint8Array(1));c.close()}});
  assert.equal((await call(oversized())).status,413);
  assert.equal((await call(oversized(),1)).status,413);
  assert.equal((await call(bytes,limit+1)).status,413);
  assert.equal((await call(null)).status,400);
  assert.equal(seen.length,1);
 }
});
