import {spawnSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {parseWranglerToken,validBearer} from './wrangler-auth.mjs';
const must=(v,m)=>{if(!v)throw Error(m)};
export function existingWranglerToken(){
 const configured=process.env.CLOUDFLARE_API_TOKEN?.trim();
 if(configured){must(validBearer(configured),'Token configurado inválido');return configured;}
 const cli=join(dirname(process.execPath),'node_modules','npm','bin','npx-cli.js');
 const r=spawnSync(process.execPath,[cli,'--yes','wrangler@4.151.2','auth','token','--json'],{encoding:'utf8',timeout:90000,windowsHide:true,env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
 must(r.status===0&&!r.error,'Autenticación Wrangler no disponible');
 return parseWranglerToken(r.stdout);
}
