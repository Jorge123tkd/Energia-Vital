import type {Env} from './types';
const id=(v:string|null):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const rev=(v:string|null):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:.-]{1,160}$/.test(v);
type Failure={ok:false;status:400|403|409|503;error:string};
type Success={ok:true;mode:'legacy'|'v2';registered?:boolean;projectId?:string;dossier?:string;generation?:string;revision?:string};
const fail=(status:Failure['status'],error:string):Failure=>({ok:false,status,error});
// Never accept a browser-provided proof; only the authenticated service binding can attest.
export async function verifyStudioCommercialProject(env:Pick<Env,'STUDIO_API'|'STUDIO_COMMERCIAL_V2_ENABLED'>,request:Request,project:string,actor:string,requireV2=false,reserve=false):Promise<Failure|Success>{
 const q=new URL(request.url).searchParams,scoped=q.size!==0;
 if(!id(project)||!actor||requireV2&&!scoped)return fail(400,'Contexto comercial inválido');
 if(!scoped&&env.STUDIO_COMMERCIAL_V2_ENABLED==='true')return fail(409,'Se requiere la revisión comercial V2 del proyecto');
 const dossier=q.get('dossier'),generation=q.get('generation'),revision=q.get('revision');
 if(scoped&&(q.size!==3||!id(dossier)||!id(generation)||!rev(revision)||['dossier','generation','revision'].some(k=>q.getAll(k).length!==1)))return fail(400,'Contexto comercial V2 inválido');
 if(scoped&&env.STUDIO_COMMERCIAL_V2_ENABLED!=='true')return fail(403,'Operaciones comerciales V2 no habilitadas');
 if(!env.STUDIO_API)return fail(503,'Verificación de Studio no configurada');
 const route=scoped?'/v2/engineering/dossiers/'+dossier+'/projects/'+project+'?'+new URLSearchParams({generation:generation!,view:reserve?'commercial-reserve':'commercial-proof',revision:revision!}):'/v1/projects/'+project+'/warehouse-link-proof';
 try{
  const response=await env.STUDIO_API.fetch(new Request('https://studio.internal'+route,{headers:{Authorization:request.headers.get('authorization')||'',Accept:'application/json'},redirect:'manual',method:scoped&&reserve?'POST':'GET'}));
  if([401,403,404].includes(response.status))return fail(403,'Proyecto no autorizado');
  if(response.status===409)return fail(409,'Proyecto o revisión desactualizada');
  if(!response.ok)return fail(503,'Studio no pudo verificar el proyecto');
  const p=await response.json() as {actor?:string;purpose?:string;scope?:string;dossier?:string;generation?:string;revision?:string;registered?:boolean;project?:{id?:string;name?:string}};
  if(p?.actor!==actor||p?.project?.id!==project)return fail(503,'Verificación incompatible');
  if(scoped){
   if(p.purpose!==(reserve?'studio-commercial-reservation-v2':'studio-commercial-v2')||p.scope!=='@company'||p.dossier!==dossier||p.generation!==generation||p.revision!==revision||typeof p.registered!=='boolean'||reserve&&p.registered!==true||typeof p.project.name!=='string'||!p.project.name.trim())return fail(503,'Verificación V2 incompatible');
  }else if(p.purpose!=='warehouse-link-v1')return fail(503,'Verificación incompatible');
  return scoped?{ok:true,mode:'v2',registered:p.registered,projectId:project,dossier:dossier!,generation:generation!,revision:revision!}:{ok:true,mode:'legacy'};
 }catch{return fail(503,'Studio no pudo verificar el proyecto')}
}

// Scoped draft operations are deliberately separate from initial customer linkage.
// Unlinked legacy requests retain their workflow; a linked request cannot remove the scope during the V2 transition.
export async function verifyStudioCommercialDraft(env:Env,request:Request,actor:string,target:{requestId:string}|{quoteId:string},allowInternal:boolean):Promise<Failure|Success>{
 const u=new URL(request.url),q=u.searchParams;
 if(!q.size){
  // Once the V2 commercial transition starts, removing query parameters must
  // not reopen the legacy mutation path for a Studio-linked request.
  if([env.STUDIO_COMMERCIAL_V2_ENABLED,env.STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED,env.STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED].includes('true')){
   const sql='requestId' in target?
    'SELECT project_id FROM warehouse_project_links WHERE request_id=?':
    'SELECT l.project_id FROM warehouse_project_links l JOIN commercial_quote_versions v ON v.request_id=l.request_id WHERE v.id=?';
   try{
    const linked=await env.DB.prepare(sql).bind('requestId' in target?target.requestId:target.quoteId).first();
    if(linked)return fail(409,'La solicitud pertenece a Studio. Abre el proyecto y confirma su revisión V2.');
   }catch{return fail(503,'No se pudo verificar la vinculación comercial')}
  }
  // Disabling the feature flags must not reopen legacy mutations on a
  // document already bound to an immutable technical revision.
  try{
   const sql='requestId' in target?
    'SELECT b.quote_id FROM studio_quote_revision_bindings b JOIN commercial_quote_versions v ON v.id=b.quote_id WHERE v.request_id=? LIMIT 1':
    'SELECT quote_id FROM studio_quote_revision_bindings WHERE quote_id=?';
   const bound=await env.DB.prepare(sql).bind('requestId' in target?target.requestId:target.quoteId).first();
   if(bound)return fail(409,'Existe un presupuesto vinculado a una revisión técnica de Studio. Reactiva la verificación V2 antes de modificar documentos.');
  }catch{return fail(503,'No se pudo comprobar si existe una revisión técnica vinculada')}
  return {ok:true,mode:'legacy'};
 }
 if(!allowInternal&&env.STUDIO_COMMERCIAL_V2_DELIVERY_ENABLED!=='true')return fail(403,'Entrega, aceptación y firma V2 no habilitadas');
 const project=q.get('project');
 if(q.size!==4||q.getAll('project').length!==1||!id(project))return fail(400,'Proyecto comercial V2 inválido');
 if(env.STUDIO_COMMERCIAL_V2_DRAFTS_ENABLED!=='true')return fail(403,'Edición comercial V2 no habilitada');
 const authorized=()=>env.DB.prepare("SELECT id FROM admin_users WHERE id=? AND role='admin' AND is_active=1").bind(actor).first();
 try{
  if(!await authorized())return fail(403,'Solo administrador');
  q.delete('project');
  const proof=await verifyStudioCommercialProject(env,new Request(u.toString(),{headers:request.headers}),project,actor,true);
  if(!proof.ok)return proof;
  if(proof.registered!==true)return fail(409,'La vinculación no está protegida en Studio. Confirma su registro antes de modificar documentos.');
  const sql='requestId' in target?
   "SELECT l.request_id FROM warehouse_project_links l JOIN requests r ON r.id=l.request_id WHERE l.project_id=? AND l.request_id=? AND r.status NOT IN ('cancelled','completed')":
   "SELECT l.request_id FROM warehouse_project_links l JOIN commercial_quote_versions v ON v.request_id=l.request_id JOIN requests r ON r.id=l.request_id WHERE l.project_id=? AND v.id=? AND r.status NOT IN ('cancelled','completed')";
  const linked=await env.DB.prepare(sql).bind(project,'requestId' in target?target.requestId:target.quoteId).first();
  // Studio is a separate service: the Bonaire role can be revoked while awaiting proof.
  if(!await authorized())return fail(403,'Permiso retirado');
  return linked?proof:fail(409,'Presupuesto o solicitud fuera del proyecto activo');
 }catch{return fail(503,'No se pudo verificar la autorización comercial del proyecto')}
}

export async function verifyStudioQuoteRevisionBinding(env:Pick<Env,'DB'>,quoteId:string,proof:Success):Promise<Failure|null>{
 if(proof.mode!=='v2'){
  // Defence in depth for callers that use the binding guard independently.
  try{
   const bound=await env.DB.prepare('SELECT quote_id FROM studio_quote_revision_bindings WHERE quote_id=?').bind(quoteId).first();
   return bound?fail(409,'El presupuesto requiere verificación de la revisión técnica V2'):null;
  }catch{return fail(503,'No se pudo comprobar la revisión técnica vinculada al presupuesto')}
 }
 if(!id(quoteId)||!proof.projectId||!proof.dossier||!proof.generation||!proof.revision)return fail(503,'Contexto de revisión técnica incompleto');
 try{
  const binding=await env.DB.prepare('SELECT project_id,dossier_id,generation,revision FROM studio_quote_revision_bindings WHERE quote_id=?').bind(quoteId).first<{project_id:string;dossier_id:string;generation:string;revision:string}>();
  if(!binding||binding.project_id!==proof.projectId||binding.dossier_id!==proof.dossier||binding.generation!==proof.generation||binding.revision!==proof.revision)return fail(409,'El presupuesto pertenece a otra revisión técnica. Actualiza el borrador y vuelve a solicitar su aprobación.');
  return null;
 }catch{return fail(503,'No se pudo comprobar la revisión técnica vinculada al presupuesto')}
}
