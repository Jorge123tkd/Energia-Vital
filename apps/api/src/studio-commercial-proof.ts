import type {Env} from './types';
const id=(v:string|null):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const rev=(v:string|null):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(v);
type Failure={ok:false;status:400|403|409|503;error:string};
type Success={ok:true;mode:'legacy'|'v2'};
const fail=(status:Failure['status'],error:string):Failure=>({ok:false,status,error});
// Never accept a browser-provided proof; only the authenticated service binding can attest.
export async function verifyStudioCommercialProject(env:Pick<Env,'STUDIO_API'|'STUDIO_COMMERCIAL_V2_ENABLED'>,request:Request,project:string,actor:string,requireV2=false):Promise<Failure|Success>{
 const q=new URL(request.url).searchParams,scoped=q.size!==0;
 if(!id(project)||!actor||requireV2&&!scoped)return fail(400,'Contexto comercial inválido');
 const dossier=q.get('dossier'),generation=q.get('generation'),revision=q.get('revision');
 if(scoped&&(q.size!==3||!id(dossier)||!id(generation)||!rev(revision)||['dossier','generation','revision'].some(k=>q.getAll(k).length!==1)))return fail(400,'Contexto comercial V2 inválido');
 if(scoped&&env.STUDIO_COMMERCIAL_V2_ENABLED!=='true')return fail(403,'Operaciones comerciales V2 no habilitadas');
 if(!env.STUDIO_API)return fail(503,'Verificación de Studio no configurada');
 const route=scoped?'/v2/engineering/dossiers/'+dossier+'/projects/'+project+'?'+new URLSearchParams({generation:generation!,view:'commercial-proof',revision:revision!}):'/v1/projects/'+project+'/warehouse-link-proof';
 try{
  const response=await env.STUDIO_API.fetch(new Request('https://studio.internal'+route,{headers:{Authorization:request.headers.get('authorization')||'',Accept:'application/json'},redirect:'manual'}));
  if([401,403,404].includes(response.status))return fail(403,'Proyecto no autorizado');
  if(response.status===409)return fail(409,'Proyecto o revisión desactualizada');
  if(!response.ok)return fail(503,'Studio no pudo verificar el proyecto');
  const p=await response.json() as {actor?:string;purpose?:string;scope?:string;dossier?:string;generation?:string;revision?:string;project?:{id?:string;name?:string}};
  if(p?.actor!==actor||p?.project?.id!==project)return fail(503,'Verificación incompatible');
  if(scoped){
   if(p.purpose!=='studio-commercial-v2'||p.scope!=='@company'||p.dossier!==dossier||p.generation!==generation||p.revision!==revision||typeof p.project.name!=='string'||!p.project.name.trim())return fail(503,'Verificación V2 incompatible');
  }else if(p.purpose!=='warehouse-link-v1')return fail(503,'Verificación incompatible');
  return {ok:true,mode:scoped?'v2':'legacy'};
 }catch{return fail(503,'Studio no pudo verificar el proyecto')}
}
