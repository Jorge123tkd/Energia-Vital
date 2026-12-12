// Navigation identifiers only. The URL never authorizes an API call.
const main=new Set(['home','companies','projects','library','tools','templates','backups','settings']);
const sub=new Set(['overview','survey','loads','simulation','engineering','materials','originals','visuals','docs','schedule','budget','versions','export','projectBackup']);
const business=new Set(['catalog','team','inventory','finance','backup','publication','contracts','residential']);
const scoped=new Set(['contracts','residential']);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function engineeringHash(value){
 if(typeof value!=='string'||value.length>600||!value.startsWith('#/'))return null;
 const p=value.slice(2).split('/');
 if(p.length===1&&main.has(p[0]))return value;
 if(p.length===2&&p[0]==='empresas'&&id(p[1]))return value;
 if(p.length===4&&p[0]==='proyectos'&&id(p[1])&&id(p[2])&&sub.has(p[3]))return value;
 return null;
}
export function parseStudioRoute(hash){
 if(typeof hash!=='string'||hash.length>800)return null;
 if(hash==='#/directorio')return {kind:'directory'};
 if(hash.startsWith('#/ingenieria/')){const route=engineeringHash('#/'+hash.slice('#/ingenieria/'.length));return route?{kind:'engineering',route}:null}
 if(hash.startsWith('#/comercial/')){
  const p=hash.slice('#/comercial/'.length).split('/');
  if(!business.has(p[0]))return null;
  if(scoped.has(p[0]))return p.length===2&&id(p[1])&&p[1].length<=100?{kind:'business',section:p[0],project:p[1]}:null;
  return p.length===1?{kind:'business',section:p[0],project:''}:null;
 }
 return null;
}
export function studioHash(route){
 if(route?.kind==='directory')return '#/directorio';
 if(route?.kind==='engineering'&&engineeringHash(route.route))return '#/ingenieria/'+route.route.slice(2);
 if(route?.kind==='business'&&business.has(route.section)){
  const h='#/comercial/'+route.section+(scoped.has(route.section)?'/'+route.project:'');return parseStudioRoute(h)?h:null;
 }
 return null;
}
