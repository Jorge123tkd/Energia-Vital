<script lang="ts">
 import StudioV2Editor from './StudioV2Editor.svelte';
 import StudioEngineeringFrame from './StudioEngineeringFrame.svelte';
 type Target={dossier:string;generation:string;project:string;companyName:string;startView?:'export'|'projectBackup'};
 let {token,account,onExit,onLogout,business,onCatalog,production=false}:{token:string;account:{email:string;role:string};onExit:()=>void;onLogout:()=>Promise<void>;business?:import("svelte").Snippet<[string,string]>;onCatalog?:()=>Promise<void>;production?:boolean}=$props();
 let target=$state<Target|null>(null);
 let editor:ReturnType<typeof StudioV2Editor>|undefined=$state();
 function openTechnical(next:Target){
  if(account.role!=='admin'||target)return;
  target={...next};
 }
 function returnDirectory(){target=null;void editor?.refreshAfterTechnical()}
</script>

{#snippet restrictedBusiness(_section:string,_project:string)}
 <p role="alert">Esta operación aún no está habilitada en el espacio integrado {production?'V2':'QA'}.</p>
{/snippet}
<div hidden={!!target} inert={!!target}><StudioV2Editor bind:this={editor} activeProject={target?.project||''} {business} {onCatalog} {token} {account} {onExit} {onLogout} catalogQa={true} {production} onOpenTechnical={openTechnical}/></div>
{#if target}
 {#key target.generation+'/'+target.dossier+'/'+target.project}
  <StudioEngineeringFrame {token} {account} business={restrictedBusiness} onExit={returnDirectory} {onLogout} inspection={{...target,projectEdits:true,projectOutputs:true,catalogWrites:true,production}}/>
 {/key}
{/if}
