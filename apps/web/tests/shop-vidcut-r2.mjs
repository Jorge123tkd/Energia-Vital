// Run the same handler against the local Workers runtime, never a real bucket.
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
const folder=mkdtempSync(join(tmpdir(),'vidcut-r2-'));
const script=readFileSync(new URL('../functions/api/vidcut/[[path]].js',import.meta.url),'utf8');
writeFileSync(join(folder,'wrangler.toml'),`name="vidcut-local-test"
main="worker.js"
compatibility_date="2024-11-01"
[[r2_buckets]]
binding="VIDCUT_PRIVATE"
bucket_name="vidcut-local-test"
`);
writeFileSync(join(folder,'worker.js'),script+`
export default {fetch(req,env){
 const request=new Request('https://bnergiv.com'+new URL(req.url).pathname,req);
 const auth={fetch:async()=>Response.json({user:{role:'operator',id:'test'}})};
 return onRequest({request,env:{VIDCUT_PRIVATE:env.VIDCUT_PRIVATE,ADMIN_SESSION_API:auth}})
}}`);
const cli=spawn(resolve('node_modules/.bin/wrangler'),['dev','--local','--ip','127.0.0.1','--port','8817'],{cwd:folder,detached:true,stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
const local='http://127.0.0.1:8817';
const origin='https://bnergiv.com',id=randomUUID();
async function hit(path,method='GET',body,base='new'){
 const binary=Buffer.isBuffer(body);
 const res=await fetch(local+'/api/vidcut/'+path,{method,
  headers:{Origin:origin,Authorization:'Bearer a.test.c','X-VidCut-Id':id,'X-VidCut-Version':base,'X-VidCut-Owner':'test','Content-Type':binary?'application/octet-stream':'application/json'},
  body:binary?body:JSON.stringify(body)});
 const data=binary||!res.headers.get('Content-Type')?.includes('json')?await res.text():await res.json();
 assert.ok(res.ok,path+' '+res.status+' '+JSON.stringify(data));return data
}
try{
 for(let i=0;i<100;i++){
  if(cli.exitCode!==null)throw Error('Wrangler local stopped');
  try{await fetch(local+'/ready');break}catch{await sleep(200)}
 }
 const buf=Buffer.from('Audio de prueba'),hash=createHash('sha256').update(buf).digest('hex'),name='Mi grabación';
 const plan={name,parts:[[hash,buf.length]]};
 assert.deepEqual((await hit('1/prepare','POST',plan)).missing,[hash]);
 await hit('1/'+hash,'PUT',buf);
 assert.deepEqual((await hit('1/prepare','POST',plan)).missing,[]);
 const {version}=await hit('1','POST',{type:'EV-VidCut-1',state:{name,library:['one']},refs:[{id:'one',kind:'audio',name:'a.wav',size:buf.length,blocks:[hash]}]});
 assert.equal((await hit('projects')).projects[0].name,name);
 assert.equal(await hit('1/'+hash,'GET',undefined,version),buf.toString());
 await hit('1','DELETE',undefined,version);
 assert.equal((await hit('projects')).projects.length,0);
 console.log('PASS workerd and local R2 with a private VidCut binding')
}finally{
 try{process.kill(-cli.pid,'SIGTERM')}catch{}
 await sleep(250);rmSync(folder,{recursive:true,force:true})
}
