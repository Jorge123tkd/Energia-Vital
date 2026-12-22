// Alta inicial, sin rotación ni despliegue. Nunca muestra el valor del secreto.
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const api=resolve(root,'apps/api'),config=resolve(api,'wrangler.toml');
const name='BONAIRE_PAYMENT_MASTER',worker='energia-vital-api',db='energia-vital-db';
function wrangler(args,input){
 const cli=['node_modules','apps/api/node_modules'].map(x=>resolve(root,x,'wrangler/bin/wrangler.js')).find(p=>existsSync(p));
 if(!cli)throw Error('Instala primero las dependencias de este repositorio con npm ci.');
 const result=spawnSync(process.execPath,[cli,...args,'--config',config],{cwd:api,encoding:'utf8',input:input??'',timeout:90000,windowsHide:true,env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_LOG:'error',CI:'true'}});
 if(result.status!==0)throw Error(input?'Resultado de alta no confirmado. Comprueba las versiones en Cloudflare antes de repetir.':'No se pudo verificar la cuenta, el Worker o D1. Comprueba wrangler whoami y los permisos.');
 if(!input){try{return JSON.parse(result.stdout)}catch{throw Error('Respuesta de Cloudflare no verificable. Operación detenida.')}}
}
export function prepare(mode,run=wrangler){
 if(!['--comprobar','--preparar'].includes(mode))throw Error('Usa --comprobar para consultar sin escribir o --preparar para el alta inicial sin desplegar.');
 const cfg=readFileSync(config,'utf8');
 if(!/^name\s*=\s*"energia-vital-api"\s*$/m.test(cfg)||!/^database_name\s*=\s*"energia-vital-db"\s*$/m.test(cfg)||!/^ENVIRONMENT\s*=\s*"production"\s*$/m.test(cfg))throw Error('El destino no coincide con el Worker y D1 de Bonaire.');
 const secrets=run(['secret','list','--name',worker,'--format','json']);
 if(!Array.isArray(secrets)||secrets.some(row=>typeof row?.name!=='string'))throw Error('No se pudieron comprobar los secretos.');
 if(secrets.some(row=>row.name===name))throw Error('Ya existe la clave. No se reemplaza.');
 const result=run(['d1','execute',db,'--remote','--json','--command','SELECT COUNT(*) AS guardadas FROM shop_connections WHERE encrypted IS NOT NULL']);
 if(!Array.isArray(result)||result.length!==1||result[0]?.success!==true||result[0]?.results?.[0]?.guardadas!==0)throw Error('Hay credenciales cifradas o no se puede verificar su estado. No se genera una clave nueva.');
 if(mode==='--comprobar')return 'Comprobación favorable. Antes del alta revisa versiones pendientes y la cuenta activa en Cloudflare.';
 run(['versions','secret','put',name,'--name',worker],randomBytes(32).toString('base64')+'\n');
 return 'Se preparó una versión del Worker. Revisa su código y configuración en Cloudflare antes de desplegarla. No se han habilitado cobros.'
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{console.log(prepare(process.argv[2]))}catch(e){console.error(e.message);process.exitCode=1}
}
