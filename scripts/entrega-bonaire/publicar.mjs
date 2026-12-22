// Ejecutar solamente desde el paquete de publicación generado y verificado.
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,writeFileSync,mkdirSync,copyFileSync,lstatSync,readdirSync,rmSync,mkdtempSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir,tmpdir} from 'node:os';
const base=dirname(fileURLToPath(import.meta.url)),sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const pins=/*RELEASE_PINS*/null;
function must(ok,reason){if(!ok)throw Error(reason)}
function verifySource(){
 must(pins,'Usa la entrega verificada completa.');
 for(const [name,sum] of Object.entries(pins)){
  const file=join(base,name);
  must(lstatSync(file).isFile()&&sha(file)===sum,'Archivo faltante o alterado '+name)
 }
}
verifySource();
const {runRelease}=await import('./lib/control.mjs');
const {services}=await import('./lib/servicios.mjs');
const {existingWranglerToken}=await import('./lib/session.mjs');
const cfg=JSON.parse(readFileSync(join(base,'lib','release.json'),'utf8'));
const log=console.log,short=cfg.candidate.slice(0,7),modes=['--revisar','--publicar'];
export function verifyFolder(folder,kind){
 const manifest=join(folder,'manifest.json');
 must(lstatSync(manifest).isFile()&&sha(manifest)===cfg.manifests[kind],'Manifiesto incorrecto '+kind);
 const result=JSON.parse(readFileSync(manifest));
 must(result.candidate===cfg.candidate&&result.status==='PREPARED_NOT_PUBLISHED','Candidato incorrecto');
 const expected=new Set(Object.keys(result.files));
 function walk(dir,path=''){
  for(const e of readdirSync(dir,{withFileTypes:true})){
   const name=path+e.name,file=join(dir,e.name);
   must(!e.isSymbolicLink(),'Enlace no permitido');
   if(e.isDirectory()){walk(file,name+'/');continue}
   if(name==='manifest.json')continue;
   must(e.isFile()&&expected.has(name)&&sha(file)===result.files[name].sha256,'Archivo inesperado o alterado '+name);
   expected.delete(name)
  }
 }
 walk(folder);
 must(!expected.size,'Paquete incompleto '+kind)
}
function unpack(temp){
 for(const key of ['web','api']){
  const file=key+'.zip';
  copyFileSync(join(base,file),join(temp,file));
  must(sha(join(temp,file))===pins[file],'ZIP modificado')
 }
 const ps=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const code="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.IO.Compression.FileSystem;foreach($n in @('web','api')){$d=Join-Path $env:BONAIRE_TMP $n;[IO.Compression.ZipFile]::ExtractToDirectory(($d+'.zip'),$d)}";
 execFileSync(ps,['-NoProfile','-NonInteractive','-Command',code],{cwd:temp,env:{...process.env,BONAIRE_TMP:temp},stdio:'inherit',timeout:120000})
}
export function argsFor(stage){
 const common=['--config','wrangler.toml'];
 if(stage==='d1')return ['d1','migrations','apply','energia-vital-db','--remote',...common];
 if(stage==='api')return ['deploy','--no-bundle','--keep-vars','--tag',cfg.tag,'--message','Bonaire '+cfg.candidate,...common];
 if(stage==='web')return ['pages','deploy','dist','--project-name','energia-vital-web','--branch','main','--commit-hash',cfg.candidate];
 throw Error('Etapa no reconocida')
}
async function main(){
 const mode=process.argv[2],readOnly=mode==='--revisar';
 must(modes.includes(mode)&&process.argv.length===3,'Abre REVISAR.cmd o PUBLICAR-TODO.cmd.');
 must(process.platform==='win32'&&Number(process.versions.node.split('.')[0])>=20,'Se requiere Node.js 20 o posterior en Windows.');
 const cli=join(dirname(process.execPath),'node_modules','npm','bin','npx-cli.js');
 must(existsSync(cli),'No se encontró npm junto a Node.');
 const folder=join(homedir(),'Bonaire-Publicacion-'+short);
 mkdirSync(folder,{recursive:true});
 const lock=join(folder,'en-curso');
 must(!existsSync(lock),'Ya hay una ejecución o quedó interrumpida. Comprueba Cloudflare antes de abrir otra.');
 const temp=mkdtempSync(join(tmpdir(),'bonaire-'+short+'-'));
 let locked=false,attempt='';
 try{
  mkdirSync(lock);locked=true;
  log('Bonaire · bnergiv.com · '+short+' · '+(readOnly?'SOLO REVISIÓN':'PUBLICACIÓN COMPLETA'));
  log('Comprobando los paquetes de Pages, servidor comercial y migraciones…');
  unpack(temp);
  const files=()=>{
   verifySource();
   for(const kind of ['api','web'])verifyFolder(join(temp,kind),kind)
  };
  files();
  log('Archivos correctos. Comprobando la sesión, las versiones activas y la base comercial…');
  const token=existingWranglerToken();
  const remote=services(cfg,token);
  async function storage(active,provision){
   must(!provision||!readOnly,'La revisión no puede crear almacenamiento.');
   const {checkStorage}=await import('./lib/vidcut-private.mjs');
   const ready=await checkStorage(cfg.account,token,provision);
   must(ready||(!active&&readOnly),'Falta el contenedor privado de VidCut.');
   log(ready?'R2 de VidCut verificado sin dominios públicos.':'Falta el contenedor privado de VidCut. La revisión no lo crea.');
   if(active){
    const r=await fetch('https://bnergiv.com/api/vidcut/projects',{redirect:'error',signal:AbortSignal.timeout(25000)});
    must(r.status===401&&r.headers.get('cache-control')?.includes('no-store'),'No se confirmó la protección de VidCut.');
    await r.body?.cancel()
   }
  }
  const stageIds=['d1','api','web'];
  function previous(){
   const seen=stageIds.filter(k=>existsSync(join(folder,k+'-envio.json'))).at(-1);
   return seen?JSON.parse(readFileSync(join(folder,seen+'-envio.json'),'utf8')):null
  }
  function save(key,data){
   const name=key==='estado'?data.attempt+'-envio':key+'-'+Date.now();
   writeFileSync(join(folder,name+'.json'),JSON.stringify({...data,date:new Date().toISOString()},null,2),{flag:'wx',mode:0o600})
  }
  function send(stage){
   must(!readOnly&&stageIds.includes(stage),'Envío no admitido');
   const dir=stage==='web'?'web':'api',working=join(temp,stage+'-envio');
   // Use a separate, pristine tree for each Wrangler command.
   const src=join(temp,dir);
   const manifest=JSON.parse(readFileSync(join(src,'manifest.json')));
   for(const name of [...Object.keys(manifest.files),'manifest.json']){
    const dest=join(working,name);mkdirSync(dirname(dest),{recursive:true});copyFileSync(join(src,name),dest)
   }
   verifyFolder(working,dir);
   attempt=stage;
   const env={...process.env,CLOUDFLARE_ACCOUNT_ID:cfg.account,CLOUDFLARE_API_TOKEN:token,WRANGLER_SEND_METRICS:'false',CI:'true',CLOUDFLARE_ENV:undefined};
   const child=spawnSync(process.execPath,[cli,'--yes','wrangler@4.151.2',...argsFor(stage)],{cwd:working,env,stdio:['ignore','inherit','inherit'],timeout:600000});
   must(child.status===0&&!child.error,'Wrangler no confirmó la etapa '+stage)
  }
  const result=await runRelease(cfg,{...remote,storage,log,files,ask:async()=>mode==='--publicar',save,readJournal:previous,send,readOnly});
  log('[OK] '+result+' · '+short);
  if(!readOnly)log('Abre https://bnergiv.com/admin/ev-pro-studio y comprueba Gestión económica, Descargas y un expediente de prueba.');
 }catch(e){
  log('[DETENIDO] '+String(e.message).split('\n')[0].slice(0,260));
  if(attempt)log('Último envío iniciado: '+attempt+'. No repitas el envío. REVISAR.cmd comprueba el estado sin publicar.');
  else log('No se envió D1, Worker ni Pages en esta ejecución.'+(readOnly?'':' R2 puede haber quedado preparado.'));
  if(/auth|autentic|sesión|credencial|HTTP 40[13]/i.test(e.message))log('Para renovar el acceso en tu equipo usa npx --yes wrangler@4.151.2 login. No compartas credenciales.');
  process.exitCode=1
 }finally{
  if(locked)try{rmSync(lock,{recursive:true,force:true})}catch{}
  try{rmSync(temp,{recursive:true,force:true,maxRetries:3})}catch{log('No se pudo retirar la carpeta temporal de compilación.')}
  log('Registro local: '+folder)
 }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])main().catch(e=>{console.error('[DETENIDO] '+e.message);process.exitCode=1});
