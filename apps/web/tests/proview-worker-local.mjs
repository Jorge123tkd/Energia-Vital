// Local-only integration. Requires the exact existing Worker checkout and Miniflare.
// Never invokes Wrangler, connects to Cloudflare, or reads production data.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {onRequest} from '../functions/api/studio/[[path]].js';
import {createStudioDesignAssetSession} from '../src/lib/proview/studio-design-assets.js';
import {createMaterialLibrary} from '../src/lib/proview/material-library.js';
import {createScene,objectFromMaterial,addObject} from '../src/lib/proview/geometry.js';
import {encodeProject} from '../src/lib/proview/project-package.js';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const gate=JSON.parse(readFileSync(join(root,'docs/STUDIO_RELEASE_GATE.json'),'utf8'));
const worker=resolve(process.argv[2]||join(root,'../EV-Pro-Estudio'));
assert.equal(execFileSync('git',['-C',worker,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),gate.candidate.worker,'Use exact pinned Worker checkout');
assert.equal(execFileSync('git',['-C',worker,'status','--porcelain'],{encoding:'utf8'}).trim(),'','Worker must be clean');
// Resolve from the temporary installation explicitly, not the web's Wrangler dependency.
const require=createRequire(process.env.STUDIO_MINIFLARE_ROOT?join(resolve(process.env.STUDIO_MINIFLARE_ROOT),'package.json'):join(worker,'cloudflare/tests/engineering-v2-runtime.cjs'));
const runtimeEntry=require.resolve('miniflare');
let runtimeDir=dirname(runtimeEntry),version;
for(;;){
 const file=join(runtimeDir,'package.json');
 if(existsSync(file)){const pkg=JSON.parse(readFileSync(file,'utf8'));if(pkg.name==='miniflare'){version=pkg.version;break}}
 const parent=dirname(runtimeDir);if(parent===runtimeDir)break;runtimeDir=parent;
}
console.log('Miniflare '+version+' · '+runtimeEntry);
assert.equal(version,'4.20260730.0','Use the exact certified runtime, not the web dependency');
// Workerd resolves module names relative to its starting directory. Match the
// already-certified Worker diagnostic, even if this script is launched from web.
process.chdir(worker);
console.log('Worker root: '+process.cwd());
const {Miniflare}=require(runtimeEntry);
const shared=process.argv.includes('--shared');
const storageScope=shared?'@company':'qa-admin';
const schema=JSON.parse(readFileSync(join(root,'docs/proview/material-package.schema.json'),'utf8'));
const starter=JSON.parse(readFileSync(join(root,'docs/proview/biblioteca-inicial.evp-materials.json'),'utf8'));
const actor='qa.admin.token',other='qa.other.token',operator='qa.worker.token';
const ids=new Map([[actor,'qa-admin'],[other,'qa-other'],[operator,'qa-worker']]);
const people=new Map([[actor,'admin'],[other,'admin'],[operator,'operator']]);
const central=async request=>{const id=request.headers.get('Authorization')?.slice(7),role=people.get(id);return role?Response.json({user:{id:ids.get(id),email:ids.get(id)+'@qa.invalid',role}}):new Response(null,{status:401})};
const mf=new Miniflare({compatibilityDate:'2025-01-01',modules:true,modulesRoot:worker,scriptPath:join(worker,'cloudflare/src/index.mjs'),bindings:{STUDIO_ENABLED:'true',STUDIO_ENGINEERING_SHARED_ENABLED:shared?'true':'false',STUDIO_ENGINEERING_ONLINE_ENABLED:'true',STUDIO_ENGINEERING_ONLINE_WRITES:'true',STUDIO_ENGINEERING_V2_INDEX_ENABLED:'true',STUDIO_ENGINEERING_V2_STORAGE_ENABLED:'true',STUDIO_ENGINEERING_V2_WRITES:'true'},d1Databases:{STUDIO_DB:'proview-local-only'},r2Buckets:{STUDIO_FILES:'proview-local-only'},serviceBindings:{BONAIRE_AUTH:central}});
try{
 const db=await mf.getD1Database('STUDIO_DB'),bucket=await mf.getR2Bucket('STUDIO_FILES');
 console.log('PASS runtime startup and isolated D1/R2 bindings');
 await db.exec('CREATE TABLE studio_members(user_id TEXT PRIMARY KEY,role TEXT,active INTEGER);');
 for(const [id,role] of people)await db.prepare('INSERT INTO studio_members VALUES(?,?,1)').bind(ids.get(id),role==='operator'?'worker':'admin').run();
 for(const name of ['001_index.sql','002_storage.sql']){
  const sql=readFileSync(join(worker,'cloudflare/engineering-v2',name),'utf8').replace(/^--.*$/gm,'');
  for(const stmt of sql.match(/CREATE TRIGGER[\s\S]*?END;|CREATE (?:TABLE|(?:UNIQUE )?INDEX)[\s\S]*?;/g)||[])await db.prepare(stmt).run();
 }
 await db.prepare("INSERT INTO engineering_v2_generations VALUES(?,'g1','active'),(?,'g1','active')").bind(storageScope,'qa-other').run();
 if(shared){await bucket.put('engineering-workspace/shared-migration-v1.json',JSON.stringify({format:'evpro-company-migration-v1',complete:true}));await bucket.put('engineering-workspace/v1/@company.json','{}')}
 const scope={dossier:'c1',project:'p1',generation:'g1',site:'s1'};
 const manual={id:'manual',name:'Manual',qty:2,unit:'ud'};
 const project={id:'p1',companyId:'c1',name:'QA',status:'draft',sites:[{id:'s1',materials:[manual],budget:[{cost:15}]},{id:'s2',materials:[]}]};
 const sibling={id:'p2',companyId:'c1',name:'Hermano',status:'draft',sites:[]};
 const snapshot={company:{id:'c1',name:'Empresa QA',type:'Privado',archived:false},projects:[project,sibling]};
 const bytes=JSON.stringify(snapshot),hash=createHash('sha256').update(bytes).digest('hex');
 await db.prepare("INSERT INTO engineering_v2_dossiers VALUES(?,'g1','c1','Empresa QA','empresa qa','Privado',0,2)").bind(storageScope).run();
 for(const p of snapshot.projects)await db.prepare("INSERT INTO engineering_v2_projects VALUES(?,'g1','c1',?,?,?,'draft')").bind(storageScope,p.id,p.name,p.name.toLowerCase()).run();
 await bucket.put('engineering-dossiers/v2/'+storageScope+'/g1/c1/'+hash+'.json',bytes);
 await db.prepare("INSERT INTO engineering_v2_heads VALUES(?,'g1','c1','r0',?,'seed')").bind(storageScope,hash).run();
 const env={ADMIN_SESSION_API:{fetch:central},STUDIO_API:{fetch:async r=>mf.dispatchFetch(r.url,{method:r.method,headers:Object.fromEntries(r.headers),...(r.method==='GET'||r.method==='HEAD'?{}:{body:await r.arrayBuffer()})})}};
 const requestAs=async(id,method,path,body)=>onRequest({request:new Request('https://bnergiv.com'+path,{method,headers:{Authorization:'Bearer '+id,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body}),env});
 let loseReceipt=true;const calls=[];
 const request=async(method,path,body)=>{
  calls.push({method,path,body});const response=await requestAs(actor,method,path,body),data=await response.json();
  if(!response.ok)throw Object.assign(Error(method+' '+path+' HTTP '+response.status+': '+JSON.stringify(data)),{status:response.status});
  if(method==='PUT'&&path.includes('/v2/')&&loseReceipt){loseReceipt=false;throw Error('Synthetic loss after actual commit')}
  return data;
 };
 const lib=createMaterialLibrary(schema);lib.import(JSON.stringify(starter));
 const m=starter.materials.find(x=>x.unit==='ud'),scene=addObject(createScene('qa-design',12,8),objectFromMaterial(m,'pv1',{x:5,y:4,z:2})),raw=encodeProject(scene,lib);
 const session=createStudioDesignAssetSession({scope,schema,qaEnabled:true,authorize:()=>true,request});
 assert.equal((await session.load()).design,null);
 await assert.rejects(session.save(raw,{includeNewMaterials:true}),/Synthetic loss/);
 assert.equal(session.status().pending,true);
 const receipt=await session.save(raw,{includeNewMaterials:true});
 assert.equal(receipt.conflict,false);
 const projectPath='/api/studio/v2/engineering/dossiers/c1/projects/p1?generation=g1';
 const stored=await (await requestAs(actor,'GET',projectPath)).json();
 assert.equal(stored.revision,receipt.revision);assert.equal(stored.project.sites[0].materials.length,2);
 assert.deepEqual(stored.project.sites[0].materials[0],manual);assert.deepEqual(stored.project.sites[0].budget,[{cost:15}]);assert.deepEqual(stored.project.sites[1],project.sites[1]);
 assert.deepEqual((await (await requestAs(actor,'GET',projectPath.replace('/p1?','/p2?'))).json()).project,sibling);
 assert.equal((await requestAs(other,'GET',projectPath)).status,shared?200:404);
 const assetPath=calls.find(x=>x.method==='PUT'&&x.path.includes('/assets/')).path;
 assert.equal((await requestAs(other,'GET',assetPath)).status,shared?200:404);
 assert.equal((await requestAs(operator,'GET',assetPath)).status,403);
 assert.equal((await requestAs(operator,'GET',projectPath)).status,403);
 assert.equal((await session.load()).design.scene.id,'qa-design');
 const puts=calls.filter(x=>x.method==='PUT');assert.equal(puts.filter(x=>x.path.includes('/assets/')).length,1);
 const replay=puts.filter(x=>x.path.includes('/v2/'));assert.equal(replay.length,2);assert.equal(replay[0].body,replay[1].body);
 await db.prepare('UPDATE studio_members SET active=0 WHERE user_id=?').bind(ids.get(actor)).run();
 assert.equal((await requestAs(actor,'GET',projectPath)).status,403);
 console.log('PASS LOCAL ProView '+(shared?'shared':'individual')+': actual Pages bridge + pinned Worker + isolated Miniflare D1/R2; upload, CAS, replay, inventory, sibling and permissions. No deploy.');
}finally{await mf.dispose()}
