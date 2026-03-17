addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request))
});

async function handleRequest(request) {
  const url = new URL(request.url);

  if (url.pathname !== '/track') {
    return new Response('Not found', { status: 404 });
  }

  const page = url.searchParams.get('page') || '/';

  // Get current count from KV, default to 0
  const raw = await env.COUNTERS.get(page);
  const current = raw ? Number(raw) : 0;
  const next = current + 1;

  await env.COUNTERS.put(page, String(next));

  return new Response(JSON.stringify({ page, count: next }), {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
