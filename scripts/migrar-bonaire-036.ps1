# Apply pending migrations through 036 only after isolated QA 36/36 and a verified encrypted backup.
# Default is read-only. Never deploy Worker/Pages or write R2.
param([string]$Unidad='',[switch]$Aplicar,[switch]$SoloRespaldoLocal)
if($SoloRespaldoLocal -and $Unidad){throw 'Elige respaldo local o USB, no ambos.'}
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
if($head -cne (Invoke-CheckedGit rev-parse "origin/$branch").Trim()){throw 'Actualizar Git con git pull --ff-only'}
$prodCfg=Get-Content (Join-Path $root 'apps/api/wrangler.toml') -Raw
$qaCfg=Get-Content (Join-Path $root 'apps/api/wrangler.qa.toml') -Raw
if($prodCfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-db"\s*$' -or
 $prodCfg -notmatch '(?m)^database_id\s*=\s*"bbb91e7a-37c6-4290-aa9c-29a8022226b4"\s*$' -or
 $prodCfg -notmatch '(?m)^ENVIRONMENT\s*=\s*"production"\s*$' -or
 $qaCfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-qa-db"\s*$' -or
 $qaCfg -notmatch '(?m)^database_id\s*=\s*"62755365-2c9a-4b20-8933-21209609a94b"\s*$'){throw 'Configuracion D1 no coincide con QA/produccion autorizadas.'}
$files=@(Get-ChildItem (Join-Path $root 'apps/api/migrations') -File -Filter '*.sql' | Sort-Object Name | ForEach-Object {$_.Name})
if($files.Count -ne 36 -or $files[-1] -cne '036_studio_quote_revision_bindings.sql'){throw 'El candidato debe contener exactamente 36 migraciones y terminar en 036.'}
function Read-State([string]$name,[string]$configFile){
 $sql="SELECT (SELECT COUNT(*) FROM d1_migrations) AS total,(SELECT COALESCE(MAX(id),0) FROM d1_migrations) AS last_id,(SELECT COUNT(*) FROM d1_migrations WHERE id=35 AND name='035_editable_commercial_drafts.sql') AS migration35,(SELECT COUNT(*) FROM d1_migrations WHERE id=36 AND name='036_studio_quote_revision_bindings.sql') AS migration36,(SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column,(SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='studio_quote_revision_bindings') AS binding_table,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'studio_quote_revision_binding_%') AS binding_triggers,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ('service_contract_draft_guard','service_contract_approval_guard','service_contract_draft_no_update','service_contract_draft_no_delete','trg_quote_immutable_content','trg_quote_no_delete','trg_quote_status_transitions')) AS draft_triggers"
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute $name --remote --config $configFile --json --command $sql
 if($LASTEXITCODE -ne 0){throw "No se pudo leer D1 $name"}
 try{$obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json;$r=@($obj)[0].results[0];return @{total=[int]$r.total;last=[int]$r.last_id;migration35=[int]$r.migration35;migration36=[int]$r.migration36;column=[int]$r.editable_column;binding=[int]$r.binding_table;bindingTriggers=[int]$r.binding_triggers;triggers=[int]$r.draft_triggers}}catch{throw "Respuesta D1 $name inesperada"}
}
function Is-34($s){return $s.total -eq 34 -and $s.last -eq 34 -and $s.migration35 -eq 0 -and $s.migration36 -eq 0 -and $s.column -eq 0 -and $s.binding -eq 0 -and $s.bindingTriggers -eq 0 -and $s.triggers -eq 7}
function Is-35($s){return $s.total -eq 35 -and $s.last -eq 35 -and $s.migration35 -eq 1 -and $s.migration36 -eq 0 -and $s.column -eq 1 -and $s.binding -eq 0 -and $s.bindingTriggers -eq 0 -and $s.triggers -eq 7}
function Is-36($s){return $s.total -eq 36 -and $s.last -eq 36 -and $s.migration35 -eq 1 -and $s.migration36 -eq 1 -and $s.column -eq 1 -and $s.binding -eq 1 -and $s.bindingTriggers -eq 4 -and $s.triggers -eq 7}
function Get-LocalBackup([int]$expected){
 $localDir=Join-Path $env:USERPROFILE 'Respaldos-Energia-Vital'
 $files=@(Get-ChildItem -LiteralPath $localDir -File -Filter ("bonaire-antes-036-"+$expected+"-*.evbackup") | Sort-Object LastWriteTimeUtc -Descending)
 if($files.Count -lt 1){throw "No existe copia cifrada local previa a 036, esquema $expected/$expected."}
 $source=$files[0];$age=([DateTime]::UtcNow-$source.LastWriteTimeUtc).TotalHours
 if($age -lt 0 -or $age -gt 24){throw 'El respaldo debe tener menos de 24 horas. Crear uno actualizado.'}
 return $source
}
function Verify-LocalBackup([int]$expected){
 $source=Get-LocalBackup $expected;$before=(Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash
 Write-Host '[AVISO] Solo se verifica el respaldo local; sin copia independiente, un fallo del equipo puede perderlo.'
 & node (Join-Path $root 'scripts/backup-bonaire-crypto.mjs') ("--verificar-"+$expected) $source.FullName
 if($LASTEXITCODE -ne 0){throw 'La restauracion local no paso. No migrar.'}
 if((Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash -cne $before){throw 'El archivo local cambio durante la verificacion.'}
 Write-Host "[OK] Respaldo local reciente y restaurable $expected/$expected."
}
function Verify-ExternalBackup([int]$expected){
 if($Unidad -notmatch '^[A-Za-z]$'){throw 'Indica la letra de la unidad USB fisica con -Unidad.'}
 $source=Get-LocalBackup $expected;$letter=$Unidad.ToUpperInvariant();$from=$source.FullName.Substring(0,1).ToUpperInvariant()
 if($from -eq $letter){throw 'El USB debe ser un disco fisico independiente.'}
 try{$p1=Get-Partition -DriveLetter $from -ErrorAction Stop;$p2=Get-Partition -DriveLetter $letter -ErrorAction Stop;$disk=Get-Disk -Number $p2.DiskNumber -ErrorAction Stop}catch{throw 'No se pudo identificar el disco USB.'}
 if($p1.DiskNumber -eq $p2.DiskNumber -or $disk.BusType.ToString() -cne 'USB'){throw 'El respaldo externo debe estar en un disco USB fisico independiente.'}
 $usb=Join-Path (Join-Path ($letter+':\') 'Bonaire-Respaldos-Cifrados') $source.Name
 if(!(Test-Path -LiteralPath $usb -PathType Leaf)){throw 'No se encontro en USB la copia cifrada previa a 036.'}
 $h1=(Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash;$h2=(Get-FileHash -LiteralPath $usb -Algorithm SHA256).Hash
 if($h1 -cne $h2){throw 'El archivo USB no coincide con la copia local.'}
 Write-Host '[OK] Copia local y USB tienen SHA256 identico.'
 & node (Join-Path $root 'scripts/backup-bonaire-crypto.mjs') ("--verificar-"+$expected) $usb
 if($LASTEXITCODE -ne 0){throw 'La restauracion desde USB no paso. No migrar.'}
}
Push-Location (Join-Path $root 'apps/api')
try{
 $qa=Read-State 'energia-vital-qa-db' 'wrangler.qa.toml';$prod=Read-State 'energia-vital-db' 'wrangler.toml'
 Write-Host "[LECTURA] QA $($qa.total)/$($qa.last); produccion $($prod.total)/$($prod.last)."
 if(!(Is-36 $qa)){throw 'Primero verificar QA 36/36.'}
 if(Is-36 $prod){Write-Host '[OK] Produccion ya en 36/36. Nada aplicado.';exit 0}
 if(!(Is-34 $prod) -and !(Is-35 $prod)){throw 'Produccion no esta exactamente en 34/34 o 35/35. No migrar.'}
 $expected=$prod.total
 if(!$Aplicar){Write-Host "[PLAN] Produccion $expected -> 36; requiere respaldo cifrado restaurable y confirmacion.";exit 0}
 if($SoloRespaldoLocal){Verify-LocalBackup $expected;$requiredConfirmation='MIGRAR_BONAIRE_036_CON_RESPALDO_LOCAL'}
 else{Verify-ExternalBackup $expected;$requiredConfirmation='MIGRAR_BONAIRE_036_CON_RESPALDO_USB'}
 if((Read-Host "Escribe $requiredConfirmation para migrar exclusivamente D1 produccion") -cne $requiredConfirmation){throw 'Cancelado'}
 if(Invoke-CheckedGit status --porcelain){throw 'Cambios locales durante la preparacion. Operacion cancelada.'}
 if((Invoke-CheckedGit rev-parse HEAD).Trim() -cne $head){throw 'Codigo cambio durante preparacion'}
 if(!(Is-36 (Read-State 'energia-vital-qa-db' 'wrangler.qa.toml'))){throw 'QA cambio antes de aplicar'}
 $before=Read-State 'energia-vital-db' 'wrangler.toml'
 if(($expected -eq 34 -and !(Is-34 $before)) -or ($expected -eq 35 -and !(Is-35 $before))){throw 'Produccion cambio antes de aplicar'}
 & npx.cmd --yes wrangler@4.151.2 d1 migrations apply energia-vital-db --remote --config wrangler.toml
 if($LASTEXITCODE -ne 0){throw 'Migracion fallo o quedo parcial; inspeccionar, no repetir a ciegas'}
 if(!(Is-36 (Read-State 'energia-vital-db' 'wrangler.toml'))){throw 'Produccion no confirma 36/36. No publicar Worker ni Pages.'}
 Write-Host '[OK] D1 produccion 36/36. Worker, Pages y R2 no modificados.'
}finally{Pop-Location}
