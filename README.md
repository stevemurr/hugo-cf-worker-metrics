# hugo-cf-worker-metrics

Self-hosted page view analytics for Hugo sites using Cloudflare Workers + KV. No server, no third-party scripts, no monthly bill.

## What's in here

```
worker.js                        # Cloudflare Worker that counts page views
wrangler.toml                    # Wrangler config for deploying the Worker
layouts/partials/analytics.html  # Hugo partial that fires the tracking request
static/stats.html                # Optional dashboard page
```

## Setup

### 1. Create a KV namespace

```bash
npx wrangler kv:namespace create COUNTERS
```

This prints a namespace ID. Paste it into `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "COUNTERS"
id = "your-namespace-id-here"
```

### 2. Deploy the Worker

```bash
npx wrangler deploy
```

This gives you a URL like `https://site-metrics.your-subdomain.workers.dev`. Note it down.

### 3. Add the Hugo partial

Copy `layouts/partials/analytics.html` into your Hugo site's `layouts/partials/` directory. Replace the Worker URL with your own:

```html
<script>
  (function() {
    fetch('https://site-metrics.your-subdomain.workers.dev/track?page=' +
      encodeURIComponent(window.location.pathname))
      .catch(function() {});
  })();
</script>
```

Then include it in your base layout (`layouts/_default/baseof.html`) before `</head>`:

```html
{{ partial "analytics.html" . }}
</head>
```

### 4. Verify it works

Open your site in an incognito window. In DevTools > Network, you should see a request to `/track` returning JSON:

```json
{ "page": "/about", "count": 1 }
```

## Usage examples

### Track page views (default behavior)

Every page load automatically sends a request to the Worker. The Worker stores a separate counter per page path in KV:

```
KV key: "/blog/my-post"    -> value: "42"
KV key: "/about"            -> value: "7"
KV key: "/"                 -> value: "153"
```

### Query a page's view count with curl

```bash
curl "https://site-metrics.your-subdomain.workers.dev/track?page=/blog/my-post"
# {"page":"/blog/my-post","count":43}
```

### Use a custom domain

If you've added a custom domain to your Worker (e.g., `stats.yoursite.com`), just update the URL in the Hugo partial:

```html
fetch('https://stats.yoursite.com/track?page=' +
  encodeURIComponent(window.location.pathname))
```

### Only track in production

Wrap the fetch in an environment check so local dev doesn't pollute your counts:

```html
<script>
  (function() {
    if (window.location.hostname === 'yoursite.com') {
      fetch('https://site-metrics.your-subdomain.workers.dev/track?page=' +
        encodeURIComponent(window.location.pathname))
        .catch(function() {});
    }
  })();
</script>
```

### Track additional metadata

Extend the Worker to accept more query params. For example, to log referrers:

```javascript
async function handleRequest(request) {
  const url = new URL(request.url);
  if (url.pathname !== '/track') {
    return new Response('Not found', { status: 404 });
  }

  const page = url.searchParams.get('page') || '/';
  const referrer = url.searchParams.get('ref') || 'direct';

  // Increment page counter
  const raw = await env.COUNTERS.get(page);
  const next = (raw ? Number(raw) : 0) + 1;
  await env.COUNTERS.put(page, String(next));

  // Store referrer data as JSON
  const refKey = `ref:${page}`;
  const refData = JSON.parse(await env.COUNTERS.get(refKey) || '{}');
  refData[referrer] = (refData[referrer] || 0) + 1;
  await env.COUNTERS.put(refKey, JSON.stringify(refData));

  return new Response(JSON.stringify({ page, count: next }), {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
```

Then update the Hugo partial:

```html
fetch('https://site-metrics.your-subdomain.workers.dev/track?page=' +
  encodeURIComponent(window.location.pathname) +
  '&ref=' + encodeURIComponent(document.referrer))
```

## Limitations

- **KV is eventually consistent.** Two simultaneous requests might read the same value and both write +1, losing a count. For a personal blog this doesn't matter. Use Durable Objects if you need exact counts.
- **No unique visitor tracking.** KV stores raw page view counts. If you need uniques, you'd need something like a Bloom filter or Durable Objects.
- **Free tier limits.** 100k KV reads and 1k KV writes per day. More than enough for most blogs. See [Cloudflare's pricing](https://developers.cloudflare.com/workers/platform/pricing/) if you need more.

## License

MIT
