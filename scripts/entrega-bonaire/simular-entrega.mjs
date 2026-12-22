// node simular-entrega.mjs <paquete extraído con api y web extraídos> <0fe2e46> <bd290be> <6ecf07e> <880690d>
// Node 24. Directorios de CI locales. Los servicios se simulan sin credenciales.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
const [release,...archives]=process.argv.slice(2).map(x=>resolve(x));
const load=path=>import(pathToFileURL(join(release,path)).href);
const json=path=>JSON.parse(readFileSync(path));
globalThis.fetch=()=>{throw Error('Red deshabilitada durante la simulación')};
const {verifyFolder,argsFor}=await load('publicar.mjs');
const {runRelease}=await load('lib/control.mjs');
const {services}=await load('lib/servicios.mjs');
const {checkStorage}=await load('lib/vidcut-private.mjs');
const {default:worker}=await load('api/index.js');
const cfg=json(join(release,'lib/release.json'));
const files=()=>{for(const k of ['web','api'])verifyFolder(join(release,k),k)};
files();
assert.equal(argsFor('api').includes(cfg.tag),true);
assert.equal(argsFor('web').includes(cfg.candidate),true);
assert.equal(argsFor('d1').includes('--remote'),true);
assert.deepEqual(archives.map(dir=>json(join(dir,'manifest.json')).candidate),Object.keys(cfg.predecessors));
for(const [i,dir] of archives.entries()){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
 const migrate=(from,to)=>{
  for(const name of cfg.names.slice(from,to)){
   db.exec(readFileSync(join(release,'api','migrations',name),'utf8'));
   db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(name)
  }
 };
 const managed=i===3,initial=managed?43:i===1?42:41;
 migrate(0,initial);
 const version=json(join(dir,'manifest.json')).candidate;
 let root=dir,web=version,api='prior-worker',bucket=i>=2,reads=0;
 const writes=[],events=[];
 const result=value=>Response.json({success:true,result:value});
 const deploy=id=>result({deployments:[{versions:[{percentage:100,version_id:id}]}]});
 const internal=async(url,init)=>{
  const path=new URL(url).pathname.split('/accounts/'+cfg.account)[1];
  if(path==='/pages/projects/energia-vital-web')return result({name:'energia-vital-web',production_branch:'main',canonical_deployment:{id:web+'-deployment',deployment_trigger:{metadata:{commit_hash:web}}}});
  if(path==='/workers/scripts/energia-vital-api/deployments')return deploy(api);
  if(path==='/workers/scripts/evpro-sync-api/deployments')return deploy(cfg.studioWorker);
  if(path==='/workers/scripts/energia-vital-api/versions/'+api)return result({annotations:{'workers/tag':api==='prior-worker'?(managed?cfg.compatibleTag:cfg.previousTag):cfg.tag}});
  if(path==='/d1/database/'+cfg.database+'/query'){
   const {sql}=JSON.parse(init.body);assert.match(sql,/^SELECT /);
   return result([{success:true,results:db.prepare(sql).all()}])
  }
  if(path==='/d1/database/'+cfg.studioDb+'/query')return result([{success:true,results:[{generation:cfg.generation,revision:2,digest:'catalog'}]}]);
  if(path==='/d1/database/'+cfg.database+'/time_travel/bookmark'){events.push('bookmark');return result({bookmark:'test'})}
  if(path==='/r2/buckets'&&init.method==='POST'){assert.ok(!bucket);bucket=true;writes.push('r2');return result({name:'evpro-vidcut-private'})}
  if(path==='/r2/buckets/evpro-vidcut-private')return bucket?result({name:'evpro-vidcut-private'}):new Response(null,{status:404});
  if(path.endsWith('/domains/managed'))return result({enabled:false});
  if(path.endsWith('/domains/custom'))return result({domains:[]});
  assert.fail(path)
 };
 const request=async(url,init)=>{
  const {hostname,pathname}=new URL(url);
  if(hostname==='api.cloudflare.com')return internal(url,init);
  if(pathname==='/api/conexion')return Response.json({api:true,pages:true});
  if(pathname==='/api/studio/v1/me')return Response.json({}, {status:401});
  if(pathname.startsWith('/api/')||pathname==='/health')return worker.fetch(new Request(url),{ENVIRONMENT:'production'},{waitUntil(){}});
  if(pathname.startsWith('/admin/'))return new Response('');
  assert.equal(hostname,'bnergiv.com');reads++;
  assert.equal(new URL(url).searchParams.get('verify'),web);
  const asset=pathname.endsWith('/')?pathname+'index.html':pathname.includes('.')?pathname:pathname+'.html';
  const csp=readFileSync(join(root,'dist/_headers'),'utf8').split('\n').find(line=>line.includes('frame-ancestors'));
  return new Response(readFileSync(join(root,'dist',asset)),{headers:{'Content-Security-Policy':csp.slice(csp.indexOf(':')+1).trim()}})
 };
 const op={...services(cfg,'test',request),files,readOnly:true,log(){},ask:async()=>true,wait:async()=>{},readJournal:()=>null,
  save:(key,value)=>events.push(key),storage:async(active,create)=>{
   const ready=await checkStorage(cfg.account,'test',create,request);assert.ok(ready||(!active&&op.readOnly))
  },send:async stage=>{
   assert.ok(!op.readOnly);writes.push(stage);
   if(stage==='d1'){assert.ok(events.includes('bookmark')&&events.includes('recuperacion'));migrate(initial,43)}
   if(stage==='api')api='new-worker';
   if(stage==='web'){root=join(release,'web');web=cfg.candidate}
  }};
 assert.equal(await runRelease(cfg,op),'REVISION_CORRECTA_SIN_CAMBIOS');
 assert.deepEqual(writes,[]);
 op.readOnly=false;
 assert.equal(await runRelease(cfg,op),'PUBLICACION_COMPLETA_VERIFICADA');
 assert.equal(await runRelease(cfg,op),'YA_PUBLICADO_Y_VERIFICADO');
 assert.deepEqual(writes,managed?['web']:[...(i===2?[]:['r2']),'d1','api','web']);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.close();
 console.log('PASS',version.slice(0,7),initial,'→ 43',reads,'recursos verificados, revisión y reintento sin escrituras')
}
