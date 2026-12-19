<script lang="ts">
 import {askEditor as askStudioDialog} from '../lib/proview/dialog.js';
 const askStudio=(text:string)=>askStudioDialog(text,{titleText:'Bonaire · Confirmación',accept:'Confirmar'});
 import {onMount,untrack} from 'svelte';
 import {createCatalogSession,type CatalogKind,type CatalogState,type CatalogRow} from '../lib/studio-v2-catalog.js';
 let {generation,request,onClose,production=false,initialKind='library',navigationLocked=$bindable(false)}:{generation:string;request:(path:string,method?:string,payload?:unknown)=>Promise<any>;onClose:()=>void;production?:boolean;initialKind?:CatalogKind;navigationLocked?:boolean}=$props();
 let active=true;
 const session=createCatalogSession({generation:untrack(()=>generation),request:(path,options)=>{
  if(!active)throw Error('Sesión de catálogo cerrada');
  return request('/api/studio'+path,options.method,options.body===undefined?undefined:JSON.parse(options.body));
 }});
 let view=$state.raw<CatalogState>(session.inspect()),busy=$state(false),error=$state(''),notice=$state(''),denied=$state(false);
 let kind=$state<CatalogKind>(untrack(()=>initialKind)),query=$state(''),offset=$state(0),editing=$state(''),name=$state(''),family=$state(''),unit=$state('ud'),mode=$state<'create'|'update'|null>(null);
 let rows=$derived((view.value?.[kind]||[]).filter(r=>r.proviewFormat!=='ev-proview-shared-v1'&&[r.name,r.family,r.brand,r.model,r.type].map(v=>typeof v==='string'?v:'').join(' ').toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'))));
 function displayField(value:unknown,fallback=''){return typeof value==='string'&&value.trim()?value:fallback}
 let visible=$derived(rows.slice(offset,offset+25));
 let locked=$derived(busy||view.blocked||!!view.pendingOperation||denied||!view.value);
 $effect(()=>{navigationLocked=busy||!!mode||view.dirty||!!view.pendingOperation});
 function report(e:unknown){if(!active)return;const err=e as Error&{status?:number;code?:number};if([401,403].includes(err.status||err.code||0)){denied=true;session.close();mode=null;name='';family='';query='';notice='';}error=err.message||'Operación no confirmada';view=session.inspect()}
 async function load(){if(busy||denied||view.dirty||view.pendingOperation)return;busy=true;error='';notice='';try{view=await session.load();offset=0}catch(e){report(e)}finally{if(active)busy=false}}
 function select(next:CatalogKind){if(busy||mode)return;kind=next;query='';offset=0}
 function start(row?:CatalogRow){if(locked||row?.proviewFormat==='ev-proview-shared-v1')return;mode=row?'update':'create';editing=row?.id||'';name=String(row?.name||'');family=String(row?.family||'');unit=String(row?.unit||'ud');error=''}
 function apply(){if(locked||!mode||!name.trim()||name.trim().length>180)return;try{
  const previous=mode==='update'?view.value?.[kind].find(r=>r.id===editing):null;
  if(mode==='update'&&!previous)throw Error('Referencia no disponible');
  const row:CatalogRow={...(previous||{id:crypto.randomUUID()}),name:name.trim()};
  if(kind==='library'&&!previous)Object.assign(row,{family:family.trim()||'Otros',unit:unit.trim()||'ud',verified:false});
  if(kind==='templates'&&!previous)Object.assign(row,{type:'Personalizado',modules:['Fotovoltaica'],criteria:{}});
  view=session.edit(kind,mode,row);mode=null;notice='Cambios pendientes. Pulsa Guardar catálogo.';error='';offset=0;
 }catch(e){report(e)}}
 async function remove(row:CatalogRow){if(row.proviewFormat==='ev-proview-shared-v1'||locked||mode||!await askStudio('¿Eliminar '+String(row.name||row.id)+' del catálogo? No modifica los proyectos existentes.'))return;try{view=session.edit(kind,'delete',row.id);offset=Math.min(offset,Math.max(0,Math.floor((rows.length-2)/25)*25));notice='Eliminación pendiente de guardar.';error=''}catch(e){report(e)}}
 async function save(){if(busy||mode||denied||view.blocked||!view.dirty)return;busy=true;error='';notice='';try{if(!session.prepare())return;view=session.inspect();view=await session.send();notice='Catálogo guardado correctamente.'}catch(e){report(e)}finally{if(active)busy=false}}
 function backup(){if(busy||denied||!view.dirty)return;const url=URL.createObjectURL(new Blob([JSON.stringify({generation,revision:view.revision,value:view.value,pendingOperation:view.pendingOperation},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='catalogo-v2-borrador-privado.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 function close(){if(busy||mode||view.dirty||view.pendingOperation)return;onClose()}
 async function discard(){if(busy||mode||denied||!await askStudio('¿Descartar los cambios locales del catálogo? Si hubo un envío sin confirmar, consulta la revisión del servidor al volver a abrir.'))return;onClose()}
 onMount(()=>{const guard=(e:BeforeUnloadEvent)=>{if(view.dirty||view.pendingOperation||mode||busy){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',guard);void load();return()=>{active=false;session.close();window.removeEventListener('beforeunload',guard)}});
</script>
<section class="bg-white border rounded-xl p-4 space-y-4" class:ev-v2-catalog={production} aria-label={production?"Biblioteca técnica y plantillas":"Catálogo selectivo QA"}>
 <div class="flex flex-wrap items-center justify-between gap-2 ev-v2-catalog-heading"><div><h2 class="font-bold text-lg">{production?'Biblioteca técnica y plantillas':'Biblioteca y plantillas V2'}</h2><p class="text-sm">{production?'Gestiona referencias y nombres sin cargar expedientes. Las fichas completas se conservan.':'QA · edición de referencias y nombres sin cargar expedientes. Las fichas completas se conservan; la edición técnica integral todavía no está conectada.'}</p></div><button data-bn-action="back" type="button" class="border rounded-lg px-3 py-2" disabled={busy||!!mode||view.dirty||!!view.pendingOperation} onclick={close}>Cerrar catálogo</button></div>
 {#if error}<p role="alert" class="bg-amber-50 rounded p-3 break-words">{error}</p>{/if}
 {#if notice}<p role="status" class="bg-teal-50 rounded p-3">{notice}</p>{/if}
 {#if denied}<p>Acceso retirado. Vuelve a autenticarte.</p>{:else}
 <div class="flex flex-wrap gap-2 ev-v2-catalog-tabs"><button type="button" class="border rounded px-3 py-2" aria-pressed={kind==='library'} disabled={busy||!!mode} onclick={()=>select('library')}>Materiales y equipos</button><button type="button" class="border rounded px-3 py-2" aria-pressed={kind==='templates'} disabled={busy||!!mode} onclick={()=>select('templates')}>Plantillas</button><button type="button" class="border rounded px-3 py-2" disabled={busy||!!mode||view.dirty||!!view.pendingOperation} onclick={load}>Actualizar catálogo</button></div>
 {#if view.value}
 <div class="flex flex-wrap gap-2 items-center ev-v2-catalog-toolbar"><input placeholder="Buscar por nombre, familia, marca o modelo" aria-label="Buscar referencia del catálogo" class="border rounded p-2 flex-1 min-w-0" value={query} oninput={e=>{query=e.currentTarget.value;offset=0}}/><button type="button" class="bg-teal-800 text-white rounded px-3 py-2" disabled={locked||!!mode} onclick={()=>start()}>Nueva referencia</button></div>
 {#if mode}<form class="border rounded-lg p-3 space-y-2 ev-v2-catalog-form" onsubmit={e=>{e.preventDefault();apply()}}><h3 class="font-semibold">{mode==='create'?'Crear referencia':'Editar nombre de referencia'}</h3><label class="block">Nombre<input class="block w-full border rounded p-2" aria-label="Nombre de referencia" bind:value={name} maxlength="180" required/></label>{#if mode==='create'&&kind==='library'}<label class="block">Familia<input class="block w-full border rounded p-2" bind:value={family}/></label><label class="block">Unidad<input class="block w-full border rounded p-2" bind:value={unit}/></label>{/if}<div class="flex flex-wrap gap-2"><button type="submit" class="bg-teal-800 text-white rounded px-3 py-2" disabled={locked}>Aplicar referencia</button><button type="button" class="border rounded px-3 py-2" onclick={()=>mode=null}>Cancelar</button></div></form>{/if}
 <p class="text-sm ev-v2-catalog-count">{rows.length} referencias · página {Math.floor(offset/25)+1} de {Math.max(1,Math.ceil(rows.length/25))}<small>Revisión {view.revision}</small></p>
 <div class:ev-v2-catalog-grid={production}>
 {#each visible as row (row.id)}<div class="flex flex-wrap items-center justify-between gap-2 border-t py-2" class:ev-original-record={production}>{#if production}<span class="ev-original-glyph" aria-hidden="true">{kind==='library'?'▥':'▧'}</span>{/if}<span class="break-words min-w-0 ev-v2-reference-title">{row.name||row.id}</span>{#if production}{#if kind==='library'}<span class="ev-original-chip">{displayField(row.family,'Otros')}</span><p class="ev-original-detail">{displayField(row.brand,'Marca por confirmar')} · {displayField(row.model,'Modelo por confirmar')}</p><p class="ev-original-detail">{displayField(row.unit,'ud')} · {row.verified===true?'Verificada':'Por validar'}</p>{:else}<span class="ev-original-chip">{displayField(row.type,'Personalizada')}</span><p class="ev-original-detail">{Array.isArray(row.modules)?row.modules.filter(m=>typeof m==='string').join(' · '):'Plantilla de ingeniería'}</p>{/if}{/if}<div class="flex gap-2 ev-v2-reference-actions"><button type="button" class="border rounded px-3 py-1" disabled={locked||!!mode} aria-label={'Editar '+(row.name||row.id)} onclick={()=>start(row)}>Editar</button><button type="button" class="border rounded px-3 py-1" disabled={locked||!!mode} aria-label={'Eliminar '+(row.name||row.id)} onclick={()=>remove(row)}>Eliminar</button></div></div>{/each}
 {#if !visible.length}<p class="ev-v2-empty">No hay referencias que coincidan.</p>{/if}</div>
 <div class="flex gap-2"><button type="button" class="border rounded px-3 py-2" disabled={offset===0} onclick={()=>offset=Math.max(0,offset-25)}>Anterior catálogo</button><button type="button" class="border rounded px-3 py-2" disabled={offset+25>=rows.length} onclick={()=>offset+=25}>Siguiente catálogo</button></div>
 <div class="flex flex-wrap items-center gap-2 ev-v2-catalog-footer"><button type="button" class="bg-teal-800 text-white rounded px-3 py-2" disabled={busy||!!mode||view.blocked||!view.dirty} onclick={save}>{view.pendingOperation?'Reintentar catálogo':'Guardar catálogo'}</button>{#if view.dirty}<button type="button" class="border rounded px-3 py-2" disabled={busy} onclick={backup}>Descargar borrador privado</button><button type="button" class="border rounded px-3 py-2" disabled={busy||!!mode} onclick={discard}>Descartar y cerrar</button>{/if}<span class="text-sm">{view.blocked?'Conflicto · conserva el borrador':view.pendingOperation?'Envío sin confirmar':view.dirty?'Cambios pendientes':'Sin cambios pendientes'}</span></div>
 {/if}
 {/if}
 {#if busy}<p role="status">Consultando o guardando catálogo…</p>{/if}
</section>
