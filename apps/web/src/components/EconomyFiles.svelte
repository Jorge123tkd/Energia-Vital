<script lang="ts">
 let {label,name,build,disabled=false,expanded=false}:{
  label:string;name:string;disabled?:boolean;expanded?:boolean;
  build:(tools:typeof import('../lib/economic-downloads.js'))=>import('../lib/economic-downloads.js').Report
 }=$props();
 let menu=$state<HTMLDetailsElement>(),busy=$state(false),error=$state('');
 const formats=[['pdf','Descargar PDF'],['xlsx','Descargar Excel'],['zip','PDF y Excel en ZIP']];
 function outside(e:Event){if(menu&&!menu.contains(e.target as Node))menu.open=false}
 async function run(kind:string){
  if(disabled||busy)return;
  error='';busy=true;
  try{
   const tools=await import('../lib/economic-downloads.js');
   tools.saveReport(kind,name,build(tools));if(menu)menu.open=false
  }catch(e){error=(e as Error).message}finally{busy=false}
 }
</script>
<svelte:window onclick={outside} onkeydown={e=>{if(e.key==='Escape'&&menu?.open){menu.open=false;menu.querySelector('summary')?.focus()}}}/>
{#snippet options()}
 <div class="formats" class:wide={expanded}>
  {#each formats as item}
   <button type="button" disabled={disabled||busy} onclick={()=>run(item[0])}>{item[1]}</button>
  {/each}
 </div>
{/snippet}
{#if expanded}
 {@render options()}
{:else}
 <details bind:this={menu} class="files">
  <summary aria-label={'Descargas de '+label} title={'Descargas de '+label}>⋯</summary>
  {@render options()}
 </details>
{/if}
{#if error}<p role="alert" class="text-sm text-red-800">{error}</p>{/if}
<style>
 .files{display:inline-block;vertical-align:middle}
 summary{display:inline-flex;cursor:pointer;padding:4px 13px;border-radius:10px;border:1px solid #c1dbd7;font-size:20px;font-weight:700;color:#115e59;background:white;list-style:none}
 summary::-webkit-details-marker{display:none}
 .formats{display:grid;gap:6px;background:white;padding:8px 0}
 .formats.wide{display:flex;gap:12px;flex-wrap:wrap}
 .formats button{background:#f2faf8;color:#105956;font-weight:650;font-size:14px;padding:10px 14px;text-align:left;border:1px solid #cde5e1;border-radius:10px;cursor:pointer}
 .formats button:hover,summary:hover{background:#d9f5ec}
 .formats button:disabled{opacity:.5;cursor:default}
</style>
