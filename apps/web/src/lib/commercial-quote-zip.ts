// Uses the same uncompressed UTF-8 ZIP format as the original engineering renderer.
// Only two controlled files are written. No internal quote object is serialized.
import {api,apiRequest,desktopStudioBridge} from './api';
import {commercialQuoteHtml} from './commercial-quote-print';
import {zipCommercialFiles} from './quote-zip-format.js';
export async function downloadApprovedQuoteZip(token:string,requestId:string,quoteId:string,qa?:{verify:()=>Promise<void>}){
 const headers={Authorization:'Bearer '+token};
 const [fresh,detail]=await Promise.all([api.quoteVersions(token,requestId),apiRequest('/api/quotes/contracts/'+encodeURIComponent(quoteId)+'?contract_models=1',{headers})]);
 const q=fresh.versions?.find((v:any)=>v.id===quoteId),verified=detail?.quote;
 if(!q||q.request_id!==requestId||q.status!=='approved_internal'||verified?.id!==quoteId||verified?.request_id!==requestId||verified?.status!=='approved_internal'||q.version_no!==verified?.version_no||q.total_cents!==verified?.total_cents||JSON.stringify(q.items)!==JSON.stringify(verified?.items))throw Error('El presupuesto cambió o ya no está aprobado. Actualiza antes de exportar.');
 const decision=(v:any)=>typeof v==='string'?v:v?.decision||null;
 if(decision(q.customer_decision)&&decision(q.customer_decision)!=='accept'||decision(verified.customer_decision)&&decision(verified.customer_decision)!=='accept')throw Error('El cliente rechazó o solicitó cambios. Prepara una nueva versión.');
 if(decision(q.customer_decision)!==decision(verified.customer_decision))throw Error('La decisión del cliente cambió. Actualiza el presupuesto.');
 if(typeof detail.today!=='string'||(!q.valid_until||q.valid_until<detail.today)&&decision(q.customer_decision)!=='accept')throw Error('El presupuesto no está vigente. Corrige la vigencia en una nueva versión.');
 if(!q.customer_decision&&fresh.versions?.find((v:any)=>v.status==='approved_internal')?.id!==quoteId)throw Error('Selecciona el presupuesto aprobado vigente más reciente.');
 if(!window.confirm(qa?'¿Descargar ZIP de prueba QA? No está autorizado para entregar, firmar ni publicar.':'¿Has revisado las partidas, precios, condiciones y destinatario de esta revisión? Se descargará un ZIP; no se enviará ni se registrará una firma.'))return false;
 if(qa)await qa.verify();
 const blob=zipCommercialFiles({'index.html':'<!doctype html><html lang="es"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>Presupuesto comercial Bonaire</title><style>body{font:16px system-ui;margin:32px;color:#154d48}a{color:#154d48}</style><h1>Presupuesto comercial · Energía Vital</h1><p>'+ (qa?'QA · COPIA DE PRUEBA · NO AUTORIZADA PARA ENTREGA.':'Documento aprobado para entrega. No acredita aceptación, firma ni pago.') +'</p><p><a href="presupuesto.html">Abrir presupuesto aprobado</a></p></html>','presupuesto.html':qa?commercialQuoteHtml(q,false).replace('BORRADOR INTERNO — NO ES UNA OFERTA EMITIDA','QA · COPIA DE PRUEBA · NO AUTORIZADA PARA ENTREGA'):commercialQuoteHtml(q,true)});
 const name=(qa?'QA-PRIVADO-':'')+'Bonaire-presupuesto-'+quoteId.replace(/[^A-Za-z0-9_-]/g,'').slice(0,80)+'-R'+q.version_no+'.zip',native=desktopStudioBridge();
 if(native){if(!native.saveFile)throw Error('Actualiza EV Pro Studio para guardar archivos.');const result=await native.saveFile(name,new Uint8Array(await blob.arrayBuffer()));return result?.state!=='cancelled'}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return true;
}
