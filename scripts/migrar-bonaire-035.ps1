# Apply ONLY migrations 035 after QA and an encrypted backup restore test.
# Default is read-only. Never deploy Worker/Pages or modify R2.
param([string]$Unidad='',[switch]$Aplicar,[switch]$SoloRespaldoLocal)
if($SoloRespaldoLocal -and $Unidad){throw 'Elige respaldo local o USB, no ambos.'}
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$branch='feat/cloudflare-customer-accounts-hardening'
Set-Location $root
if((git branch --show-current).Trim() -cne $branch){throw 'Rama de Git no autorizada'}
if(git status --porcelain){throw 'Hay cambios locales sin guardar'}
$head=(git rev-parse HEAD).Trim()
if($head -cne (git rev-parse "origin/$branch").Trim()){throw 'Actualizar Git con git pull --ff-only'}
$prodCfg=Get-Content (Join-Path $root 'apps/api/wrangler.toml') -Raw
$qaCfg=Get-Content (Join-Path $root 'apps/api/wrangler.qa.toml') -Raw
if($prodCfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-db"\s*$' -or
 $prodCfg -notmatch '(?m)^database_id\s*=\s*"bbb91e7a-37c6-4290-aa9c-29a8022226b4"\s*$' -or
 $prodCfg -notmatch '(?m)^ENVIRONMENT\s*=\s*"production"\s*$' -or
 $qaCfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-qa-db"\s*$' -or
 $qaCfg -notmatch '(?m)^database_id\s*=\s*"62755365-2c9a-4b20-8933-21209609a94b"\s*$'){
 throw 'Configuracion D1 no coincide con QA/produccion autorizadas.'
}
$files=@(Get-ChildItem (Join-Path $root 'apps/api/migrations') -File -Filter '*.sql' | Sort-Object Name | ForEach-Object {$_.Name})
if($files.Count -ne 35 -or $files[-1] -cne '035_editable_commercial_drafts.sql'){throw 'El candidato debe contener exactamente 35 migraciones y terminar en 035_editable_commercial_drafts.sql.'}
function Read-State([string]$name,[string]$configFile){
 $sql="SELECT (SELECT COUNT(*) FROM d1_migrations) AS total,(SELECT COALESCE(MAX(id),0) FROM d1_migrations) AS last_id,(SELECT COUNT(*) FROM d1_migrations WHERE id=35 AND name='035_editable_commercial_drafts.sql') AS migration35,(SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ('service_contract_draft_guard','service_contract_approval_guard','service_contract_draft_no_update','service_contract_draft_no_delete','trg_quote_immutable_content','trg_quote_no_delete','trg_quote_status_transitions')) AS draft_triggers"
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute $name --remote --config $configFile --json --command $sql
 if($LASTEXITCODE -ne 0){throw "No se pudo leer D1 $name"}
 try{$obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json;$r=@($obj)[0].results[0];return @{total=[int]$r.total;last=[int]$r.last_id;migration35=[int]$r.migration35;column=[int]$r.editable_column;triggers=[int]$r.draft_triggers}}catch{throw "Respuesta D1 $name inesperada"}
}
function Verify-LocalBackup {
 $localDir=Join-Path $env:USERPROFILE 'Respaldos-Energia-Vital'
 $locals=@(Get-ChildItem -LiteralPath $localDir -File -Filter 'bonaire-antes-035-*.evbackup' | Sort-Object LastWriteTimeUtc -Descending)
 if($locals.Count -lt 1){throw 'No existe copia local cifrada 34/34.'}
 $source=$locals[0]
 $age=([DateTime]::UtcNow-$source.LastWriteTimeUtc).TotalHours
 if($age -lt 0 -or $age -gt 24){throw 'El respaldo local debe ser reciente (menos de 24 horas). Crear uno actualizado.'}
 $before=(Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash
 Write-Host '[AVISO] Solo se verificara el respaldo local. Sin copia independiente, una falla del equipo podria perder el respaldo.'
 Write-Host '[VERIFICANDO] Descifrado y restauracion 34/34 desde el archivo local.'
 & node (Join-Path $root 'scripts/backup-bonaire-crypto.mjs') --verificar-34 $source.FullName
 if($LASTEXITCODE -ne 0){throw 'La restauracion local no paso. No migrar.'}
 if((Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash -cne $before){throw 'El archivo local cambio durante la verificacion.'}
 Write-Host '[OK] Respaldo local reciente, cifrado y restaurable 34/34.'
}
function Verify-ExternalBackup {
 if($Unidad -notmatch '^[A-Za-z]$'){throw 'Indica la letra de la unidad USB fisica con -Unidad, por ejemplo -Unidad E.'}
 $localDir=Join-Path $env:USERPROFILE 'Respaldos-Energia-Vital'
 $locals=@(Get-ChildItem -LiteralPath $localDir -File -Filter 'bonaire-antes-035-*.evbackup' | Sort-Object LastWriteTimeUtc -Descending)
 if($locals.Count -lt 1){throw 'No existe copia local cifrada 34/34.'}
 $source=$locals[0];$age=([DateTime]::UtcNow-$source.LastWriteTimeUtc).TotalHours
 if($age -lt 0 -or $age -gt 24){throw 'Respaldo debe tener menos de 24 horas.'}
 $letter=$Unidad.ToUpperInvariant();$from=$source.FullName.Substring(0,1).ToUpperInvariant()
 if($from -eq $letter){throw 'El USB debe ser un disco fisico independiente.'}
 try{$p1=Get-Partition -DriveLetter $from -ErrorAction Stop;$p2=Get-Partition -DriveLetter $letter -ErrorAction Stop;$disk=Get-Disk -Number $p2.DiskNumber -ErrorAction Stop}catch{throw 'No se pudo identificar el disco USB.'}
 if($p1.DiskNumber -eq $p2.DiskNumber -or $disk.BusType.ToString() -cne 'USB'){throw 'El respaldo externo debe estar en un disco USB fisico independiente.'}
 $usb=Join-Path (Join-Path ($letter+':\') 'Bonaire-Respaldos-Cifrados') $source.Name
 if(!(Test-Path -LiteralPath $usb -PathType Leaf)){throw 'No se encontro en USB la copia cifrada previa a 035.'}
 $h1=(Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash
 $h2=(Get-FileHash -LiteralPath $usb -Algorithm SHA256).Hash
 if($h1 -cne $h2){throw 'El archivo USB no coincide con la copia local.'}
 Write-Host '[OK] Copia local y USB tienen SHA256 identico.'
 Write-Host '[VERIFICANDO] Descifrado y restauracion 34/34 directamente desde USB.'
 & node (Join-Path $root 'scripts/backup-bonaire-crypto.mjs') --verificar-34 $usb
 if($LASTEXITCODE -ne 0){throw 'La restauracion desde USB no paso. No migrar.'}
}

function Is-34($s){return ($s.total -eq 34 -and $s.last -eq 34 -and $s.migration35 -eq 0 -and $s.column -eq 0 -and $s.triggers -eq 7)}
function Is-35($s){return ($s.total -eq 35 -and $s.last -eq 35 -and $s.migration35 -eq 1 -and $s.column -eq 1 -and $s.triggers -eq 7)}
Push-Location (Join-Path $root 'apps/api')
try{
 $qa=Read-State 'energia-vital-qa-db' 'wrangler.qa.toml'
 $prod=Read-State 'energia-vital-db' 'wrangler.toml'
 Write-Host "[LECTURA] QA $($qa.total)/$($qa.last); produccion $($prod.total)/$($prod.last)."
 if(!(Is-35 $qa)){throw 'Primero verificar QA 35/35.'}
 if(Is-35 $prod){Write-Host '[OK] Produccion ya en 35/35. Nada aplicado.';exit 0}
 if(!(Is-34 $prod)){throw 'Produccion no esta exactamente en 34/34. No migrar.'}
 if(!$Aplicar){Write-Host '[PLAN] Produccion 34 -> 35, requiere respaldo cifrado restaurable y confirmacion.';exit 0}
 if($SoloRespaldoLocal){Verify-LocalBackup;$requiredConfirmation='MIGRAR_BONAIRE_035_CON_RESPALDO_LOCAL'}
 else{Verify-ExternalBackup;$requiredConfirmation='MIGRAR_BONAIRE_035_CON_RESPALDO_USB'}
 if((Read-Host "Escribe $requiredConfirmation para migrar exclusivamente produccion") -cne $requiredConfirmation){throw 'Cancelado'}
 if((git rev-parse HEAD).Trim() -cne $head){throw 'Codigo cambio durante preparacion'}
 if(!(Is-35 (Read-State 'energia-vital-qa-db' 'wrangler.qa.toml')) -or !(Is-34 (Read-State 'energia-vital-db' 'wrangler.toml'))){throw 'Esquema cambio antes de aplicar'}
 & npx.cmd --yes wrangler@4.151.2 d1 migrations apply energia-vital-db --remote --config wrangler.toml
 if($LASTEXITCODE -ne 0){throw 'Migracion fallo o quedo parcial; inspeccionar, no repetir a ciegas'}
 if(!(Is-35 (Read-State 'energia-vital-db' 'wrangler.toml'))){throw 'Produccion no confirma 35/35. No publicar Worker ni Pages.'}
 Write-Host '[OK] D1 produccion 35/35. Worker, Pages y R2 no modificados.'
}finally{Pop-Location}
