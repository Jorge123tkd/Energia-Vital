# Bonaire: deploy ONLY the existing API Worker AFTER D1 reaches 36/36.
# Default is READ-ONLY; -Publicar requires explicit confirmation. ASCII PowerShell 5.1.
param([switch]$Publicar,[switch]$HabilitarAlmacen)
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
$api=Join-Path $root 'apps/api'
$workerUrl='https://energia-vital-api.astrustrus.workers.dev'
Set-Location $root
if((Invoke-CheckedGit branch --show-current).Trim() -cne $branch){throw 'Rama de Git no autorizada'}
if(Invoke-CheckedGit status --porcelain){throw 'Hay cambios locales sin guardar'}
$head=(Invoke-CheckedGit rev-parse HEAD).Trim()
if($head -cne (Invoke-CheckedGit rev-parse "origin/$branch").Trim()){throw 'Actualizar Git antes del release'}
$cfg=Get-Content (Join-Path $api 'wrangler.toml') -Raw
if($cfg -notmatch '(?m)^name\s*=\s*"energia-vital-api"\s*$' -or
 $cfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-db"\s*$' -or
 $cfg -notmatch '(?m)^database_id\s*=\s*"bbb91e7a-37c6-4290-aa9c-29a8022226b4"\s*$' -or
 $cfg -notmatch '(?m)^ENVIRONMENT\s*=\s*"production"\s*$'){
 throw 'La configuracion del Worker no coincide con produccion conocida'
}
function Read-Schema {
 $sql="SELECT (SELECT COUNT(*) FROM d1_migrations) AS total, (SELECT COALESCE(MAX(id),0) FROM d1_migrations) AS last_id, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='warehouse_items') AS warehouse, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='warehouse_project_links') AS links, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='procurement_orders') AS procurement, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='business_obligations') AS obligations, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('commercial_tariff_versions','residential_survey_versions','commercial_quote_decisions','service_contract_drafts','service_contract_approvals','service_contract_signatures','service_work_orders','service_work_assignments','service_deliveries')) AS residential_flow, (SELECT COUNT(*) FROM sqlite_master WHERE type='view' AND name='commercial_tariffs') AS tariffs_view, (SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column, (SELECT COUNT(*) FROM d1_migrations WHERE id=36 AND name='036_studio_quote_revision_bindings.sql') AS migration36, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='studio_quote_revision_bindings') AS revision_bindings, (SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'studio_quote_revision_binding_%') AS revision_binding_triggers"
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute energia-vital-db --remote --config wrangler.toml --json --command $sql
 if($LASTEXITCODE -ne 0){throw 'Fallo la consulta del esquema D1'}
 try{$obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json;$r=@($obj)[0].results[0]}catch{throw 'D1 devolvio esquema JSON inesperado'}
 if([int]$r.total -ne 36 -or [int]$r.last_id -ne 36 -or [int]$r.warehouse -ne 1 -or
    [int]$r.links -ne 1 -or [int]$r.procurement -ne 1 -or [int]$r.obligations -ne 1 -or
    [int]$r.residential_flow -ne 9 -or [int]$r.tariffs_view -ne 1 -or [int]$r.editable_column -ne 1 -or [int]$r.migration36 -ne 1 -or [int]$r.revision_bindings -ne 1 -or [int]$r.revision_binding_triggers -ne 4){
  throw 'Worker nuevo requiere D1 36/36, almacen, compras, finanzas, tarifas, contratos, ejecucion y entrega; no publicar'
 }
 Write-Host '[OK] D1 de produccion 36/36 y todos los modulos comerciales detectados.'
}
function Read-WarehouseGate {
 $response=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' "$workerUrl/api/warehouse/items"
 if($LASTEXITCODE -ne 0 -or "$response" -notmatch '^(401|503)\|application/json'){throw 'No se pudo confirmar la proteccion actual de almacen.'}
 return ("$response" -match '^401\|')
}
Push-Location $api
try{
 Read-Schema
 $warehouseActive=Read-WarehouseGate
 $enableWarehouse=$warehouseActive -or $HabilitarAlmacen
 Write-Host "[PLAN] Almacen: actualmente activo=$warehouseActive; despues=$enableWarehouse. Finanzas empresariales no se activan."
 if(!$Publicar){
  Write-Host '[PLAN] Solo Worker energia-vital-api; sin Pages, D1 ni R2.'
  Write-Host '[PENDIENTE] -Publicar requiere confirmacion expresa.'
  exit 0
 }
 $confirm=Read-Host 'Escribe PUBLICAR_SOLO_WORKER_BONAIRE para desplegar Worker sin tocar Pages ni D1'
 if($confirm -cne 'PUBLICAR_SOLO_WORKER_BONAIRE'){throw 'Cancelado antes de desplegar Worker'}
 if($HabilitarAlmacen -and !$warehouseActive){
  $approval=Read-Host 'Escribe HABILITAR_ALMACEN_BONAIRE si autorizas operaciones reales solo para administradores; no se importan existencias del catalogo'
  if($approval -cne 'HABILITAR_ALMACEN_BONAIRE'){throw 'Activacion de almacen cancelada antes de desplegar'}
 }
 if(Invoke-CheckedGit status --porcelain){throw 'Cambios locales durante la preparacion. Operacion cancelada.'}
 if((Invoke-CheckedGit rev-parse HEAD).Trim() -cne $head){throw 'Codigo cambio antes de publicar'}
 Read-Schema
 if((Read-WarehouseGate) -ne $warehouseActive){throw 'Estado de almacen cambio durante la verificacion. No publicar.'}
 $deployArgs=@('--yes','wrangler@4.151.2','deploy','--config','wrangler.toml','--keep-vars')
 if($enableWarehouse){$deployArgs+=@('--var','WAREHOUSE_ENABLED:true')}
 & npx.cmd @deployArgs
 if($LASTEXITCODE -ne 0){throw 'Despliegue Worker fallido: inspeccionar estado antes de reintentar'}
 $resp=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' "$workerUrl/health"
 if($LASTEXITCODE -ne 0 -or "$resp" -notmatch '^200\|application/json'){
  throw 'Worker YA desplegado, /health no devolvio 200 JSON. Revisar rollback.'
 }
 Write-Host '[OK] Worker API desplegado y /health responde 200 JSON.'
 & node (Join-Path $root 'scripts/tests/production-delivery-gate.cjs')
 if($LASTEXITCODE -ne 0){throw 'La ruta de entrega no esta publicada o no esta protegida.'}
 $previousGate=$env:BONAIRE_EXPECT_WAREHOUSE_ENABLED
 try{
  $env:BONAIRE_EXPECT_WAREHOUSE_ENABLED=if($enableWarehouse){'true'}else{'false'}
  & node --test (Join-Path $root 'scripts/tests/production-worker-gates.cjs')
  if($LASTEXITCODE -ne 0){throw 'Los gates de almacen/finanzas fallaron; Worker ya desplegado, revisar.'}
 }finally{if($null -eq $previousGate){Remove-Item Env:BONAIRE_EXPECT_WAREHOUSE_ENABLED -ErrorAction SilentlyContinue}else{$env:BONAIRE_EXPECT_WAREHOUSE_ENABLED=$previousGate}}
 Write-Host '[OK] Rutas protegidas verificadas; Pages y D1 no se modificaron en este paso.'
}finally{Pop-Location}
