// Run the same handler against the local Workers runtime, never a real bucket.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url);
const {Miniflare}=createRequire(require.resolve('wrangler'))('miniflare');
const script=readFileSync(new URL('../functions/api/vidcut/[[path]].js',import.meta.url),'utf8');
const mf=new Miniflare({workers:[{name:'test-vidcut',modules:true,script:script+'\nexport default {fetch(request,env){return onRequest({request,env})}}',
 compatibilityDate:'2024-11-01',r2Buckets:['VIDCUT_PRIVATE'],
 serviceBindings:{ADMIN_SESSION_API:async()=>Response.json({user:{role:'operator',id:'test'}})}}]});
const origin='https://bnergiv.com',id=randomUUID();
async function hit(path,method='GET',body,base='new'){
 const binary=Buffer.isBuffer(body);
 const res=await mf.dispatchFetch(origin+'/api/vidcut/'+path,{method,
  headers:{Origin:origin,Authorization:'Bearer a.test.c','X-VidCut-Id':id,'X-VidCut-Version':base,'X-VidCut-Owner':'test','Content-Type':binary?'application/octet-stream':'application/json'},
  body:binary?body:JSON.stringify(body)});
 const data=binary||!res.headers.get('Content-Type')?.includes('json')?await res.text():await res.json();
 assert.ok(res.ok,path+' '+res.status+' '+JSON.stringify(data));return data
}
try{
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
}finally{await mf.dispose()}
