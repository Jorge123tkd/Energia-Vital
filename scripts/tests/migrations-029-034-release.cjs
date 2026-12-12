'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const expected=['029_commercial_tariffs.sql','030_residential_survey.sql','031_quote_decisions.sql','032_service_contracts.sql','033_service_execution.sql','034_service_delivery.sql'];
const migrations=fs.readdirSync(path.join(root,'apps/api/migrations')).filter(x=>/^0(2[9]|3[0-4])_/.test(x)).sort();
assert.deepEqual(migrations,expected);
const qa=read('scripts/migrar-bonaire-qa-029-034.ps1');
assert.match(qa,/energia-vital-qa-db/);
assert.match(qa,/MIGRAR_SOLO_QA_029_034/);
assert.match(qa,/34\/34/);
assert.doesNotMatch(qa,/energia-vital-db --remote|wrangler deploy|pages deploy|r2 object put/);
const backup=read('scripts/respaldo-d1-029-034.ps1');
assert.match(backup,/28 -or \[int\]\$r\.last_id -ne 28/);
assert.match(backup,/--crear-28/);
assert.match(backup,/Remove-Item -LiteralPath \$sql -Force/);
assert.doesNotMatch(backup,/migrations apply|wrangler deploy|pages deploy|r2 object put/);
const usb=read('scripts/verificar-respaldo-usb-029-034.ps1');
for(const s of ['Get-Partition','Get-Disk','BusType','Get-FileHash','--verificar-28'])assert.ok(usb.includes(s));
const prod=read('scripts/migrar-bonaire-029-034.ps1');
for(const s of ['energia-vital-qa-db','energia-vital-db','MIGRAR_BONAIRE_029_034_CON_RESPALDO_USB','--verificar-28','migrations apply'])assert.ok(prod.includes(s));
assert.match(prod,/qa\.total -ne 34/);
assert.match(prod,/prod\.total -ne 28/);
assert.match(prod,/BusType/);
assert.doesNotMatch(prod,/wrangler deploy|pages deploy|r2 object put/);
const worker=read('scripts/publicar-solo-worker-bonaire.ps1');
assert.match(worker,/r\.total -ne 36/);
assert.match(worker,/r\.residential_flow -ne 9/);
const pages=read('scripts/pages-publicacion-controlada.ps1');
assert.match(pages,/\$total -ne 36 -or \$last -ne 36/);
const deploy=read('.github/workflows/deploy.yml');
assert.match(deploy,/Number\(row\?\.migrations\) !== 36/);
assert.match(deploy,/count !== 25/);
assert.match(prod,/\[switch\]\$SoloRespaldoLocal/);
assert.match(prod,/MIGRAR_BONAIRE_029_034_CON_RESPALDO_LOCAL/);
assert.match(prod,/\$age -gt 24/);
assert.match(prod,/--verificar-28 \$source\.FullName/);
assert.match(prod,/if\(\$SoloRespaldoLocal\)\{\s*Verify-LocalBackup/);
assert.match(prod,/if\(\$confirm -cne \$requiredConfirmation\)/);
console.log('PASS release 029-036: QA first, encrypted restore test required (USB or explicitly local), schema gates 36/36, no implicit deploy.');

const qa35=read('scripts/migrar-bonaire-qa-035.ps1'),prod35=read('scripts/migrar-bonaire-035.ps1'),backup35=read('scripts/respaldo-d1-035.ps1');
for(const v of [qa35,prod35]){assert.match(v,/035_editable_commercial_drafts\.sql/);assert.match(v,/editable_column/);assert.match(v,/Is-35/);assert.doesNotMatch(v,/wrangler deploy|pages deploy|r2 object put/);}
assert.match(qa35,/MIGRAR_SOLO_QA_035/);assert.match(prod35,/MIGRAR_BONAIRE_035_CON_RESPALDO_LOCAL/);assert.match(prod35,/--verificar-34/);assert.match(backup35,/--crear-34/);
assert.match(worker,/editable_column -ne 1/);assert.match(pages,/editable_column -ne 1/);assert.match(deploy,/Number\(row\?\.editable_column\) !== 1/);
const qa36=read('scripts/migrar-bonaire-qa-036.ps1'),prod36=read('scripts/migrar-bonaire-036.ps1'),backup36=read('scripts/respaldo-d1-036.ps1');
for(const v of [qa36,prod36,backup36]){assert.match(v,/036_studio_quote_revision_bindings\.sql/);assert.match(v,/studio_quote_revision_bindings/);assert.doesNotMatch(v,/wrangler deploy|pages deploy|r2 object put/);}
assert.match(qa36,/MIGRAR_SOLO_QA_036/);assert.match(prod36,/MIGRAR_BONAIRE_036_CON_RESPALDO_LOCAL/);assert.match(prod36,/MIGRAR_BONAIRE_036_CON_RESPALDO_USB/);assert.match(prod36,/--verificar-/);assert.match(backup36,/--crear-/);
const migration36=read('apps/api/migrations/036_studio_quote_revision_bindings.sql');
for(const token of ['studio_quote_revision_bindings','studio_quote_revision_binding_insert_guard','studio_quote_revision_binding_update_guard','studio_quote_revision_binding_delete_guard','studio_quote_revision_binding_cleanup'])assert.ok(migration36.includes(token));
assert.match(worker,/r\.migration36 -ne 1/);assert.match(worker,/r\.revision_bindings -ne 1/);assert.match(worker,/r\.revision_binding_triggers -ne 4/);assert.match(pages,/migration36/);assert.match(pages,/revision_binding_triggers -ne 4/);assert.match(deploy,/migration36/);assert.match(deploy,/revision_binding_triggers/);


 // All current release scripts must fail closed on Git native errors.
 for(const path of ["scripts/migrar-bonaire-qa-036.ps1","scripts/migrar-bonaire-036.ps1","scripts/pages-publicacion-controlada.ps1","scripts/publicar-solo-worker-bonaire.ps1","scripts/respaldo-d1-036.ps1","scripts/publicar-produccion.ps1"]){
  const script=read(path);
  assert.match(script,/function Invoke-CheckedGit\s*\{\s*\$output = & git @args\s*\$code = \$LASTEXITCODE\s*if\(\$code -ne 0\)\{throw /,path);
  assert.match(script,/Invoke-CheckedGit status --porcelain/,path);
  assert.doesNotMatch(script,/\bgit (?:branch|status|rev-parse)\b/,path);
 }
 console.log('PASS current release scripts reject native Git errors');
