import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../../apps/web/functions/sitemap.xml.js';
import {checkSitemap} from './verificar-sitemap.mjs';

const robots = readFileSync(new URL('../../apps/web/public/robots.txt',import.meta.url),'utf8');
const demo = async request => {
  const url = new URL(request.url);
  const key = url.pathname.split('/').pop();
  const page = Number(url.searchParams.get('page'));
  return Response.json({[key]:[{id:'example-'+page,is_active:1}], page, has_more:page === 1});
};
const handler = () => onRequest({request:new Request('https://bnergiv.com/sitemap.xml'),
  env:{ADMIN_SESSION_API:{fetch:demo}}});
const fixture = (xml, txt = robots) => async (url, init) => {
  assert.equal(init.headers, undefined);
  assert.equal(init.redirect, 'error');
  if (url === 'https://bnergiv.com/robots.txt') return new Response(txt);
  if (url === 'https://bnergiv.com/sitemap.xml') return new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
  assert.match(url, /^https:\/\/bnergiv\.com\/api\/public\//);
  return demo(new Request(url));
};

test('Public preflight and deployed check count paginated records plus the five sections',async()=>{
  const xml = await (await handler()).text();
  assert.equal(await checkSitemap(false, fixture(null)),11);
  assert.equal(await checkSitemap(true, fixture(xml)),11);
  assert.equal(await checkSitemap(true, fixture(xml,'User-agent: AnotherBot\nDisallow: /\n'+robots)),11);
});
test('Reject a login response, wrong domain, private pages and duplicates',async()=>{
  const xml = await (await handler()).text();
  await assert.rejects(checkSitemap(true,async()=>new Response('<html>Login</html>')));
  for(const change of [xml.replace('bnergiv.com','example.org'),xml.replace('/catalogo','/admin'),
    xml.replace('/servicios','/catalogo'), xml.replace('?service=','?token='), '<html>Login</html>']){
    await assert.rejects(checkSitemap(true,fixture(change)));
  }
});
test('Rejects robots.txt without a usable sitemap directive',async()=>{
  const xml = await (await handler()).text();
  await assert.rejects(checkSitemap(true,fixture(xml,'User-agent: *')));
  await assert.rejects(checkSitemap(true,fixture(xml,robots.replace('Allow: /','Disallow: /'))));
});
