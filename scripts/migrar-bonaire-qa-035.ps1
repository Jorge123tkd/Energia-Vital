# Apply only migrations 035 to the isolated remote QA D1.
# Default is read-only. Never selects production D1 or deploys a Worker.
param([switch]$Aplicar)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$branch='feat/cloudflare-customer-accounts-hardening'
Set-Location $root
if((git branch --show-current).Trim() -cne $branch){throw 'Rama de Git no autorizada'}
if(git status --porcelain){throw 'Hay cambios locales sin guardar'}
$head=(git rev-parse HEAD).Trim()
if($head -cne (git rev-parse "origin/$branch").Trim()){throw 'Actualizar Git con pull --ff-only antes de continuar'}
$cfg=Get-Content (Join-Path $root 'apps/api/wrangler.qa.toml') -Raw
if($cfg -notmatch '(?m)^name\s*=\s*"energia-vital-api-qa"\s*$' -or
 $cfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-qa-db"\s*$' -or
 $cfg -notmatch '(?m)^database_id\s*=\s*"62755365-2c9a-4b20-8933-21209609a94b"\s*$' -or
 $cfg -match 'bbb91e7a-37c6-4290-aa9c-29a8022226b4|energia-vital-assets|(?m)^\s*crons\s*='){
 throw 'Configuracion no aislada de QA. No migrar.'
}
$files=@(Get-ChildItem (Join-Path $root 'apps/api/migrations') -File -Filter '*.sql' | Sort-Object Name | ForEach-Object {$_.Name})
if($files.Count -ne 35 -or $files[-1] -cne '035_editable_commercial_drafts.sql'){throw 'El candidato debe contener exactamente 35 migraciones y terminar en 035_editable_commercial_drafts.sql.'}
function Read-State {
 $sql="SELECT (SELECT COUNT(*) FROM d1_migrations) AS total,(SELECT COALESCE(MAX(id),0) FROM d1_migrations) AS last_id,(SELECT COUNT(*) FROM d1_migrations WHERE id=35 AND name='035_editable_commercial_drafts.sql') AS migration35,(SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ('service_contract_draft_guard','service_contract_approval_guard','service_contract_draft_no_update','service_contract_draft_no_delete','trg_quote_immutable_content','trg_quote_no_delete','trg_quote_status_transitions')) AS draft_triggers"
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute energia-vital-qa-db --remote --config wrangler.qa.toml --json --command $sql
 if($LASTEXITCODE -ne 0){throw 'No se pudo consultar QA remoto'}
 try{$obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json;$r=@($obj)[0].results[0];return @{total=[int]$r.total;last=[int]$r.last_id;migration35=[int]$r.migration35;column=[int]$r.editable_column;triggers=[int]$r.draft_triggers}}catch{throw 'Respuesta QA inesperada'}
}

function Is-34($s){return ($s.total -eq 34 -and $s.last -eq 34 -and $s.migration35 -eq 0 -and $s.column -eq 0 -and $s.triggers -eq 7)}
function Is-35($s){return ($s.total -eq 35 -and $s.last -eq 35 -and $s.migration35 -eq 1 -and $s.column -eq 1 -and $s.triggers -eq 7)}
Push-Location (Join-Path $root 'apps/api')
try{
 $state=Read-State
 Write-Host "[LECTURA] QA: $($state.total)/$($state.last)"
 if(Is-35 $state){Write-Host '[OK] QA 35/35, columna y triggers verificados.';exit 0}
 if(!(Is-34 $state)){throw 'QA no esta en el esquema exacto 34/34. No migrar.'}
 if(!$Aplicar){Write-Host '[PLAN] Solo QA 34 -> 35; produccion intacta.';exit 0}
 if((Read-Host 'Escribe MIGRAR_SOLO_QA_035') -cne 'MIGRAR_SOLO_QA_035'){throw 'Cancelado'}
 if((git rev-parse HEAD).Trim() -cne $head -or !(Is-34 (Read-State))){throw 'QA o codigo cambio'}
 & npx.cmd --yes wrangler@4.151.2 d1 migrations apply energia-vital-qa-db --remote --config wrangler.qa.toml
 if($LASTEXITCODE -ne 0){throw 'Migracion QA fallo; inspeccionar antes de reintentar.'}
 if(!(Is-35 (Read-State))){throw 'QA no confirma 35/35'}
 Write-Host '[OK] QA 35/35. Produccion no modificada.'
}finally{Pop-Location}
