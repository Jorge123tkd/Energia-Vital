<script lang="ts">
  let {kind,id,title}:{kind:'producto'|'servicio'|'galeria';id:string;title:string}=$props();
  type Publication={title:string;description:string;images:string[];url:string;detail:string};
  let dialog:HTMLDialogElement;
  let data=$state<Publication|null>(null),busy=$state(false),preparing=$state(false),error=$state(''),notice=$state('');
  let files=$state<File[]>([]),chosen=$state<string[]>([]),preparedKey=$state('');
  let generation=0;
  let selectedKey=$derived(chosen.join('\n'));
  let ready=$derived(files.length>0&&preparedKey===selectedKey);
  let supportsNative=$derived(typeof navigator!=='undefined'&&typeof navigator.share==='function');
  const path=()=>'/compartir/'+kind+'/'+encodeURIComponent(id);
  async function open(){
    if(busy)return;
    const run=++generation;data=null;files=[];chosen=[];preparedKey='';error='';notice='';busy=true;preparing=false;if(!dialog.open)dialog.showModal();
    try{
      const res=await fetch(path()+'?format=json',{credentials:'omit',cache:'no-store'});
      if(!res.ok)throw Error(res.status===404?'Esta publicación ya no está disponible.':'No se pudo consultar la publicación (HTTP '+res.status+').');
      if(!res.headers.get('content-type')?.includes('application/json'))throw Error('La ruta de compartir no devolvió los datos esperados.');
      const p=await res.json() as Publication;if(run!==generation)return;
      data=p;chosen=[...p.images];
    }catch(e){if(run===generation)error=(e as Error).message}
    finally{if(run===generation)busy=false}
  }
  function close(){generation++;dialog.close();data=null;files=[];chosen=[];preparedKey='';busy=false;preparing=false;}
  function toggle(url:string,checked:boolean){chosen=checked?[...chosen,url]:chosen.filter(x=>x!==url);files=[];preparedKey='';notice='';error='';}
  async function copy(){
    if(!data)return;
    try{await navigator.clipboard.writeText(data.url);notice='Enlace copiado.'}catch{notice='Selecciona y copia el enlace que aparece abajo.'}
  }
  async function shareLink(){
    if(!data)return;
    try{await navigator.share({title:data.title,text:data.description,url:data.url})}
    catch(e){if((e as Error).name!=='AbortError')error='No se pudo abrir el menú del dispositivo. Usa Facebook, WhatsApp o copiar enlace.'}
  }
  async function prepare(){
    if(!chosen.length||preparing)return;
    const run=generation,key=selectedKey,list=[...chosen];preparing=true;error='';notice='';files=[];preparedKey='';
    try{
      const result:File[]=[];let bytes=0;
      for(let i=0;i<list.length;i++){
        const res=await fetch(list[i],{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
        if(!res.ok)throw Error('No se pudo descargar una de las fotos.');
        const blob=await res.blob(),ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>)[blob.type];
        if(!ext||!blob.size||blob.size>8*1024*1024||(bytes+=blob.size)>80*1024*1024)throw Error('Formato o tamaño no compatible. Selecciona menos imágenes o descárgalas por separado.');
        result.push(new File([blob],'bonaire-'+kind+'-'+(i+1)+'.'+ext,{type:blob.type}));
        if(run!==generation)return;
      }
      if(run===generation&&key===selectedKey){files=result;preparedKey=key;notice='Fotografías preparadas.'}
    }catch(e){if(run===generation)error=(e as Error).message+' Puedes abrir cada imagen por separado.'}
    finally{if(run===generation)preparing=false}
  }
  async function sharePhotos(){
    if(!data||!ready)return;
    if(!navigator.canShare?.({files})){error='Este navegador no admite compartir estas imágenes. Descárgalas y adjúntalas desde la aplicación.';return;}
    try{await navigator.share({files,title:data.title,text:data.title+'\n'+data.url})}
    catch(e){if((e as Error).name!=='AbortError')error='La aplicación no aceptó las fotos. Descárgalas individualmente o comparte el enlace.'}
  }
  function download(file:File){
    const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
</script>
<button type="button" title="Compartir" aria-label={'Compartir '+title} onclick={open}
  class="inline-flex shrink-0 items-center justify-center w-10 h-10 rounded-full bg-white border border-slate-200 text-teal-800 shadow-sm hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4M8.7 13.5l6.6 4"/></svg>
</button>
<dialog bind:this={dialog} oncancel={(e)=>{e.preventDefault();e.stopPropagation();close()}} onkeydown={e=>e.stopPropagation()} aria-label="Compartir publicación" class="m-auto w-[min(92vw,480px)] max-h-[88dvh] overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-2xl">
  <div class="flex items-start justify-between gap-2 mb-4"><div><h2 class="font-extrabold text-lg">Compartir publicación</h2><p class="text-sm text-slate-600 break-words">{data?.title||title}</p></div><button type="button" onclick={close} aria-label="Cerrar compartir" class="rounded-full w-10 h-10 bg-slate-100">✕</button></div>
  {#if busy}<p role="status">Consultando publicación…</p>{/if}
  {#if data}
    {#if data.images[0]}<img src={data.images[0]} alt={data.title} class="w-full max-h-40 object-contain rounded-xl bg-slate-50 mb-3"/>{/if}
    <div class="grid grid-cols-2 gap-2 text-sm font-semibold">
      <a class="rounded-lg border p-3 text-center hover:bg-slate-50" target="_blank" rel="noopener noreferrer" href={'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(data.url)}>Facebook</a>
      <a class="rounded-lg border p-3 text-center hover:bg-slate-50" target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent(data.title+'\n'+data.url)}>WhatsApp</a>
      <button type="button" class="rounded-lg border p-3" onclick={copy}>Copiar enlace</button>
      {#if supportsNative}<button type="button" class="rounded-lg border p-3" onclick={shareLink}>Más aplicaciones</button>{/if}
    </div>
    <input aria-label="Enlace público" readonly value={data.url} onclick={e=>e.currentTarget.select()} class="w-full text-xs rounded-lg border mt-2 p-2"/>
    {#if data.images.length}
      <section class="border-t mt-4 pt-4 space-y-2">
        <h3 class="font-bold">Compartir fotografías ({chosen.length}/{data.images.length})</h3>
        <p class="text-xs text-slate-600">Para Instagram, estados de WhatsApp y otras aplicaciones, prepara las fotos y utiliza el menú del dispositivo. La aplicación elegida decide qué formatos admite. Si no admite compartir archivos, descárgalos y adjúntalos manualmente.</p>
        <div class="grid grid-cols-3 gap-2">
          {#each data.images as url,i (url)}
            <div class="rounded-lg border p-1 min-w-0"><label class="block text-xs"><img src={url} alt={'Foto '+(i+1)} loading="lazy" class="w-full h-16 object-cover rounded"/><input type="checkbox" checked={chosen.includes(url)} disabled={preparing} onchange={e=>toggle(url,e.currentTarget.checked)}/> Foto {i+1}</label><a href={url} target="_blank" rel="noopener noreferrer" class="text-xs underline text-teal-800">Abrir foto</a></div>
          {/each}
        </div>
        {#if !ready}<button type="button" class="w-full rounded-xl bg-teal-700 text-white p-3 font-bold text-sm disabled:opacity-50" disabled={preparing||!chosen.length} onclick={prepare}>{preparing?'Preparando fotos…':'Preparar fotos seleccionadas'}</button>
        {:else}
          {#if supportsNative}<button type="button" class="w-full rounded-xl bg-teal-700 text-white p-3 font-bold text-sm" onclick={sharePhotos}>Compartir fotos · Instagram / WhatsApp / otras</button>{/if}
          <div class="flex flex-wrap gap-1">{#each files as file,i}<button type="button" class="rounded-lg border px-2 py-1 text-xs" onclick={()=>download(file)}>Descargar foto {i+1}</button>{/each}</div>
        {/if}
      </section>
    {/if}
  {/if}
  {#if error}<p role="alert" class="text-sm text-red-700 mt-3">{error}</p>{#if !data&&!busy}<button type="button" class="mt-3 w-full rounded-xl border border-teal-700 text-teal-800 p-3 font-bold text-sm" onclick={open}>Reintentar</button>{/if}{/if}
  {#if notice}<p role="status" class="text-sm text-teal-800 mt-3">{notice}</p>{/if}
</dialog>
<style>dialog::backdrop{background:rgba(15,23,42,.65)}</style>
