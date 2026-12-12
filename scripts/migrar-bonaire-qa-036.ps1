# Apply pending migrations through 036 to isolated remote QA D1 only.
# Supports a known 34/34 or 35/35 starting point; default is read-only.
param([switch]$Aplicar)
$ErrorActionPreference='Stop'

# Windows PowerShell 5.1 does not stop on a native executable's exit code.
function Invoke-CheckedGit {
 $output = & git @args
 $code = $LASTEXITCODE
 if($code -ne 0){throw "Git fallo ($code). Comprueba espacio libre e integridad del repositorio. Operacion cancelada."}
 return $output
}
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$branch='feat/cloudflare-customer-accounts-hardening'
Set-Location $root
if((Invoke-CheckedGit branch --show-current).Trim() -cne $branch){throw 'Rama de Git no autorizada'}
if(Invoke-CheckedGit status --porcelain){throw 'Hay cambios locales sin guardar'}
$head=(Invoke-CheckedGit rev-parse HEAD).Trim()
if($head -cne (Invoke-CheckedGit rev-parse "origin/$branch").Trim()){throw 'Actualizar Git con pull --ff-only antes de continuar'}
$cfg=Get-Content (Join-Path $root 'apps/api/wrangler.qa.toml') -Raw
if($cfg -notmatch '(?m)^name\s*=\s*"energia-vital-api-qa"\s*$' -or
 $cfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-qa-db"\s*$' -or
 $cfg -notmatch '(?m)^database_id\s*=\s*"62755365-2c9a-4b20-8933-21209609a94b"\s*$' -or
 $cfg -match 'bbb91e7a-37c6-4290-aa9c-29a8022226b4|energia-vital-assets|(?m)^\s*crons\s*='){
 throw 'Configuracion no aislada de QA. No migrar.'
}
$files=@(Get-ChildItem (Join-Path $root 'apps/api/migrations') -File -Filter '*.sql' | Sort-Object Name | ForEach-Object {$_.Name})
if($files.Count -ne 36 -or $files[-1] -cne '036_studio_quote_revision_bindings.sql'){throw 'El candidato debe contener exactamente 36 migraciones y terminar en 036.'}
function Read-State {
 $sql="SELECT (SELECT COUNT(*) FROM d1_migrations) AS total,(SELECT COALESCE(MAX(id),0) FROM d1_migrations) AS last_id,(SELECT COUNT(*) FROM d1_migrations WHERE id=35 AND name='035_editable_commercial_drafts.sql') AS migration35,(SELECT COUNT(*) FROM d1_migrations WHERE id=36 AND name='036_studio_quote_revision_bindings.sql') AS migration36,(SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column,(SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='studio_quote_revision_bindings') AS binding_table,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'studio_quote_revision_binding_%') AS binding_triggers,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ('service_contract_draft_guard','service_contract_approval_guard','service_contract_draft_no_update','service_contract_draft_no_delete','trg_quote_immutable_content','trg_quote_no_delete','trg_quote_status_transitions')) AS draft_triggers"
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute energia-vital-qa-db --remote --config wrangler.qa.toml --json --command $sql
 if($LASTEXITCODE -ne 0){throw 'No se pudo consultar QA remoto'}
 try{$obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json;$r=@($obj)[0].results[0];return @{total=[int]$r.total;last=[int]$r.last_id;migration35=[int]$r.migration35;migration36=[int]$r.migration36;column=[int]$r.editable_column;binding=[int]$r.binding_table;bindingTriggers=[int]$r.binding_triggers;triggers=[int]$r.draft_triggers}}catch{throw 'Respuesta QA inesperada'}
}
function Is-34($s){return $s.total -eq 34 -and $s.last -eq 34 -and $s.migration35 -eq 0 -and $s.migration36 -eq 0 -and $s.column -eq 0 -and $s.binding -eq 0 -and $s.bindingTriggers -eq 0 -and $s.triggers -eq 7}
function Is-35($s){return $s.total -eq 35 -and $s.last -eq 35 -and $s.migration35 -eq 1 -and $s.migration36 -eq 0 -and $s.column -eq 1 -and $s.binding -eq 0 -and $s.bindingTriggers -eq 0 -and $s.triggers -eq 7}
function Is-36($s){return $s.total -eq 36 -and $s.last -eq 36 -and $s.migration35 -eq 1 -and $s.migration36 -eq 1 -and $s.column -eq 1 -and $s.binding -eq 1 -and $s.bindingTriggers -eq 4 -and $s.triggers -eq 7}
Push-Location (Join-Path $root 'apps/api')
try{
 $state=Read-State
 Write-Host "[LECTURA] QA: $($state.total)/$($state.last)"
 if(Is-36 $state){Write-Host '[OK] QA 36/36, revision binding y triggers verificados.';exit 0}
 if(!(Is-34 $state) -and !(Is-35 $state)){throw 'QA no esta exactamente en 34/34 o 35/35. No migrar.'}
 if(!$Aplicar){Write-Host '[PLAN] Solo QA hasta 036; produccion intacta.';exit 0}
 if((Read-Host 'Escribe MIGRAR_SOLO_QA_036') -cne 'MIGRAR_SOLO_QA_036'){throw 'Cancelado'}
 if(Invoke-CheckedGit status --porcelain){throw 'Cambios locales durante la preparacion. Operacion cancelada.'}
 if((Invoke-CheckedGit rev-parse HEAD).Trim() -cne $head){throw 'Codigo cambio durante preparacion'}
 $before=Read-State;if(!(Is-34 $before) -and !(Is-35 $before)){throw 'QA cambio antes de aplicar'}
 & npx.cmd --yes wrangler@4.151.2 d1 migrations apply energia-vital-qa-db --remote --config wrangler.qa.toml
 if($LASTEXITCODE -ne 0){throw 'Migracion QA fallo o quedo parcial; inspeccionar antes de reintentar.'}
 if(!(Is-36 (Read-State))){throw 'QA no confirma 36/36 y la tabla de revision.'}
 Write-Host '[OK] QA 36/36. Produccion no modificada.'
}finally{Pop-Location}
