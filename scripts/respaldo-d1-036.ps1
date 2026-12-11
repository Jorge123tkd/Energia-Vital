# Export and encrypt a production D1 backup immediately before migration 036.
# Read-only against remote D1; no migrations, Worker/Pages deployment or R2 writes.
param([switch]$Crear)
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
$files=@(Get-ChildItem (Join-Path $root 'apps/api/migrations') -File -Filter '*.sql' | Sort-Object Name | ForEach-Object {$_.Name})
if($files.Count -ne 36 -or $files[-1] -cne '036_studio_quote_revision_bindings.sql'){throw 'El candidato debe contener exactamente 36 migraciones y terminar en 036.'}
$cfg=Get-Content (Join-Path $root 'apps/api/wrangler.toml') -Raw
if($cfg -notmatch '(?m)^name\s*=\s*"energia-vital-api"\s*$' -or
 $cfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-db"\s*$' -or
 $cfg -notmatch '(?m)^database_id\s*=\s*"bbb91e7a-37c6-4290-aa9c-29a8022226b4"\s*$' -or
 $cfg -notmatch '(?m)^ENVIRONMENT\s*=\s*"production"\s*$'){throw 'D1 no coincide con produccion autorizada.'}
Push-Location (Join-Path $root 'apps/api')
try{
 $sql="SELECT (SELECT COUNT(*) FROM d1_migrations) AS total,(SELECT COALESCE(MAX(id),0) FROM d1_migrations) AS last_id,(SELECT COUNT(*) FROM d1_migrations WHERE id=35 AND name='035_editable_commercial_drafts.sql') AS migration35,(SELECT COUNT(*) FROM d1_migrations WHERE id=36 AND name='036_studio_quote_revision_bindings.sql') AS migration36,(SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='studio_quote_revision_bindings') AS binding_table"
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute energia-vital-db --remote --config wrangler.toml --json --command $sql
 if($LASTEXITCODE -ne 0){throw 'Fallo la lectura remota de D1'}
 try{$obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json;$r=@($obj)[0].results[0]}catch{throw 'Historial D1 inesperado'}
 $total=[int]$r.total;$last=[int]$r.last_id
 if(!(($total -eq 34 -and $last -eq 34 -and [int]$r.migration35 -eq 0 -and [int]$r.migration36 -eq 0 -and [int]$r.binding_table -eq 0) -or
      ($total -eq 35 -and $last -eq 35 -and [int]$r.migration35 -eq 1 -and [int]$r.migration36 -eq 0 -and [int]$r.binding_table -eq 0))){throw 'El respaldo previo a 036 exige produccion exactamente 34/34 o 35/35.'}
 $expected=$total
 Write-Host "[OK] Produccion $expected/$expected, lectura remota solamente."
 if(!$Crear){Write-Host '[PLAN] Use -Crear para exportar y cifrar. Ningun dato ha cambiado.';exit 0}
 $dir=Join-Path $env:USERPROFILE 'Respaldos-Energia-Vital'
 New-Item -ItemType Directory -Path $dir -Force|Out-Null
 $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 & icacls.exe $dir /inheritance:r /grant:r ('*'+$sid+':(OI)(CI)F') /grant:r '*S-1-5-18:(OI)(CI)F' /grant:r '*S-1-5-32-544:(OI)(CI)F' | Out-Null
 if($LASTEXITCODE -ne 0){throw 'No se pudieron restringir los permisos del respaldo.'}
 $stamp='bonaire-antes-036-'+$expected+'-'+(Get-Date -Format 'yyyyMMdd-HHmmss')
 $sqlFile=Join-Path $dir ($stamp+'.sql');$enc=Join-Path $dir ($stamp+'.evbackup')
 if((Test-Path $sqlFile) -or (Test-Path $enc)){throw 'El archivo de respaldo ya existe.'}
 try{
  & npx.cmd --yes wrangler@4.151.2 d1 export energia-vital-db --remote --config wrangler.toml --output $sqlFile
  if($LASTEXITCODE -ne 0 -or !(Test-Path $sqlFile)){throw 'Exportacion fallida; no continuar.'}
  if((Get-Item -LiteralPath $sqlFile).Length -lt 1024){throw 'Exportacion sospechosamente pequena.'}
  & node (Join-Path $root 'scripts/backup-bonaire-crypto.mjs') ("--crear-"+$expected) $sqlFile $enc
  if($LASTEXITCODE -ne 0 -or !(Test-Path $enc)){throw "El respaldo cifrado no supero la restauracion $expected/$expected."}
 }finally{if(Test-Path -LiteralPath $sqlFile){Remove-Item -LiteralPath $sqlFile -Force}}
 $hash=(Get-FileHash -LiteralPath $enc -Algorithm SHA256).Hash
 Write-Host "[OK] Copia cifrada local: $enc"
 Write-Host "[OK] SHA256: $hash"
 Write-Host '[PENDIENTE] Copiar a USB fisico independiente y verificar desde el USB antes de migrar.'
 Write-Host '[OK] No se modificaron D1, Worker, Pages ni R2.'
}finally{Pop-Location}
