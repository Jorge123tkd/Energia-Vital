// Public HTTP checks. No Cloudflare account, token or cookies in these requests.
import {check} from './control.mjs';
const domain = 'https://bnergiv.com';
const sections = ['/', '/catalogo', '/servicios', '/galeria', '/asesor-solar'];
const resources = ['products','services','gallery'];
const paths = ['/catalogo?product=', '/servicios?service=', '/galeria?project='];

export async function checkSitemap(active, fetcher = fetch) {
  const get = async (path, type) => {
    const r = await fetcher(domain + path, {redirect:'error', signal:AbortSignal.timeout(20000)});
    check(r.status === 200 && r.headers.get('content-type')?.split(';')[0] === type,
      'Respuesta inesperada en ' + path + ' (HTTP ' + r.status + ').');
    return r;
  };
  if (!active) {
    const planned = new Set(sections);
    let remaining = 45;
    for (const [index,key] of resources.entries()) {
      for (let page = 1; ; page++) {
        check(remaining-- > 0, 'Demasiadas páginas en las listas públicas.');
        const response = await get('/api/public/' + key + '?page=' + page + '&page_size=200','application/json');
        const data = await response.json();
        check(data.page === page && typeof data.has_more === 'boolean' && Array.isArray(data[key]) &&
          data[key].length <= 200 && (!data.has_more || data[key].length > 0), 'Lista incompatible ' + key);
        for (const item of data[key]) {
          check((item.is_active === 1 || item.is_active === true) && typeof item.id === 'string' &&
            /^[a-zA-Z0-9_-]{1,128}$/.test(item.id), 'Revisar un identificador público de ' + key);
          planned.add(paths[index] + item.id);
        }
        if (!data.has_more) break;
      }
    }
    return planned.size;
  }

  const robots = await (await get('/robots.txt','text/plain')).text();
  // Cloudflare may prepend exclusions for other robots. Only inspect rules applicable to Google.
  const groups = robots.replace(/#.*$/gm,'').split(/(?=^User-agent:)/mi);
  const restricted = groups.some(group => /^User-agent:[ \t]*(?:\*|Googlebot)\s*$/mi.test(group) &&
    /^Disallow:[ \t]*\/(?:sitemap\.xml|\*)?[ \t]*$/mi.test(group));
  check(/^Sitemap:\s*https:\/\/bnergiv\.com\/sitemap\.xml\s*$/mi.test(robots) &&
    !restricted, 'Revisa robots.txt en el dominio.');
  const xml = await (await get('/sitemap.xml','application/xml')).text();
  const lines = xml.trim().split(/\r?\n/);
  check(lines.shift() === '<?xml version="1.0" encoding="UTF-8"?>' &&
    lines.shift() === '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' &&
    lines.pop() === '</urlset>', 'La respuesta no es el mapa XML previsto.');
  const urls = new Set();
  for (const line of lines) {
    const path = line.trim().match(/^<url><loc>https:\/\/bnergiv\.com(\/[^<]*)<\/loc><\/url>$/)?.[1];
    check(path && (sections.includes(path) || paths.some(prefix =>
      path.startsWith(prefix) && /^[a-zA-Z0-9_-]{1,128}$/.test(path.slice(prefix.length)))),
      'Hay una dirección no permitida en el sitemap.');
    check(!urls.has(path), 'El sitemap contiene una dirección repetida.');
    urls.add(path);
  }
  check(sections.every(path => urls.has(path)), 'Faltan páginas principales en el sitemap.');
  return urls.size;
}
