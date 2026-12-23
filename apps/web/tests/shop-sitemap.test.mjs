import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/sitemap.xml.js';

const origin = 'https://bnergiv.com';
const fixed = ['/', '/catalogo', '/servicios', '/galeria', '/asesor-solar'];
const endpoint = origin + '/sitemap.xml';
function call(fetch, method = 'GET', url = endpoint, waitUntil) {
  const request = new Request(url, {method, headers: {Cookie: 'example=1', Authorization: 'Bearer test'}});
  return onRequest({request, env: {ADMIN_SESSION_API: {fetch}}, waitUntil});
}
function respond(request, records = [], more = false) {
  const url = new URL(request.url);
  return Response.json({[url.pathname.split('/').pop()]: records, page: Number(url.searchParams.get('page')), has_more: more});
}
const locations = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);

test('Anonymous sitemap uses only approved routes and active public IDs across pages', async () => {
  const requests = [];
  const fetch = async request => {
    const url = new URL(request.url);
    requests.push(url);
    assert.equal(request.method, 'GET');
    assert.equal(url.origin, origin);
    assert.equal(request.headers.get('Cookie'), null);
    assert.equal(request.headers.get('Authorization'), null);
    assert.equal(request.redirect, 'manual');
    assert.equal(url.searchParams.get('page_size'), '200');
    assert.match(url.pathname, /^\/api\/public\/(products|services|gallery)$/);
    if (url.pathname.endsWith('products') && url.searchParams.get('page') === '1') {
      return respond(request, [
        {id:'solar-48',is_active:1,notes:'private field'}, {id:'solar-48',is_active:1},
        {id:'draft',is_active:0}, {id:'inactive'}, {id:'test</loc>',is_active:true},
        {id:'../admin',is_active:1}, {id:'abc&token=1',is_active:1}, {id:'',is_active:1}
      ], true);
    }
    return respond(request, [{id:'ref_1', is_active:true}]);
  };
  const res = await call(fetch, 'GET', 'https://example.org/sitemap.xml?next=/admin');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Content-Type'), /^application\/xml/);
  const xml = await res.text();
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  assert.deepEqual(locations(xml), [...fixed, '/catalogo?product=solar-48', '/catalogo?product=ref_1',
    '/servicios?service=ref_1', '/galeria?project=ref_1'].map(path => origin + path));
  assert.doesNotMatch(xml, /example|private|draft|admin|carrito|token|lastmod/);
  assert.equal(requests.length, 4);
});

test('Empty collections are valid, HEAD has no body and POST never queries the API', async () => {
  const empty = async r => respond(r);
  assert.deepEqual(locations(await (await call(empty)).text()), fixed.map(p => origin + p));
  const head = await call(empty, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  const post = await call(null, 'POST');
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
});

test('A missing service, HTML, an unbounded page loop or bad data cannot replace the sitemap', async () => {
  for (const fetch of [undefined, async () => new Response('login'), async () => Response.json({}),
    async () => new Response('unavailable', {status: 503}), async r => respond(r,[{id:'loop',is_active:1}],true)]) {
    const res = await call(fetch);
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('retry-after'), '300');
    assert.equal(res.body, null);
  }
});

test('One short shared cache entry ignores cookies and query parameters', async t => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  t.after(() => { if (saved) Object.defineProperty(globalThis, 'caches', saved); else delete globalThis.caches; });
  let cached;
  Object.defineProperty(globalThis, 'caches', {configurable:true, value:{default:{
    async match(key) { assert.equal(key.url,endpoint); return cached?.clone(); },
    async put(key,value) { assert.equal(key.url,endpoint); cached = value; }
  }}});
  const one = await call(async r => respond(r), 'GET', endpoint + '?a=1', () => {});
  const two = await call(null);
  assert.equal(two.status, 200);
  assert.equal(two.headers.get('Cache-Control'), 'public, max-age=300');
  assert.equal(await one.text(), await two.text());
  assert.equal((await call(null, 'HEAD')).body, null);
});

test('Robots discovery and private page exclusions are present in Pages assets', () => {
  const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  assert.equal(read('robots.txt').trim(), 'User-agent: *\nAllow: /\n\nSitemap: ' + endpoint);
  const config = JSON.parse(read('_routes.json'));
  assert.ok(config.include.includes('/sitemap.xml'));
  const headers = read('_headers');
  const rules = headers.split('\n').filter(line => line.startsWith('/'));
  assert.equal(rules.length, new Set(rules).size, 'Do not shadow an existing Pages rule');
  assert.match(headers.split('/proview/*').at(-1), /Content-Security-Policy: .*script-src 'self'/);
  for (const path of ['/admin','/admin/*','/perfil','/entrar','/carrito','/evpro/*','/proview/*']) {
    assert.ok(headers.includes(path + '\n  X-Robots-Tag: noindex'));
  }
});
