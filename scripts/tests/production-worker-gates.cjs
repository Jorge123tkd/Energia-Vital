// Live read-only smoke checks for the DEPLOYED Bonaire Worker.
// Uses GET only, no secrets or credentials, and no D1/R2 mutations.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const root = resolve(__dirname, '../..');
const worker = 'https://energia-vital-api.astrustrus.workers.dev';
const config = readFileSync(resolve(root, 'apps/api/wrangler.toml'), 'utf8');
const warehouseSource = readFileSync(resolve(root, 'apps/api/src/routes/warehouse.ts'), 'utf8');
const financeSource = readFileSync(resolve(root, 'apps/api/src/routes/business-finance.ts'), 'utf8');

async function getJson(path, expectedStatus) {
  const response = await fetch(worker + path, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20000)
  });
  assert.ok((Array.isArray(expectedStatus)?expectedStatus:[expectedStatus]).includes(response.status), path + ': unexpected HTTP status '+response.status);
  assert.match(response.headers.get('content-type') || '', /^application\/json/i, path + ': JSON response expected');
  assert.equal(response.headers.get('location'), null, path + ': redirects forbidden');
  const body = await response.json();
  assert.ok(body && typeof body === 'object' && !Array.isArray(body), path + ': JSON object expected');
  return {...body,httpStatus:response.status};
}

test('The production Worker responds to read-only health checks', async () => {
  const health = await getJson('/health', 200);
  assert.equal(health.status, 'ok');
  assert.equal(health.service, 'energia-vital-api');
});

test('Enterprise warehouse gate matches approved release; finance remains closed', async () => {
  assert.match(warehouseSource, /WAREHOUSE_ENABLED\s*!==\s*'true'/);
  assert.match(financeSource, /BUSINESS_FINANCE_ENABLED\s*!==\s*'true'/);
  assert.match(warehouseSource, /requireAdminAuth/);
  assert.match(financeSource, /requireAdminAuth/);
  assert.doesNotMatch(config, /^WAREHOUSE_ENABLED\s*=\s*["']true["']/m);
  assert.doesNotMatch(config, /^BUSINESS_FINANCE_ENABLED\s*=\s*["']true["']/m);
  const expectation=process.env.BONAIRE_EXPECT_WAREHOUSE_ENABLED;
  assert.ok(expectation===undefined||['true','false'].includes(expectation),'Invalid release expectation');
  const warehouse = await getJson('/api/warehouse/items', expectation===undefined?[401,503]:expectation==='true'?401:503);
  const enabled=warehouse.httpStatus===401;
  assert.equal(typeof warehouse.error, 'string');
  const finance = await getJson('/api/business-finance/payables', 503);
  assert.equal(typeof finance.error, 'string');
  console.log('[OK] Warehouse '+(enabled?'enabled; anonymous access denied':'closed')+'; finance gate remains closed.');
});
