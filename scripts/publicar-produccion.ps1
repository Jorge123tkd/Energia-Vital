# Publicar en los servicios YA EXISTENTES. No migra ni crea recursos.
$ErrorActionPreference='Stop'

# Windows PowerShell 5.1 does not stop on a native executable's exit code.
function Invoke-CheckedGit {
 $output = & git @args
 $code = $LASTEXITCODE
 if($code -ne 0){throw "Git fallo ($code). Comprueba espacio libre e integridad del repositorio. Operacion cancelada."}
 return $output
}
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root
if ((Invoke-CheckedGit branch --show-current).Trim() -ne 'feat/cloudflare-customer-accounts-hardening') {
  throw 'Rama Git no autorizada.'
}
if (Invoke-CheckedGit status --porcelain) {throw 'Existen cambios locales; revisar antes de desplegar.'}
$apiDir=Join-Path $root 'apps/api'
$webDir=Join-Path $root 'apps/web'
$worker='energia-vital-api'
$pages='energia-vital-web'
$apiUrl='https://energia-vital-api.astrustrus.workers.dev'
$cfg=Get-Content (Join-Path $apiDir 'wrangler.toml') -Raw
if ($cfg -notmatch '(?m)^name\s*=\s*"energia-vital-api"\s*$' -or
    $cfg -notmatch '(?m)^database_name\s*=\s*"energia-vital-db"\s*$' -or
    $cfg -notmatch '(?m)^database_id\s*=\s*"bbb91e7a-37c6-4290-aa9c-29a8022226b4"\s*$' -or
    $cfg -notmatch '(?m)^ENVIRONMENT\s*=\s*"production"\s*$') {
  throw 'Wrangler de API no es el recurso existente autorizado.'
}
Push-Location $apiDir
try {
  $raw=npx wrangler d1 execute energia-vital-db --remote --config wrangler.toml --json --command "SELECT (SELECT COUNT(*) FROM d1_migrations) AS total, (SELECT MAX(id) FROM d1_migrations) AS ultimo, (SELECT COUNT(*) FROM pragma_table_info('auth_sessions') WHERE name='refresh_hash') AS refresh_hash, (SELECT COUNT(*) FROM pragma_table_info('customers') WHERE name='telegram_customer_chat_id') AS telegram_verified, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='request_documents') AS documents, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='telegram_customer_notice_deliveries') AS telegram_notices, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='telegram_attachment_quota') AS attachment_quota, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='telegram_visitor_profiles') AS visitor_profiles, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='telegram_customer_registration_drafts') AS onboarding_drafts, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='telegram_customer_link_codes') AS customer_link_codes, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='warehouse_items') AS warehouse_items, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='warehouse_project_links') AS warehouse_links, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='procurement_orders') AS procurement_orders, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='business_obligations') AS business_obligations, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('commercial_tariff_versions','residential_survey_versions','commercial_quote_decisions','service_contract_drafts','service_contract_approvals','service_contract_signatures','service_work_orders','service_work_assignments','service_deliveries')) AS residential_flow, (SELECT COUNT(*) FROM sqlite_master WHERE type='view' AND name='commercial_tariffs') AS tariffs_view, (SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column, (SELECT COUNT(*) FROM d1_migrations WHERE id=36 AND name='036_studio_quote_revision_bindings.sql') AS migration36, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='studio_quote_revision_bindings') AS revision_bindings, (SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'studio_quote_revision_binding_%') AS revision_binding_triggers"
  if($LASTEXITCODE -ne 0){throw 'Falló lectura remota D1. NO desplegar.'}
  $parsed=$raw | ConvertFrom-Json
  $row=@($parsed)[0].results[0]
  if([int]$row.total -ne 36 -or [int]$row.ultimo -ne 36 -or [int]$row.refresh_hash -ne 1 -or [int]$row.telegram_verified -ne 1 -or [int]$row.documents -ne 1 -or [int]$row.telegram_notices -ne 1 -or [int]$row.attachment_quota -ne 1 -or [int]$row.visitor_profiles -ne 1 -or [int]$row.onboarding_drafts -ne 1 -or [int]$row.customer_link_codes -ne 1 -or [int]$row.warehouse_items -ne 1 -or [int]$row.warehouse_links -ne 1 -or [int]$row.procurement_orders -ne 1 -or [int]$row.business_obligations -ne 1 -or [int]$row.residential_flow -ne 9 -or [int]$row.tariffs_view -ne 1 -or [int]$row.editable_column -ne 1 -or [int]$row.migration36 -ne 1 -or [int]$row.revision_bindings -ne 1 -or [int]$row.revision_binding_triggers -ne 4){
    throw 'D1 requiere migraciones 001-036, sesiones seguras, tarifas, contratos, ejecucion, entrega, almacen, compras y finanzas. NO desplegar.'
  }
} finally {Pop-Location}
node apps/api/tests/assistant-usage.cjs
if($LASTEXITCODE -ne 0){throw 'Prueba estadisticas de asistente falló. NO desplegar.'}
node apps/api/tests/commercial-intake.cjs
if($LASTEXITCODE -ne 0){throw 'Prueba comercial falló. NO desplegar.'}
node apps/api/tests/telegram-customer-auth.cjs
if($LASTEXITCODE -ne 0){throw 'Prueba identidad Telegram falló. NO desplegar.'}
node apps/api/tests/telegram-customer-appointments.cjs
if($LASTEXITCODE -ne 0){throw 'Prueba citas falló. NO desplegar.'}
node apps/api/tests/request-documents.cjs
if($LASTEXITCODE -ne 0){throw 'Prueba documentos falló. NO desplegar.'}
npm run typecheck --workspace=apps/api
if($LASTEXITCODE -ne 0){throw 'Typecheck API falló. NO desplegar.'}
npm run typecheck --workspace=apps/web
if($LASTEXITCODE -ne 0){throw 'Typecheck frontend falló. NO desplegar.'}
node apps/web/tests/auth-session.cjs
if($LASTEXITCODE -ne 0){throw 'Pruebas de sesiones fallaron. NO desplegar.'}
node apps/web/tests/admin-browser-session.cjs
if($LASTEXITCODE -ne 0){throw 'Pruebas de navegacion y cookie fallaron. NO desplegar.'}
node apps/web/tests/studio-bridge.test.mjs
if($LASTEXITCODE -ne 0){throw 'Prueba del puente Studio o _routes.json falló. NO desplegar.'}
# Variables del build solo en este proceso PowerShell; no escribir secretos ni .env.
$env:VITE_API_URL=$apiUrl
$env:VITE_QA_MODE='false'
# El despliegue comercial no puede encender Studio sin su propia validacion.
$env:VITE_STUDIO_UI_ENABLED='false'
npm run build --workspace=apps/web
if($LASTEXITCODE -ne 0){throw 'Build frontend falló. NO desplegar.'}
node apps/web/tests/pages-build-output.mjs
if($LASTEXITCODE -ne 0){throw 'Artefacto Pages sin puente Studio o _routes.json. NO desplegar.'}
if(!(Test-Path (Join-Path $webDir 'dist/index.html'))){throw 'Falta dist/index.html.'}
if(!(Test-Path (Join-Path $webDir 'dist/telegram-registro.html'))){throw 'Falta formulario Telegram compilado. NO desplegar.'}
$mainConfig=Get-Content (Join-Path $webDir 'wrangler.toml') -Raw
if($mainConfig -notmatch '(?m)^name\s*=\s*"energia-vital-web"\s*$'){
  throw 'El proyecto Pages no coincide con producción.'
}
$branch=Read-Host 'Escribe la rama de PRODUCCION configurada en Cloudflare Pages para energia-vital-web (por ejemplo main)'
if($branch -notmatch '^[A-Za-z0-9._/-]{1,100}$'){
  throw 'Rama de Pages inválida, no se publica.'
}
Write-Host 'Se va a publicar en Worker energia-vital-api y Pages energia-vital-web.' -ForegroundColor Yellow
Write-Host "Pages: rama $branch. Debe ser la rama configurada como Production Branch en Cloudflare." -ForegroundColor Yellow
$approval=Read-Host 'Escribe PUBLICAR_BONAIRE_PRODUCCION para autorizar ambos despliegues'
if($approval -cne 'PUBLICAR_BONAIRE_PRODUCCION'){throw 'Cancelado; nada desplegado.'}
Push-Location $apiDir
try {
  npx wrangler deploy --config wrangler.toml
  if($LASTEXITCODE -ne 0){throw 'Error desplegando Worker. No publicar Pages.'}
} finally {Pop-Location}
try {
  $health=Invoke-RestMethod -Uri "$apiUrl/health" -Method Get -TimeoutSec 20
  if($health.status -ne 'ok'){throw 'Health no confirmó status ok.'}
  Write-Host 'Worker actualizado y /health OK.' -ForegroundColor Green
  node (Join-Path $root 'scripts/tests/production-delivery-gate.cjs')
  if($LASTEXITCODE -ne 0){throw 'La ruta de entrega no esta publicada o no esta protegida.'}
  node --test (Join-Path $root 'scripts/tests/production-worker-gates.cjs')
  if($LASTEXITCODE -ne 0){throw 'Los gates de almacen/finanzas fallaron.'}
} catch {
  throw "Worker se publicó pero health falló. NO publicar Pages: $($_.Exception.Message)"
}
Push-Location $webDir
try{
  npx wrangler pages deploy dist --project-name $pages --branch $branch
  if($LASTEXITCODE -ne 0){throw 'Publicacion Pages falló, revisar Cloudflare.'}
}finally{Pop-Location}
$site='https://bnergiv.com'
$withoutCookie=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/refresh" -H "Origin: $site" -H "Content-Type: application/json" --data '{}'
if($LASTEXITCODE -ne 0 -or "$withoutCookie".Trim() -ne '401'){throw "Pages desplegado pero proxy de sesion sin cookie devolvio $withoutCookie, se esperaba 401. Revisar Functions/binding."}
$loginProbe=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/login" -H "Origin: $site" -H "Content-Type: application/json" --data '{}'
if($LASTEXITCODE -ne 0 -or "$loginProbe".Trim() -ne '401'){throw "Pages desplegado pero login sin credenciales devolvio $loginProbe, se esperaba 401. Revisar llamada al Worker; no considerar publicacion validada."}
$publicLoginProbe=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/sign-in" -H "Origin: $site" -H "Content-Type: application/json" --data '{}'
if($LASTEXITCODE -ne 0 -or "$publicLoginProbe".Trim() -ne '401'){throw "Pages desplegado pero login publico sin credenciales devolvio $publicLoginProbe, se esperaba 401. Revisar llamada al Worker."}
# Pages debe ejecutar ambas Functions de Studio; sin token devuelven 401, no HTML de la SPA.
$studioAnon=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/api/studio/v1/me"
if($LASTEXITCODE -ne 0 -or "$studioAnon".Trim() -ne '401'){throw "Puente Studio web devolvió $studioAnon sin token, se esperaba 401. Comprobar _routes.json y Pages Functions."}
$studioNativeAnon=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/api/studio/native/v1/me"
if($LASTEXITCODE -ne 0 -or "$studioNativeAnon".Trim() -ne '401'){throw "Puente Studio nativo devolvió $studioNativeAnon sin token, se esperaba 401. Comprobar _routes.json."}
$foreign=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/refresh" -H 'Origin: https://invalid.example' -H 'Content-Type: application/json' --data '{}'
if($LASTEXITCODE -ne 0 -or "$foreign".Trim() -ne '403'){throw "Pages desplegado pero control de origen devolvio $foreign, se esperaba 403."}
$deepLink=curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/admin/citas"
if($LASTEXITCODE -ne 0 -or "$deepLink".Trim() -ne '200'){throw "Ruta directa /admin/citas devolvio $deepLink."}
$miniApp=Invoke-WebRequest -Uri "$site/telegram-registro.html?mode=finish" -UseBasicParsing -TimeoutSec 20
if($miniApp.StatusCode -ne 200 -or $miniApp.Content -notmatch 'registration-draft'){throw 'Mini App no publicada correctamente. Revisar Pages.'}
Write-Host 'PUBLICACION TERMINADA: API health OK, Pages desplegado, rutas, login y Mini App OK.' -ForegroundColor Green
Write-Host "Comprobar manualmente https://bnergiv.com/admin/citas (login, recarga, recordar, logout)."
Write-Host 'Telegram: volver a pulsar Configurar webhook desde admin para habilitar callback_query; comprobar Crear cuenta, Vincular cuenta y el codigo de cliente.' -ForegroundColor Yellow
