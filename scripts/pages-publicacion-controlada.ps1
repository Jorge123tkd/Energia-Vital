# Pages only: no API Worker deploy, D1 migration, bucket writes or DNS changes.
param([switch]$Publicar,[string]$Confirmacion='',[switch]$HabilitarStudio,[switch]$DependenciasYaInstaladas,[switch]$CompiladorTemporal,[switch]$RestaurarStudioActual,[switch]$HabilitarProView)
$ErrorActionPreference='Stop'

# Windows PowerShell 5.1 does not stop on a native executable's exit code.
function Invoke-CheckedGit {
 $output = & git @args
 $code = $LASTEXITCODE
 if($code -ne 0){throw "Git fallo ($code). Comprueba espacio libre e integridad del repositorio. Operacion cancelada."}
 return $output
}
# Restore the existing V1 entry only; V2 certification remains independent.
if($RestaurarStudioActual -and $HabilitarStudio){throw 'Elige restaurar Studio actual o habilitar una version certificada, no ambos.'}
if($HabilitarProView -and (!$HabilitarStudio -or $RestaurarStudioActual)){throw 'ProView exige Studio V2 certificado; no se permite junto con V1.'}
$studioVisible=$HabilitarStudio -or $RestaurarStudioActual
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$branch=if($HabilitarProView){'feat/ev-proview'}else{'feat/cloudflare-customer-accounts-hardening'}
$site='https://bnergiv.com'
Set-Location $root
function MustSucceed([string]$message){if($LASTEXITCODE -ne 0){throw $message}}
# Retry ONLY the read-only deployment listing. Never retry the actual deployment.
. (Join-Path $PSScriptRoot 'pages-read-retry.ps1')
function Read-PagesDeployments {
 Invoke-PagesReadWithRetry -Read {
  $stderr=Join-Path ([IO.Path]::GetTempPath()) ('bonaire-pages-read-'+[guid]::NewGuid().ToString('N')+'.log')
  try{
   # Windows PowerShell 5.1 native stderr can otherwise terminate the command.
   $ErrorActionPreference='Continue'
   $output=@(& npx.cmd --yes wrangler@4.151.2 pages deployment list --project-name energia-vital-web --environment production --json 2> $stderr)
   $code=$LASTEXITCODE
   $detail=if(Test-Path -LiteralPath $stderr){Get-Content -LiteralPath $stderr -Raw -ErrorAction SilentlyContinue}else{''}
   [pscustomobject]@{ExitCode=$code;Output=$output;ErrorText=[string]$detail}
  }finally{Remove-Item -LiteralPath $stderr -Force -ErrorAction SilentlyContinue}
 }
}
function CheckCloudflare {
 # Wrangler human-readable tables are not a stable interface: read the official JSON instead.
 $d=Read-PagesDeployments
 try{
  $deployments=($d -join [Environment]::NewLine) | ConvertFrom-Json
 }catch{
  throw 'Pages no devolvio JSON valido: no publicar.'
 }
 $production=@($deployments | Where-Object { $_.Environment -eq 'Production' -and $_.Branch -eq 'main' })
 if($production.Count -lt 1){
  throw 'Pages no confirma un despliegue de produccion con rama main: no publicar.'
 }
 Write-Host '[OK] Cloudflare Pages: produccion main comprobada con JSON.'
 $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute energia-vital-db --remote --config apps/api/wrangler.toml --json --command "SELECT COUNT(*) AS total, COALESCE(MAX(id),0) AS last_id, (SELECT COUNT(*) FROM pragma_table_info('service_contract_drafts') WHERE name='updated_at') AS editable_column, (SELECT COUNT(*) FROM d1_migrations WHERE id=36 AND name='036_studio_quote_revision_bindings.sql') AS migration36, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='studio_quote_revision_bindings') AS revision_bindings, (SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'studio_quote_revision_binding_%') AS revision_binding_triggers FROM d1_migrations"
 MustSucceed 'No se pudo leer historial D1 comercial.'
 try{
  $obj=($raw -join [Environment]::NewLine)|ConvertFrom-Json
  $r=@($obj)[0].results[0]
  $total=[int]$r.total; $last=[int]$r.last_id
 }catch{throw 'Historial D1 con formato inesperado; no publicar.'}
 Write-Host "[LECTURA] D1 Bonaire: $total migraciones registradas; ultima ID $last."
 if($total -ne 36 -or $last -ne 36 -or [int]$r.editable_column -ne 1 -or [int]$r.migration36 -ne 1 -or [int]$r.revision_bindings -ne 1 -or [int]$r.revision_binding_triggers -ne 4){
  throw 'La version actual de Pages requiere D1 36/36. No publicar con esquema anterior o parcial.'
 }
 Write-Host '[OK] Esquema comercial 36/36 compatible con Pages: ningun dato ni migracion modificados.'
 if($studioVisible){
  if($total -ne 36 -or $last -ne 36){throw 'Studio requiere el esquema comercial 36/36.'}
  foreach($path in @('/v1/me','/v1/engineering/manifest')){
   $status=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' ('https://evpro-sync.bnergiv.com'+$path)
   MustSucceed 'No se pudo consultar el Worker Studio.'
   if("$status" -notmatch '^403\|application/json'){throw 'Worker Studio no confirma acceso anonimo bloqueado. No publicar UI.'}
  }
  Write-Host '[OK] Worker Studio activo y acceso anonimo bloqueado.'
 }
}
if((Invoke-CheckedGit branch --show-current).Trim() -cne $branch){throw 'No estas en la rama de trabajo autorizada.'}
if(Invoke-CheckedGit status --porcelain){throw 'Hay cambios sin guardar; no publicar.'}
$head=(Invoke-CheckedGit rev-parse HEAD).Trim()
$remote=(Invoke-CheckedGit rev-parse "origin/$branch").Trim()
if($head -cne $remote){throw 'Actualiza la rama con git pull --ff-only antes de continuar.'}
Write-Host "[OK] Git: $($head.Substring(0,8)) en rama $branch"
if($HabilitarStudio){
 if($Publicar){
  & node scripts/studio-release-gate.mjs --require-approved
  MustSucceed 'Studio no tiene certificacion de produccion. No publicar ni habilitar.'
 }else{
  & node scripts/studio-release-gate.mjs
  MustSucceed 'Registro de certificacion invalido.'
 }
}
if($RestaurarStudioActual){
 # Fail closed if the original production entry is wired to an experimental editor.
 $entry=Get-Content (Join-Path $root 'apps/web/src/components/StudioEntrance.svelte') -Raw
 if($entry -match 'StudioV2Editor|StudioV2Catalog|catalogWrites|inspection=' -or $entry -notmatch '<StudioEngineeringFrame '){throw 'La entrada actual no es el editor original V1. No restaurar con este modo.'}
 Write-Host '[OK] Restauracion limitada a la entrada original V1; certificacion V2 sigue bloqueada.'
}
CheckCloudflare
if(!$Publicar){
 Write-Host '[PLAN] Comprobaciones remotas de solo lectura superadas. Nada desplegado.'
 Write-Host "[PLAN] Solo Pages, sin migrar D1 ni publicar Worker. Studio visible: $studioVisible; restaurar acceso V1: $RestaurarStudioActual"
 Write-Host '[PENDIENTE] Ejecutar -Publicar con confirmacion explicita para subir Pages.'
 exit 0
}
$requiredConfirmation=if($HabilitarProView){'PUBLICAR_PAGES_STUDIO_PROVIEW'}elseif($HabilitarStudio){'PUBLICAR_PAGES_STUDIO_PRIVADO'}elseif($RestaurarStudioActual){'RESTAURAR_STUDIO_ACTUAL_PAGES'}else{'PUBLICAR_SOLO_PAGES_BONAIRE'}
if($Confirmacion -cne $requiredConfirmation){
 throw 'Falta confirmacion explicita de Pages exclusivamente. No se publico.'
}
$tmp=Join-Path $env:TEMP ('bonaire-pages-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try{
 if($DependenciasYaInstaladas){
  & npm.cmd ls --depth=0
  MustSucceed 'Dependencias previas incompletas; vuelve a ejecutar sin -DependenciasYaInstaladas.'
  Write-Host '[OK] Dependencias instaladas reutilizadas.'
 }else{
  & npm.cmd ci
  MustSucceed 'npm ci no termino.'
 }
 & node apps/web/tests/studio-bridge.test.mjs
 MustSucceed 'Puente Studio no paso pruebas.'
 & node --test apps/web/tests/public-sharing.test.mjs
 MustSucceed 'Compartir publicaciones no paso pruebas.'
 $env:VITE_API_URL='https://energia-vital-api.astrustrus.workers.dev'
 $env:VITE_QA_MODE='false'
 $env:VITE_STUDIO_V2_QA_ENABLED='false'
 # Explicit opt-in only, behind the same exact web and Worker approval gate.
 $env:VITE_PROVIEW_PRODUCTION_ENABLED=if($HabilitarProView){'true'}else{'false'}
 # V2 production is independent of QA and only selected after the release gate above.
 $env:VITE_STUDIO_V2_PRODUCTION_ENABLED=if($HabilitarStudio){'true'}else{'false'}
 # Explicit UI activation only; existing server-side authorization remains in force.
 $env:VITE_STUDIO_UI_ENABLED=if($studioVisible){'true'}else{'false'}
 Write-Host "[BUILD] VITE_STUDIO_UI_ENABLED=$env:VITE_STUDIO_UI_ENABLED"
 $previousEsbuild=$env:ESBUILD_BINARY_PATH
 try{
  if($CompiladorTemporal){
   $binary=Join-Path $tmp 'esbuild-vite.exe'
   & node scripts/preparar-esbuild-temporal.cjs $binary
   MustSucceed 'No se pudo verificar el compilador temporal; no publicar.'
   $env:ESBUILD_BINARY_PATH=$binary
   Write-Host '[OK] Vite usara una copia temporal de su propia version de esbuild.'
  }
  & npm.cmd run build --workspace=apps/web
  MustSucceed 'Frontend no compilo.'
 }finally{
  # Wrangler can use another esbuild version: do not pass Vite's override to it.
  if($null -eq $previousEsbuild){Remove-Item Env:ESBUILD_BINARY_PATH -ErrorAction SilentlyContinue}
  else{$env:ESBUILD_BINARY_PATH=$previousEsbuild}
 }
 & node apps/web/tests/pages-build-output.mjs
 MustSucceed 'Rutas Pages no validas.'
 if($HabilitarProView){
  & node apps/web/tests/proview-release-output.mjs
  MustSucceed 'Artefacto ProView o CSP no validos; no publicar.'
 }
 if($studioVisible){
  & node --test apps/web/tests/studio-technical-share.test.mjs
  MustSucceed 'Pruebas de colaboracion no superadas.'
  & node --test apps/web/tests/studio-action-audit.test.mjs
  MustSucceed 'Auditoria de acciones de Studio no superada.'
  & node --test apps/web/tests/studio-project-deletion.test.mjs
  MustSucceed 'Eliminacion multiple de Studio no paso pruebas.'
  $bundles=Get-ChildItem (Join-Path $root 'apps/web/dist/assets') -Filter '*.js' -File
  if($HabilitarStudio -and !($bundles | Select-String -SimpleMatch 'Directorio V2. Abre el proyecto seleccionado' -List)){throw 'El build certificado no contiene la entrada V2 productiva.'}
  if(!($bundles | Select-String -SimpleMatch 'Volver a Bonaire' -List)){throw 'El build no contiene la interfaz Studio habilitada.'}
  if(!($bundles | Select-String -SimpleMatch 'contract-flow-2026-12-06.2' -List)){throw 'El build no contiene el flujo contractual actualizado.'}
  if(!(Test-Path (Join-Path $root 'apps/web/dist/studio-engineering/index.html'))){throw 'Falta la interfaz original de ingenieria.'}
 }
 Push-Location (Join-Path $root 'apps/web')
 try{
  & npx.cmd --yes wrangler@4.151.2 pages functions build functions --outfile (Join-Path $tmp 'functions.js') --output-routes-path (Join-Path $tmp 'routes.json')
  MustSucceed 'Functions no compilaron.'
 }finally{Pop-Location}
 & node apps/web/tests/pages-package-preflight.mjs (Join-Path $tmp 'functions.js') (Join-Path $tmp 'routes.json') (Join-Path $tmp 'preflight.json')
 MustSucceed 'No se valido el manifiesto del paquete.'
 CheckCloudflare
 if(Invoke-CheckedGit status --porcelain){throw 'Cambios locales durante la preparacion. Operacion cancelada.'}
 if((Invoke-CheckedGit rev-parse HEAD).Trim() -cne $head){throw 'El commit cambio durante el build.'}
 if($HabilitarStudio){& node scripts/studio-release-gate.mjs --require-approved;MustSucceed 'La certificacion exacta cambio durante el build. No publicar.'}
 if($HabilitarProView){
  # A release gate is not a replacement for live schema readiness. Use exact
  # approved Worker checkout and production config; only query metadata.
  $workerRoot=if($env:STUDIO_WORKER_REPO){(Resolve-Path $env:STUDIO_WORKER_REPO).Path}else{(Resolve-Path (Join-Path $root '../EV-Pro-Estudio')).Path}
  $workerConfig=Join-Path $workerRoot 'cloudflare/wrangler.production.toml'
  $cfg=Get-Content -LiteralPath $workerConfig -Raw
  if($cfg -notmatch '(?m)^database_name\s*=\s*"evpro-sync-db"\s*
 Push-Location (Join-Path $root 'apps/web')
 try{
  & npx.cmd --yes wrangler@4.151.2 pages deploy dist --project-name energia-vital-web --branch main
  MustSucceed 'Fallo publicacion Pages. Revisar Cloudflare.'
 }finally{Pop-Location}
 foreach($path in @('/api/studio/v1/me','/api/studio/native/v1/me')){
  $response=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' ($site+$path)
  MustSucceed ('Fallo verificacion web '+$path)
  if("$response" -notmatch '^401\|application/json'){
   throw ("Pages YA se publico, pero "+$path+" no devolvio 401 JSON. Revisar rollback. HTTP: "+$response)
  }
  Write-Host "[OK] $path 401 JSON"
 }
 $withoutCookie=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/refresh" -H "Origin: $site" -H 'Content-Type: application/json' --data '{}'
 MustSucceed 'Fallo verificacion de sesion admin.'
 if("$withoutCookie".Trim() -ne '401'){throw 'Pages publicado pero session refresh no devuelve 401. Revisar binding ADMIN_SESSION_API y rollback.'}
 Write-Host '[OK] Refresh admin protegido: 401 sin cookie.'
 $homeStatus=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/"
 MustSucceed 'Fallo verificacion de inicio.'
 if("$homeStatus".Trim() -ne '200'){throw 'Pages YA se publico; inicio no responde 200. Revisar rollback.'}
 $adminDeep=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/admin/citas"
 MustSucceed 'Fallo verificacion de enlace directo admin.'
 if("$adminDeep".Trim() -ne '200'){throw 'Pages publicado pero /admin/citas no responde 200; revisar rollback.'}
 & node scripts/tests/production-public-sharing.cjs
 MustSucceed 'Pages YA se publico, pero la verificacion de publicaciones compartidas fallo. Revisar el diagnostico antes de reintentar.'
 if($studioVisible){
  $adminStudio=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' ($site+'/admin/ev-pro-studio')
  MustSucceed 'Fallo comprobacion ruta Studio admin'
  if("$adminStudio".Trim() -ne '200'){throw ('Pages publicado, pero ruta Studio admin no responde 200: '+$adminStudio)}
  # Pages may canonicalize /index.html to the directory URL. Verify the
  # actual engineering HTML, not merely a 200 from the SPA fallback.
  $target=Join-Path $tmp 'published-studio-index.html'
  $response=& curl.exe -sS --location --max-redirs 3 --proto-redir '=https' --max-time 30 -o $target -w '%{http_code}|%{url_effective}' ($site+'/studio-engineering/index.html?verify='+$head)
  MustSucceed 'Fallo comprobacion HTML Studio'
  if("$response" -notmatch '^200\|https://bnergiv\.com/studio-engineering/(index\.html)?(\?[^#]*)?\z'){throw ('Pages publicado, pero respuesta final Studio inesperada: '+$response)}
  $expected=(Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/studio-engineering/index.html')).Hash
  if((Get-FileHash -Algorithm SHA256 $target).Hash -ne $expected){throw 'Pages publicado, pero HTML Studio no coincide con el build.'}
  Write-Host '[OK] HTML Studio publicado: destino final y SHA256 comprobados.'
  if($HabilitarProView){
   $proviewTarget=Join-Path $tmp 'published-proview-index.html'
   $proviewHeaders=Join-Path $tmp 'published-proview-headers.txt'
   $status=& curl.exe -sS --location --max-redirs 3 --proto-redir '=https' --max-time 30 -D $proviewHeaders -o $proviewTarget -w '%{http_code}|%{url_effective}' ($site+'/proview/index.html?verify='+$head)
   MustSucceed 'Fallo comprobacion de ProView publicado.'
   if("$status" -notmatch '^200\|https://bnergiv\.com/proview/(index\.html)?(\?[^#]*)?\z'){throw 'ProView publicado con destino inesperado; detener y revisar.'}
   $localProview=Join-Path $root 'apps/web/dist/proview/index.html'
   if((Get-FileHash -Algorithm SHA256 $proviewTarget).Hash -ne (Get-FileHash -Algorithm SHA256 $localProview).Hash){throw 'ProView publicado no coincide con el artefacto.'}
   $security=Get-Content -LiteralPath $proviewHeaders -Raw
   if($security -notmatch "(?im)^content-security-policy:.*connect-src 'none'" -or $security -notmatch "(?im)^content-security-policy:.*frame-ancestors 'self'"){throw 'ProView publicado no confirma CSP; detener y revisar.'}
   Write-Host '[OK] ProView publicado: HTML exacto y CSP verificados.'
  }
  # The commercial editor lives in Vite's JavaScript, not the engineering iframe.
  # Verify the actual SPA shell and the exact bundle containing this release marker.
  $shell=Join-Path $tmp 'published-admin-studio.html'
  $shellStatus=& curl.exe -sS --max-time 30 -o $shell -w '%{http_code}' ($site+'/admin/ev-pro-studio?verify='+$head)
  MustSucceed 'Fallo verificacion shell comercial.'
  if("$shellStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $shell).Hash -ne (Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/index.html')).Hash){throw 'Pages YA publicado, pero shell comercial no coincide con el build.'}
  $contractBundles=@($bundles | Where-Object {Select-String -LiteralPath $_.FullName -SimpleMatch 'contract-flow-2026-12-06.2' -Quiet})
  if($contractBundles.Count -lt 1){throw 'Falta el marcador de flujo contractual en el build.'}
  foreach($bundle in $contractBundles){
   if($bundle.Name -notmatch '^[A-Za-z0-9_.-]+\.js\z'){throw 'Nombre de bundle inesperado.'}
   $bundleTarget=Join-Path $tmp ('published-'+$bundle.Name)
   $bundleStatus=& curl.exe -sS --max-time 45 -o $bundleTarget -w '%{http_code}' ($site+'/assets/'+$bundle.Name+'?verify='+$head)
   MustSucceed 'Fallo verificacion bundle contractual.'
   if("$bundleStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $bundleTarget).Hash -ne (Get-FileHash -Algorithm SHA256 $bundle.FullName).Hash){throw 'Pages YA publicado, pero bundle contractual no coincide con el build.'}
  }
  Write-Host ('[OK] Flujo contractual publicado y comprobado por SHA256: contract-flow-2026-12-06.2; commit '+$head)
  if($RestaurarStudioActual){Write-Host '[OK] Acceso original V1 restaurado en Pages. No se activo V2 ni se migraron datos. Comprueba con tu cuenta.'}
  else{Write-Host '[OK] SOLO Pages desplegado; Studio UI habilitada. Acceso a expedientes sujeto a autorizacion del Worker. Falta prueba con cuenta real.'}
 }else{Write-Host '[OK] SOLO Pages desplegado y revisado: inicio y /admin/citas OK; Worker y D1 sin cambios; Studio UI apagada.'}
}finally{
 Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_QA_MODE -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_QA_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_PROVIEW_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_UI_ENABLED -ErrorAction SilentlyContinue
 Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
 -or $cfg -notmatch '(?m)^database_id\s*=\s*"f134b175-6670-4a6a-8ce3-35d5b2c288c5"\s*
 Push-Location (Join-Path $root 'apps/web')
 try{
  & npx.cmd --yes wrangler@4.151.2 pages deploy dist --project-name energia-vital-web --branch main
  MustSucceed 'Fallo publicacion Pages. Revisar Cloudflare.'
 }finally{Pop-Location}
 foreach($path in @('/api/studio/v1/me','/api/studio/native/v1/me')){
  $response=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' ($site+$path)
  MustSucceed ('Fallo verificacion web '+$path)
  if("$response" -notmatch '^401\|application/json'){
   throw ("Pages YA se publico, pero "+$path+" no devolvio 401 JSON. Revisar rollback. HTTP: "+$response)
  }
  Write-Host "[OK] $path 401 JSON"
 }
 $withoutCookie=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/refresh" -H "Origin: $site" -H 'Content-Type: application/json' --data '{}'
 MustSucceed 'Fallo verificacion de sesion admin.'
 if("$withoutCookie".Trim() -ne '401'){throw 'Pages publicado pero session refresh no devuelve 401. Revisar binding ADMIN_SESSION_API y rollback.'}
 Write-Host '[OK] Refresh admin protegido: 401 sin cookie.'
 $homeStatus=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/"
 MustSucceed 'Fallo verificacion de inicio.'
 if("$homeStatus".Trim() -ne '200'){throw 'Pages YA se publico; inicio no responde 200. Revisar rollback.'}
 $adminDeep=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/admin/citas"
 MustSucceed 'Fallo verificacion de enlace directo admin.'
 if("$adminDeep".Trim() -ne '200'){throw 'Pages publicado pero /admin/citas no responde 200; revisar rollback.'}
 & node scripts/tests/production-public-sharing.cjs
 MustSucceed 'Pages YA se publico, pero la verificacion de publicaciones compartidas fallo. Revisar el diagnostico antes de reintentar.'
 if($studioVisible){
  $adminStudio=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' ($site+'/admin/ev-pro-studio')
  MustSucceed 'Fallo comprobacion ruta Studio admin'
  if("$adminStudio".Trim() -ne '200'){throw ('Pages publicado, pero ruta Studio admin no responde 200: '+$adminStudio)}
  # Pages may canonicalize /index.html to the directory URL. Verify the
  # actual engineering HTML, not merely a 200 from the SPA fallback.
  $target=Join-Path $tmp 'published-studio-index.html'
  $response=& curl.exe -sS --location --max-redirs 3 --proto-redir '=https' --max-time 30 -o $target -w '%{http_code}|%{url_effective}' ($site+'/studio-engineering/index.html?verify='+$head)
  MustSucceed 'Fallo comprobacion HTML Studio'
  if("$response" -notmatch '^200\|https://bnergiv\.com/studio-engineering/(index\.html)?(\?[^#]*)?\z'){throw ('Pages publicado, pero respuesta final Studio inesperada: '+$response)}
  $expected=(Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/studio-engineering/index.html')).Hash
  if((Get-FileHash -Algorithm SHA256 $target).Hash -ne $expected){throw 'Pages publicado, pero HTML Studio no coincide con el build.'}
  Write-Host '[OK] HTML Studio publicado: destino final y SHA256 comprobados.'
  # The commercial editor lives in Vite's JavaScript, not the engineering iframe.
  # Verify the actual SPA shell and the exact bundle containing this release marker.
  $shell=Join-Path $tmp 'published-admin-studio.html'
  $shellStatus=& curl.exe -sS --max-time 30 -o $shell -w '%{http_code}' ($site+'/admin/ev-pro-studio?verify='+$head)
  MustSucceed 'Fallo verificacion shell comercial.'
  if("$shellStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $shell).Hash -ne (Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/index.html')).Hash){throw 'Pages YA publicado, pero shell comercial no coincide con el build.'}
  $contractBundles=@($bundles | Where-Object {Select-String -LiteralPath $_.FullName -SimpleMatch 'contract-flow-2026-12-06.2' -Quiet})
  if($contractBundles.Count -lt 1){throw 'Falta el marcador de flujo contractual en el build.'}
  foreach($bundle in $contractBundles){
   if($bundle.Name -notmatch '^[A-Za-z0-9_.-]+\.js\z'){throw 'Nombre de bundle inesperado.'}
   $bundleTarget=Join-Path $tmp ('published-'+$bundle.Name)
   $bundleStatus=& curl.exe -sS --max-time 45 -o $bundleTarget -w '%{http_code}' ($site+'/assets/'+$bundle.Name+'?verify='+$head)
   MustSucceed 'Fallo verificacion bundle contractual.'
   if("$bundleStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $bundleTarget).Hash -ne (Get-FileHash -Algorithm SHA256 $bundle.FullName).Hash){throw 'Pages YA publicado, pero bundle contractual no coincide con el build.'}
  }
  Write-Host ('[OK] Flujo contractual publicado y comprobado por SHA256: contract-flow-2026-12-06.2; commit '+$head)
  if($RestaurarStudioActual){Write-Host '[OK] Acceso original V1 restaurado en Pages. No se activo V2 ni se migraron datos. Comprueba con tu cuenta.'}
  else{Write-Host '[OK] SOLO Pages desplegado; Studio UI habilitada. Acceso a expedientes sujeto a autorizacion del Worker. Falta prueba con cuenta real.'}
 }else{Write-Host '[OK] SOLO Pages desplegado y revisado: inicio y /admin/citas OK; Worker y D1 sin cambios; Studio UI apagada.'}
}finally{
 Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_QA_MODE -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_QA_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_PROVIEW_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_UI_ENABLED -ErrorAction SilentlyContinue
 Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
){throw 'D1 Studio no coincide con produccion.'}
  $sql="SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('engineering_v2_generations','engineering_v2_dossiers','engineering_v2_projects','engineering_v2_deleted_dossiers','engineering_v2_index_epochs','engineering_v2_heads','engineering_v2_receipts','engineering_v2_migration_evidence','engineering_v2_management','engineering_v2_deleted_projects','engineering_v2_global_heads','engineering_v2_global_receipts','engineering_v2_global_origin')) AS tables_ready,(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ('engineering_v2_record_initial','engineering_v2_record_revision','engineering_v2_global_insert','engineering_v2_global_update')) AS triggers_ready"
  $raw=& npx.cmd --yes wrangler@4.151.2 d1 execute evpro-sync-db --remote --config $workerConfig --json --command $sql
  MustSucceed 'No se pudo comprobar D1 Studio.'
  $row=@(($raw -join [Environment]::NewLine)|ConvertFrom-Json)[0].results[0]
  if([int]$row.tables_ready -ne 13 -or [int]$row.triggers_ready -ne 4){throw 'Studio V2 requiere 13 tablas y cuatro triggers; no publicar.'}
  # Capture the previous production deployment identifier before any upload.
  $beforeDeployments=@(((Read-PagesDeployments) -join [Environment]::NewLine)|ConvertFrom-Json)
  $previous=@($beforeDeployments | Where-Object {$_.Environment -eq 'Production' -and $_.Branch -eq 'main'})
  if($previous.Count -lt 1 -or [string]$previous[0].Id -notmatch '^[a-f0-9-]{36}
 Push-Location (Join-Path $root 'apps/web')
 try{
  & npx.cmd --yes wrangler@4.151.2 pages deploy dist --project-name energia-vital-web --branch main
  MustSucceed 'Fallo publicacion Pages. Revisar Cloudflare.'
 }finally{Pop-Location}
 foreach($path in @('/api/studio/v1/me','/api/studio/native/v1/me')){
  $response=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' ($site+$path)
  MustSucceed ('Fallo verificacion web '+$path)
  if("$response" -notmatch '^401\|application/json'){
   throw ("Pages YA se publico, pero "+$path+" no devolvio 401 JSON. Revisar rollback. HTTP: "+$response)
  }
  Write-Host "[OK] $path 401 JSON"
 }
 $withoutCookie=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/refresh" -H "Origin: $site" -H 'Content-Type: application/json' --data '{}'
 MustSucceed 'Fallo verificacion de sesion admin.'
 if("$withoutCookie".Trim() -ne '401'){throw 'Pages publicado pero session refresh no devuelve 401. Revisar binding ADMIN_SESSION_API y rollback.'}
 Write-Host '[OK] Refresh admin protegido: 401 sin cookie.'
 $homeStatus=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/"
 MustSucceed 'Fallo verificacion de inicio.'
 if("$homeStatus".Trim() -ne '200'){throw 'Pages YA se publico; inicio no responde 200. Revisar rollback.'}
 $adminDeep=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/admin/citas"
 MustSucceed 'Fallo verificacion de enlace directo admin.'
 if("$adminDeep".Trim() -ne '200'){throw 'Pages publicado pero /admin/citas no responde 200; revisar rollback.'}
 & node scripts/tests/production-public-sharing.cjs
 MustSucceed 'Pages YA se publico, pero la verificacion de publicaciones compartidas fallo. Revisar el diagnostico antes de reintentar.'
 if($studioVisible){
  $adminStudio=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' ($site+'/admin/ev-pro-studio')
  MustSucceed 'Fallo comprobacion ruta Studio admin'
  if("$adminStudio".Trim() -ne '200'){throw ('Pages publicado, pero ruta Studio admin no responde 200: '+$adminStudio)}
  # Pages may canonicalize /index.html to the directory URL. Verify the
  # actual engineering HTML, not merely a 200 from the SPA fallback.
  $target=Join-Path $tmp 'published-studio-index.html'
  $response=& curl.exe -sS --location --max-redirs 3 --proto-redir '=https' --max-time 30 -o $target -w '%{http_code}|%{url_effective}' ($site+'/studio-engineering/index.html?verify='+$head)
  MustSucceed 'Fallo comprobacion HTML Studio'
  if("$response" -notmatch '^200\|https://bnergiv\.com/studio-engineering/(index\.html)?(\?[^#]*)?\z'){throw ('Pages publicado, pero respuesta final Studio inesperada: '+$response)}
  $expected=(Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/studio-engineering/index.html')).Hash
  if((Get-FileHash -Algorithm SHA256 $target).Hash -ne $expected){throw 'Pages publicado, pero HTML Studio no coincide con el build.'}
  Write-Host '[OK] HTML Studio publicado: destino final y SHA256 comprobados.'
  # The commercial editor lives in Vite's JavaScript, not the engineering iframe.
  # Verify the actual SPA shell and the exact bundle containing this release marker.
  $shell=Join-Path $tmp 'published-admin-studio.html'
  $shellStatus=& curl.exe -sS --max-time 30 -o $shell -w '%{http_code}' ($site+'/admin/ev-pro-studio?verify='+$head)
  MustSucceed 'Fallo verificacion shell comercial.'
  if("$shellStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $shell).Hash -ne (Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/index.html')).Hash){throw 'Pages YA publicado, pero shell comercial no coincide con el build.'}
  $contractBundles=@($bundles | Where-Object {Select-String -LiteralPath $_.FullName -SimpleMatch 'contract-flow-2026-12-06.2' -Quiet})
  if($contractBundles.Count -lt 1){throw 'Falta el marcador de flujo contractual en el build.'}
  foreach($bundle in $contractBundles){
   if($bundle.Name -notmatch '^[A-Za-z0-9_.-]+\.js\z'){throw 'Nombre de bundle inesperado.'}
   $bundleTarget=Join-Path $tmp ('published-'+$bundle.Name)
   $bundleStatus=& curl.exe -sS --max-time 45 -o $bundleTarget -w '%{http_code}' ($site+'/assets/'+$bundle.Name+'?verify='+$head)
   MustSucceed 'Fallo verificacion bundle contractual.'
   if("$bundleStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $bundleTarget).Hash -ne (Get-FileHash -Algorithm SHA256 $bundle.FullName).Hash){throw 'Pages YA publicado, pero bundle contractual no coincide con el build.'}
  }
  Write-Host ('[OK] Flujo contractual publicado y comprobado por SHA256: contract-flow-2026-12-06.2; commit '+$head)
  if($RestaurarStudioActual){Write-Host '[OK] Acceso original V1 restaurado en Pages. No se activo V2 ni se migraron datos. Comprueba con tu cuenta.'}
  else{Write-Host '[OK] SOLO Pages desplegado; Studio UI habilitada. Acceso a expedientes sujeto a autorizacion del Worker. Falta prueba con cuenta real.'}
 }else{Write-Host '[OK] SOLO Pages desplegado y revisado: inicio y /admin/citas OK; Worker y D1 sin cambios; Studio UI apagada.'}
}finally{
 Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_QA_MODE -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_QA_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_PROVIEW_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_UI_ENABLED -ErrorAction SilentlyContinue
 Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
){throw 'No se pudo identificar el despliegue anterior; no publicar.'}
  $journal=Join-Path $env:USERPROFILE 'Respaldos-Energia-Vital'
  New-Item -ItemType Directory -Path $journal -Force|Out-Null
  $rollbackRecord=Join-Path $journal ('pages-previo-proview-'+[guid]::NewGuid().ToString('N')+'.json')
  [pscustomobject]@{candidate=$head;previousDeploymentId=[string]$previous[0].Id;recordedUtc=[DateTime]::UtcNow.ToString('o');scope='Pages only; never restore old D1 or reactivate V1 writes blindly'}|ConvertTo-Json|Set-Content -LiteralPath $rollbackRecord -Encoding UTF8
  Write-Host "[OK] Identificador previo de Pages conservado: $rollbackRecord"
 }
 Write-Host '[PUBLICANDO] Exclusivamente Pages energia-vital-web, rama de Pages main.'
 Push-Location (Join-Path $root 'apps/web')
 try{
  & npx.cmd --yes wrangler@4.151.2 pages deploy dist --project-name energia-vital-web --branch main
  MustSucceed 'Fallo publicacion Pages. Revisar Cloudflare.'
 }finally{Pop-Location}
 foreach($path in @('/api/studio/v1/me','/api/studio/native/v1/me')){
  $response=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}|%{content_type}' ($site+$path)
  MustSucceed ('Fallo verificacion web '+$path)
  if("$response" -notmatch '^401\|application/json'){
   throw ("Pages YA se publico, pero "+$path+" no devolvio 401 JSON. Revisar rollback. HTTP: "+$response)
  }
  Write-Host "[OK] $path 401 JSON"
 }
 $withoutCookie=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' -X POST "$site/api/admin-session/refresh" -H "Origin: $site" -H 'Content-Type: application/json' --data '{}'
 MustSucceed 'Fallo verificacion de sesion admin.'
 if("$withoutCookie".Trim() -ne '401'){throw 'Pages publicado pero session refresh no devuelve 401. Revisar binding ADMIN_SESSION_API y rollback.'}
 Write-Host '[OK] Refresh admin protegido: 401 sin cookie.'
 $homeStatus=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/"
 MustSucceed 'Fallo verificacion de inicio.'
 if("$homeStatus".Trim() -ne '200'){throw 'Pages YA se publico; inicio no responde 200. Revisar rollback.'}
 $adminDeep=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' "$site/admin/citas"
 MustSucceed 'Fallo verificacion de enlace directo admin.'
 if("$adminDeep".Trim() -ne '200'){throw 'Pages publicado pero /admin/citas no responde 200; revisar rollback.'}
 & node scripts/tests/production-public-sharing.cjs
 MustSucceed 'Pages YA se publico, pero la verificacion de publicaciones compartidas fallo. Revisar el diagnostico antes de reintentar.'
 if($studioVisible){
  $adminStudio=& curl.exe -sS --max-time 20 -o NUL -w '%{http_code}' ($site+'/admin/ev-pro-studio')
  MustSucceed 'Fallo comprobacion ruta Studio admin'
  if("$adminStudio".Trim() -ne '200'){throw ('Pages publicado, pero ruta Studio admin no responde 200: '+$adminStudio)}
  # Pages may canonicalize /index.html to the directory URL. Verify the
  # actual engineering HTML, not merely a 200 from the SPA fallback.
  $target=Join-Path $tmp 'published-studio-index.html'
  $response=& curl.exe -sS --location --max-redirs 3 --proto-redir '=https' --max-time 30 -o $target -w '%{http_code}|%{url_effective}' ($site+'/studio-engineering/index.html?verify='+$head)
  MustSucceed 'Fallo comprobacion HTML Studio'
  if("$response" -notmatch '^200\|https://bnergiv\.com/studio-engineering/(index\.html)?(\?[^#]*)?\z'){throw ('Pages publicado, pero respuesta final Studio inesperada: '+$response)}
  $expected=(Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/studio-engineering/index.html')).Hash
  if((Get-FileHash -Algorithm SHA256 $target).Hash -ne $expected){throw 'Pages publicado, pero HTML Studio no coincide con el build.'}
  Write-Host '[OK] HTML Studio publicado: destino final y SHA256 comprobados.'
  # The commercial editor lives in Vite's JavaScript, not the engineering iframe.
  # Verify the actual SPA shell and the exact bundle containing this release marker.
  $shell=Join-Path $tmp 'published-admin-studio.html'
  $shellStatus=& curl.exe -sS --max-time 30 -o $shell -w '%{http_code}' ($site+'/admin/ev-pro-studio?verify='+$head)
  MustSucceed 'Fallo verificacion shell comercial.'
  if("$shellStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $shell).Hash -ne (Get-FileHash -Algorithm SHA256 (Join-Path $root 'apps/web/dist/index.html')).Hash){throw 'Pages YA publicado, pero shell comercial no coincide con el build.'}
  $contractBundles=@($bundles | Where-Object {Select-String -LiteralPath $_.FullName -SimpleMatch 'contract-flow-2026-12-06.2' -Quiet})
  if($contractBundles.Count -lt 1){throw 'Falta el marcador de flujo contractual en el build.'}
  foreach($bundle in $contractBundles){
   if($bundle.Name -notmatch '^[A-Za-z0-9_.-]+\.js\z'){throw 'Nombre de bundle inesperado.'}
   $bundleTarget=Join-Path $tmp ('published-'+$bundle.Name)
   $bundleStatus=& curl.exe -sS --max-time 45 -o $bundleTarget -w '%{http_code}' ($site+'/assets/'+$bundle.Name+'?verify='+$head)
   MustSucceed 'Fallo verificacion bundle contractual.'
   if("$bundleStatus".Trim() -ne '200' -or (Get-FileHash -Algorithm SHA256 $bundleTarget).Hash -ne (Get-FileHash -Algorithm SHA256 $bundle.FullName).Hash){throw 'Pages YA publicado, pero bundle contractual no coincide con el build.'}
  }
  Write-Host ('[OK] Flujo contractual publicado y comprobado por SHA256: contract-flow-2026-12-06.2; commit '+$head)
  if($RestaurarStudioActual){Write-Host '[OK] Acceso original V1 restaurado en Pages. No se activo V2 ni se migraron datos. Comprueba con tu cuenta.'}
  else{Write-Host '[OK] SOLO Pages desplegado; Studio UI habilitada. Acceso a expedientes sujeto a autorizacion del Worker. Falta prueba con cuenta real.'}
 }else{Write-Host '[OK] SOLO Pages desplegado y revisado: inicio y /admin/citas OK; Worker y D1 sin cambios; Studio UI apagada.'}
}finally{
 Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_QA_MODE -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_QA_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_PROVIEW_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_V2_PRODUCTION_ENABLED -ErrorAction SilentlyContinue
 Remove-Item Env:VITE_STUDIO_UI_ENABLED -ErrorAction SilentlyContinue
 Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
