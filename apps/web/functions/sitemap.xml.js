// Only anonymous, published content. Never use request parameters, cookies or API-supplied URLs.
const origin = 'https://bnergiv.com';
const sections = ['/', '/catalogo', '/servicios', '/galeria', '/asesor-solar'];
const collections = [
  ['products', '/catalogo', 'product'],
  ['services', '/servicios', 'service'],
  ['gallery', '/galeria', 'project']
];
const headers = {
  'Content-Type': 'application/xml; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'public, max-age=300'
};

async function list(binding, [resource, path, parameter], signal, budget) {
  const locations = [];
  for (let page = 1; ; page++) {
    if (signal.aborted || --budget.remaining < 0) throw Error('Incomplete sitemap');
    const endpoint = origin + '/api/public/' + resource + '?page=' + page + '&page_size=200';
    const response = await binding.fetch(new Request(endpoint, {
      headers: {Accept: 'application/json'}, redirect: 'manual', signal
    }));
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw Error('Public list unavailable');
    }
    const data = await response.json();
    const rows = data[resource];
    if (!Array.isArray(rows) || rows.length > 200 || data.page !== page ||
        typeof data.has_more !== 'boolean' || (data.has_more && !rows.length)) {
      throw Error('Unexpected page');
    }
    for (const row of rows) {
      if (row?.is_active !== 1 && row?.is_active !== true) continue;
      if (typeof row.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(row.id)) continue;
      locations.push(path + '?' + parameter + '=' + row.id);
    }
    if (!data.has_more) return locations;
  }
}

async function generate(binding, signal) {
  // Allow room for the edge cache in the Pages request budget. Never return a truncated page.
  const budget = {remaining: 45};
  const groups = await Promise.all(collections.map(group => list(binding, group, signal, budget)));
  // The only variable values are restricted to unreserved characters above.
  const paths = new Set([...sections, ...groups.flat()]);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    Array.from(paths, path => '  <url><loc>' + origin + path + '</loc></url>').join('\n') +
    '\n</urlset>\n';
}

export async function onRequest({request, env, waitUntil}) {
  const head = request.method === 'HEAD';
  if (!head && request.method !== 'GET') return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
  const url = new URL(request.url);
  if (url.pathname !== '/sitemap.xml') return new Response(null, {status: 404});
  const cache = url.origin === origin && globalThis.caches?.default;
  const key = new Request(origin + '/sitemap.xml');
  if (cache) {
    const hit = await cache.match(key).catch(() => null);
    if (hit) return head ? new Response(null, {headers: hit.headers}) : hit;
  }
  const controller = new AbortController();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Timeout')), 12000);
    });
    const xml = await Promise.race([generate(env.ADMIN_SESSION_API, controller.signal), timeout]);
    if (cache && waitUntil) waitUntil(cache.put(key, new Response(xml, {headers})).catch(() => {}));
    return new Response(head ? null : xml, {headers});
  } catch {
    // A temporary error must not tell crawlers that the catalog has disappeared.
    return new Response(null, {status: 503, headers: {'Retry-After': '300', 'Cache-Control': 'no-store'}});
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
