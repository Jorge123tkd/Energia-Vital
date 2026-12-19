<script lang="ts">
 let {name,visible,detail,description='',busy=false,edit,remove}:{
  name:string;visible:boolean;detail:string;description?:string;busy?:boolean;
  edit:()=>void;remove:()=>void;
 }=$props();
 let trigger:HTMLButtonElement,first=$state<HTMLButtonElement>();
 let opened=$state(false),above=$state(false);
 function close(focus=false){opened=false;if(focus)trigger.focus()}
 function toggle(){
  const r=trigger.getBoundingClientRect();
  above=innerHeight-r.bottom<116&&r.top>116;
  opened=!opened;
 }
 $effect(()=>{
  if(!opened)return;
  const outside=(e:Event)=>{if(!e.composedPath().includes(trigger)&&!first?.parentElement?.contains(e.target as Node))close()};
  const keyboard=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close(true)}};
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('click',outside,true);
  document.addEventListener('focusin',outside,true);
  document.addEventListener('keydown',keyboard);
  first?.focus({preventScroll:true});
  return ()=>{
   document.removeEventListener('pointerdown',outside,true);
   document.removeEventListener('click',outside,true);
   document.removeEventListener('focusin',outside,true);
   document.removeEventListener('keydown',keyboard);
  };
 });
</script>

<article class:opened>
 <span class="dot" class:visible role="img" aria-label={visible?'Visible':'Oculta'} title={visible?'Visible':'Oculta'}></span>
 <div class="copy"><strong>{name}</strong>
  {#if description}<small title={description}>{description}</small>{/if}
  <small>{detail}{visible?'':' · Oculta'}</small>
 </div>
 <button class="more" bind:this={trigger} type="button" disabled={busy} aria-expanded={opened} aria-label={'Opciones de '+name} onclick={toggle}>•••</button>
 {#if opened}
  <div class="actions" class:above role="group" aria-label={'Acciones de '+name}>
   <button type="button" bind:this={first} disabled={busy} onclick={()=>{close(true);edit()}}>Editar</button>
   <button type="button" class="remove" disabled={busy} onclick={()=>{close(true);remove()}}>Eliminar</button>
  </div>
 {/if}
</article>
<style>
 article{position:relative;display:flex;align-items:center;gap:10px;min-width:0;padding:9px 9px 9px 14px;border:1px solid #dce7e6;border-radius:13px;background:white;color:#153437}
 .opened{z-index:35;border-color:#6bbbad}
 .dot{flex:none;width:9px;height:9px;border-radius:50%;background:#94a3b8}
 .visible{background:#059669;box-shadow:0 0 0 3px #e2f7ec}
 .copy{flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px;line-height:1.35}
 small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#516471;margin-top:2px;font-size:12px}
 button{min-height:40px;color:#0f6259;background:transparent;border-radius:9px;font-weight:700}
 .more{flex:none;width:40px;letter-spacing:1px}
 .actions{position:absolute;top:calc(50% + 21px);right:52px;width:min(155px,calc(100% - 60px));padding:5px;background:white;border:1px solid #cbdeda;border-radius:12px;box-shadow:0 10px 30px #18393726}
 .actions.above{top:auto;bottom:calc(50% + 21px)}
 .actions button{display:block;text-align:left;padding:7px 12px;width:100%;font-size:14px}
 button:hover,button:focus-visible,.more[aria-expanded=true]{background:#ecf8f5}
 .remove{color:#b91c1c}.remove:hover,.remove:focus-visible{background:#fef2f2}
</style>
