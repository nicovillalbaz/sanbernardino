const origin = 'https://sanber.top';
const pages = new Set([
  '/', '/index.html', '/actividades.html', '/lugares.html', '/negocios.html',
  '/profesionales.html', '/mapa.html', '/historia.html', '/creditos.html',
  '/service-worker.js', '/manifest.webmanifest', '/robots.txt', '/sitemap.xml',
]);
const asset = /^\/assets\/(?:[a-z0-9_-][a-z0-9_.-]*\/)*[a-z0-9_-][a-z0-9_.-]*\.(?:css|js|png|svg|avif|webp|jpe?g|ico|gif|woff2?|json)$/i;
const edgeTtl = 900;
const noIndex = {'X-Robots-Tag': 'noindex'};

function send(response, state, method, path) {
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex');
  headers.set('X-Sanber-CDN', state);
  headers.delete('Set-Cookie');
  if (path.startsWith('/assets/images/')) {
    headers.set('Cache-Control', 'public, max-age=86400');
  } else if (/\.[a-f0-9]{12}\.(?:css|js)$/.test(path)) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    headers.set('Cache-Control', 'no-cache');
  }
  return new Response(method === 'HEAD' ? null : response.body, {
    status: response.status, headers,
  });
}

export async function onRequest({request, waitUntil}) {
  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(null, {status: 405, headers: {...noIndex, Allow: 'GET, HEAD'}});
  }
  const url = new URL(request.url);
  const path = url.pathname;
  if (!pages.has(path) && !asset.test(path)) {
    return new Response(null, {status: 404, headers: noIndex});
  }

  // San Ber filtra en el navegador y sirve los mismos bytes para todas las consultas.
  url.search = '';
  const key = new Request(url);
  const cache = caches.default;
  const saved = await cache.match(key);
  if (saved) return send(saved, 'HIT', method, path);

  let response;
  try {
    response = await fetch(origin + path, {
      headers: {'User-Agent': 'Mozilla/5.0 SanBer-preview', 'Accept-Encoding': 'identity'},
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return new Response(null, {status: 502, headers: noIndex});
  }
  if (response.status !== 200) return new Response(null, {status: 404, headers: noIndex});

  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'public, max-age=' + edgeTtl);
  headers.delete('Set-Cookie');

  const cacheable = new Response(response.body, {headers});
  waitUntil(cache.put(key, cacheable.clone()).catch(error => console.error('cache.put', error.message)));
  return send(cacheable, 'MISS', method, path);
}
