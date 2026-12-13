import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const html=readFileSync(join(dist,'proview/index.html'),'utf8');
const headers=readFileSync(join(dist,'_headers'),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(m=>m[1]);
assert.ok(scripts.length>0,'Editor must use bundled scripts');
assert.ok(!/<script\b[^>]*>\s*[^\s<]/i.test(html),'No inline executable script under CSP');
for(const src of scripts){assert.match(src,/^\/assets\/[A-Za-z0-9_.-]+\.js$/);assert.ok(existsSync(join(dist,src.slice(1))))}
assert.match(headers,/\/proview\/\*[\s\S]*connect-src 'none'[\s\S]*frame-ancestors 'self'/);
assert.ok(!existsSync(join(dist,'tests/fixtures')));
const assets=readdirSync(join(dist,'assets')).filter(n=>n.endsWith('.js'));
const js=assets.map(n=>readFileSync(join(dist,'assets',n),'utf8'));
assert.ok(js.some(s=>s.includes('proview-initialize')&&s.includes('proview-review')));
assert.ok(!js.some(s=>s.includes('synthetic.qa.only')||s.includes('QA sintética')));
console.log('PASS: real production build contains canonical ProView, local assets and CSP; no synthetic harness. No deploy.');
