/* A small helper for the public site: passes Not My Coin's few questions to a Solana server and keeps the key out of the page.
   It refuses everything else, so nobody can use it as a free server for something different. */
const FEES = 'pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ';
const SPLIT_HEAD = 'dBH23jPD3C6';
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function allowed(q, splitHead) {
  if (!q || q.jsonrpc !== '2.0' || !Array.isArray(q.params)) return false;
  const p = q.params;
  if (q.method === 'getMinimumBalanceForRentExemption') return p.length === 1 && p[0] === 179;
  if (q.method === 'getMultipleAccounts') return p.length === 2 && Array.isArray(p[0]) && p[0].length > 0 && p[0].length <= 100 && p[0].every((a) => typeof a === 'string' && ADDRESS.test(a));
  if (q.method === 'getProgramAccounts') {
    const o = p[1] || {}, f = o.filters;
    return p.length === 2 && p[0] === FEES && !!o.dataSlice && o.dataSlice.length === 0 && Array.isArray(f) && f.length === 2
      && !!f[0].memcmp && f[0].memcmp.offset === 0 && f[0].memcmp.bytes === splitHead
      && !!f[1].memcmp && f[1].memcmp.offset >= 80 && f[1].memcmp.offset <= 386 && (f[1].memcmp.offset - 80) % 34 === 0
      && typeof f[1].memcmp.bytes === 'string' && ADDRESS.test(f[1].memcmp.bytes);
  }
  return false;
}

// A simple limit for when no Cloudflare limit is set up. Each copy of the helper counts for itself, so it's approximate.
const seen = new Map();
function tooMany(who, now) {
  if (seen.size > 5000) seen.clear();
  const s = seen.get(who);
  if (!s || now - s.since > 60000) { seen.set(who, { since: now, n: 1 }); return false; }
  s.n += 1;
  return s.n > 150;
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin') || '';
    const site = env.SITE || 'https://lifeboatlabs.github.io';
    const headers = { 'access-control-allow-origin': site, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST', vary: 'origin', 'content-type': 'application/json' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST' || origin !== site) return new Response('{"error":"not allowed"}', { status: 403, headers });
    const text = await request.text();
    let q = null;
    if (text.length < 8000) try { q = JSON.parse(text); } catch (e) { /* refused below */ }
    if (!allowed(q, SPLIT_HEAD)) return new Response('{"error":"not allowed"}', { status: 403, headers });
    const who = request.headers.get('cf-connecting-ip') || 'unknown';
    if (env.LIMIT ? !(await env.LIMIT.limit({ key: who })).success : tooMany(who, Date.now())) return new Response('{"error":"slow down"}', { status: 429, headers });
    if (!env.RPC_URL) return new Response('{"error":"RPC_URL is not set"}', { status: 500, headers });
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: q.method, params: q.params });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
    const key = new Request('https://cache.not-my-coin/' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''));
    const cache = globalThis.caches && caches.default;
    const hit = cache && await cache.match(key);
    if (hit) return new Response(hit.body, { status: 200, headers });
    let res;
    try { res = await fetch(env.RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body }); }
    catch (e) { return new Response('{"error":"no answer"}', { status: 502, headers }); }
    const answer = await res.text();
    if (cache && res.ok && !answer.includes('"error"')) ctx.waitUntil(cache.put(key, new Response(answer, { headers: { 'cache-control': `max-age=${q.method === 'getProgramAccounts' ? 600 : 60}` } })));
    return new Response(answer, { status: res.status === 429 ? 429 : res.ok ? 200 : 502, headers });
  }
};
