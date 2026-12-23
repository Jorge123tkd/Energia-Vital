// Pages-only release. The optional VidCut package also provisions its dedicated private R2 bucket.
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,existsSync,writeFileSync,mkdirSync,copyFileSync,lstatSync,readdirSync,rmSync,mkdtempSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir,homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
const base=dirname(fileURLToPath(import.meta.url)),sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const pins=/*PINS*/null;
function check(ok,message){if(!ok)throw Error(message)}
export function verify(root,expected){
 const files=new Set(Object.keys(expected));
 function walk(dir,prefix=''){
  for(const item of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,item.name),name=prefix+item.name;
   if(item.isDirectory()){walk(path,name+'/');continue}
   check(item.isFile()&&files.has(name)&&sha(path)===expected[name],'Archivo inesperado o modificado '+name);
   files.delete(name)
  }
 }
 walk(root);check(!files.size,'Faltan archivos de la web')
}
export async function update(cfg,op){
 const before=await op.current();
 if(cfg.predecessors&&Object.hasOwn(cfg.predecessors,before.web)){
  cfg.previous=before.web;cfg.live=cfg.predecessors[before.web]
 }
 check(before.web===cfg.previous||before.web===cfg.candidate,'Hay otra versión activa en Cloudflare. Se conserva sin cambios.');
 const done=before.web===cfg.candidate;
 await op.probe(done);
 if(op.storage)await op.storage(done,!done&&!op.readOnly);
 const baseline=await op.current();
 check(before.id===baseline.id&&before.web===baseline.web,'La versión cambió durante la verificación.');
 if(done)return 'YA_PUBLICADO_Y_VERIFICADO';
 if(op.readOnly)return 'REVISION_CORRECTA_SIN_CAMBIOS';
 await op.send(before);
 for(let i=0;i<10;i++){
  try{
   const latest=await op.current();
   check(latest.web===cfg.candidate&&latest.id!==before.id,'Pendiente de propagación.');
   await op.probe(true);
   if(op.storage)await op.storage(true,false);
   const final=await op.current();
   check(final.id===latest.id&&final.web===latest.web,'El despliegue cambió durante la verificación.');
   op.save(final);return 'ACTUALIZACION_WEB_VERIFICADA'
  }catch(e){if(i===9)throw e;await (op.wait??sleep)(9000)}
 }
}
async function start(){
 check(pins&&process.platform==='win32'&&Number(process.versions.node.split('.')[0])>=20,'Usa el ZIP completo en Windows con Node.js 20 o posterior.');
 for(const [name,digest] of Object.entries(pins)){
  const f=join(base,name);check(lstatSync(f).isFile()&&sha(f)===digest,'Archivo incorrecto '+name)
 }
 const {existingWranglerToken}=await import('./lib/session.mjs');
 const {services,project}=await import('./lib/servicios.mjs');
 const {files,...cfg}=JSON.parse(readFileSync(join(base,'lib','release.json'),'utf8'));
 const command=process.argv[2],readOnly=command==='--revisar';
 check(process.argv.length===3&&(readOnly||command==='--actualizar'),'Usa los accesos .cmd incluidos.');
 console.log('Bonaire · '+(cfg.sitemap?'Sitemap':'VidCut y ProView')+' · '+(readOnly?'Solo revisión':'Actualizar la web en bnergiv.com'));
 const temp=mkdtempSync(join(tmpdir(),'bonaire-web-'));
 try{
  const zip=join(temp,'web.zip'),root=join(temp,'web');
  copyFileSync(join(base,'web.zip'),zip);check(sha(zip)===pins['web.zip'],'El ZIP cambió.');
  const ps=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  execFileSync(ps,['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:BONAIRE_ZIP,$env:BONAIRE_WEB)"],{cwd:temp,env:{...process.env,BONAIRE_ZIP:zip,BONAIRE_WEB:root},timeout:120000});
  verify(root,files);
  const token=existingWranglerToken(),remote=services(cfg,token);
  const folder=join(homedir(),'Bonaire-Web-'+cfg.candidate.slice(0,7));
  const current=async()=>{
   const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+cfg.account+'/pages/projects/'+project,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(25000)});
   check(r.ok,'Cloudflare HTTP '+r.status+'. Revisa la sesión de Wrangler.');
   const p=(await r.json()).result,d=p?.canonical_deployment;
   check(p?.name===project&&p.production_branch==='main'&&d?.id,'Proyecto o rama de producción inesperados.');
   return {id:d.id,web:d.deployment_trigger?.metadata?.commit_hash}
  };
  const storage=cfg.privateVidcut?async(active,provision)=>{
   const {checkStorage}=await import('./lib/vidcut-private.mjs');
   const ready=await checkStorage(cfg.account,token,provision);
   check(ready||(!active&&readOnly),'El contenedor de VidCut no está listo.');
   console.log(ready?'R2 de VidCut verificado sin dominios públicos.':'Falta crear el contenedor privado de VidCut. La revisión no hace cambios.');
   if(active){
    const r=await fetch('https://bnergiv.com/api/vidcut/projects',{redirect:'error',signal:AbortSignal.timeout(25000)});
    check(r.status===401&&r.headers.get('cache-control')?.includes('no-store'),'La ruta privada de VidCut no respondió como se esperaba.')
   }
  }:null;
  const probe=async active=>{
   console.log('Verificando los recursos de '+(active?cfg.candidate:cfg.previous).slice(0,7)+' en bnergiv.com…');
   await remote.verifyPublic(active);
   if(cfg.sitemap){
    const {checkSitemap}=await import('./lib/verificar-sitemap.mjs');
    const count=await checkSitemap(active);
    console.log(active?'Sitemap y robots.txt comprobados. Enlaces públicos: '+count:'Listas públicas accesibles. Enlaces previstos: '+count)
   }
  };
  const save=final=>writeFileSync(join(folder,'verificado.json'),JSON.stringify(final));
  const send=before=>{
   const cli=join(dirname(process.execPath),'node_modules','npm','bin','npx-cli.js');
   check(existsSync(cli),'Falta npm junto a Node.js.');
   verify(root,files);
   mkdirSync(folder,{recursive:true});
   const record=join(folder,'envio.json');
   check(!existsSync(record),'Ya se intentó esta actualización. Comprueba Pages antes de cualquier otro envío.');
   writeFileSync(record,JSON.stringify({before,candidate:cfg.candidate,started:new Date().toISOString()}),{flag:'wx'});
   console.log('Publicando solo Pages en '+project+' · main.');
   const run=spawnSync(process.execPath,[cli,'--yes','wrangler@4.151.2','pages','deploy','dist','--project-name',project,'--branch','main','--commit-hash',cfg.candidate],{cwd:root,env:{...process.env,CLOUDFLARE_ACCOUNT_ID:cfg.account,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false',CI:'true',CLOUDFLARE_ENV:undefined},stdio:['ignore','inherit','inherit'],timeout:600000});
   check(!run.error&&run.status===0,'Wrangler no confirmó Pages. No repitas el envío.')
  };
  const result=await update(cfg,{current,probe,readOnly,send,save,storage});
  console.log('[OK] '+result);
  if(cfg.sitemap&&result!=='REVISION_CORRECTA_SIN_CAMBIOS'){
   console.log('URL para Google Search Console');
   console.log('https://bnergiv.com/sitemap.xml')
  }
 }finally{try{rmSync(temp,{recursive:true,force:true,maxRetries:2})}catch{console.log('No se retiró la carpeta temporal.')}}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])start().catch(e=>{
 console.log('[DETENIDO] '+e.message.split('\n')[0].slice(0,240));
 console.log('Conserva el registro. REVISAR.cmd permite comprobar el dominio sin enviar cambios.');process.exitCode=1
});
