/* Not My Coin: the lookup and the statement file. No page code in here, so the tests can load it in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NotMyCoin = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = 13;
  const FILE = 'COIN.md';

  const PROGRAM = {
    fees: 'pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ',
    token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    ata: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
    metadata: 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s'
  };
  const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const GITHUB = 2; // pump.fun's number for GitHub
  const SHARING = [216, 74, 9, 0, 56, 140, 93, 75];
  const SOCIAL = [139, 96, 53, 17, 42, 169, 206, 150];
  const SOCIAL_SIZE = 179;
  const MAX_PAYEES = 10;
  const LIST_LIMIT = 50; // coins shown straight away; the rest come when asked for
  const SITE = 'https://lifeboatlabs.github.io/not-my-coin/';

  class LookupError extends Error {
    constructor(code, message, detail) { super(message); this.name = 'LookupError'; this.code = code; this.detail = detail || ''; }
  }

  // ---------- bytes ----------
  const utf8 = (s) => new TextEncoder().encode(s);
  function concat(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function toBase58(bytes) {
    let n = 0n;
    for (const b of bytes) n = n * 256n + BigInt(b);
    let s = '';
    while (n > 0n) { s = ALPHABET[Number(n % 58n)] + s; n /= 58n; }
    for (const b of bytes) { if (b !== 0) break; s = '1' + s; }
    return s;
  }
  function fromBase58(text) {
    let n = 0n;
    for (const c of text) {
      const i = ALPHABET.indexOf(c);
      if (i < 0) return null;
      n = n * 58n + BigInt(i);
    }
    const out = [];
    while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; }
    for (const c of text) { if (c !== '1') break; out.unshift(0); }
    return Uint8Array.from(out);
  }
  function fromBase64(text) {
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function isAddress(text) {
    if (typeof text !== 'string' || text.length < 32 || text.length > 44) return false;
    const b = fromBase58(text);
    return !!b && b.length === 32;
  }

  // ---------- sha256 (kept in here so the page works without a secure context) ----------
  const K = (() => {
    const k = [];
    const isPrime = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
    for (let n = 2; k.length < 64; n++) if (isPrime(n)) { const r = Math.cbrt(n); k.push(((r - Math.floor(r)) * 4294967296) | 0); }
    return k;
  })();
  function sha256(msg) {
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const size = Math.ceil((msg.length + 9) / 64) * 64;
    const buf = new Uint8Array(size);
    buf.set(msg);
    buf[msg.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(size - 4, msg.length * 8);
    const w = new Int32Array(64);
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let at = 0; at < size; at += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getInt32(at + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) | 0;
      }
      let [a, b, c, d, e, f, g, x] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (x + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        x = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, c, d, e, f, g, x].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
    }
    const out = new Uint8Array(32);
    const o = new DataView(out.buffer);
    h.forEach((v, i) => o.setInt32(i * 4, v));
    return out;
  }

  // ---------- program addresses ----------
  const P = (1n << 255n) - 19n;
  const mod = (a) => ((a % P) + P) % P;
  function pow(b, e) {
    let r = 1n;
    b = mod(b);
    while (e > 0n) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; e >>= 1n; }
    return r;
  }
  const D = mod(-121665n * pow(121666n, P - 2n));
  function onCurve(bytes) {
    let y = 0n;
    for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 127 : bytes[i]);
    y = mod(y);
    const yy = (y * y) % P;
    const u = mod(yy - 1n), v = mod(D * yy + 1n);
    // u/v is a square exactly when u*v is
    const chi = pow(u * v, (P - 1n) / 2n);
    return chi === 0n || chi === 1n;
  }
  function programAddress(seeds, program) {
    const tail = [fromBase58(program), utf8('ProgramDerivedAddress')];
    for (let bump = 255; bump >= 0; bump--) {
      const hash = sha256(concat([...seeds, Uint8Array.of(bump), ...tail]));
      if (!onCurve(hash)) return toBase58(hash);
    }
    throw new Error('No program address found');
  }
  const feeAccount = (githubId) => programAddress([utf8('social-fee-pda'), utf8(String(githubId)), Uint8Array.of(GITHUB)], PROGRAM.fees);
  const splitAccount = (mint) => programAddress([utf8('sharing-config'), fromBase58(mint)], PROGRAM.fees);
  const tokenAccount = (owner, mint) => programAddress([fromBase58(owner), fromBase58(PROGRAM.token), fromBase58(mint)], PROGRAM.ata);
  const metadataAccount = (mint) => programAddress([utf8('metadata'), fromBase58(PROGRAM.metadata), fromBase58(mint)], PROGRAM.metadata);

  // ---------- account layouts, from pump.fun's published IDL ----------
  const startsWith = (bytes, head) => bytes.length >= head.length && head.every((b, i) => bytes[i] === b);
  const viewOf = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  function readSplit(bytes) {
    if (!startsWith(bytes, SHARING) || bytes.length < 80) return null;
    const v = viewOf(bytes);
    const n = v.getUint32(76, true);
    if (n > MAX_PAYEES || bytes.length < 80 + n * 34) return null;
    const payees = [];
    for (let i = 0; i < n; i++) {
      const at = 80 + i * 34;
      payees.push({ address: toBase58(bytes.subarray(at, at + 32)), bps: v.getUint16(at + 32, true) });
    }
    return { active: bytes[10] === 1, mint: toBase58(bytes.subarray(11, 43)), locked: bytes[75] === 1, payees };
  }
  function readFeeAccount(bytes) {
    if (!startsWith(bytes, SOCIAL) || bytes.length < 14) return null;
    const v = viewOf(bytes);
    const len = v.getUint32(10, true);
    if (len > 20 || bytes.length < 39 + len) return null;
    const at = 14 + len;
    return {
      userId: new TextDecoder().decode(bytes.subarray(14, at)),
      platform: bytes[at],
      claimed: Number(v.getBigUint64(at + 1, true)) / 1e9,
      lastClaimed: Number(v.getBigUint64(at + 9, true)) || null,
      claimedUsdc: Number(v.getBigUint64(at + 17, true)) / 1e6
    };
  }
  function readMetadataName(bytes) {
    if (bytes.length < 69) return null;
    const v = viewOf(bytes);
    const read = (at, max) => {
      if (at + 4 > bytes.length) return null;
      const len = v.getUint32(at, true);
      if (len > max || at + 4 + len > bytes.length) return null;
      return { text: new TextDecoder().decode(bytes.subarray(at + 4, at + 4 + len)).replace(/\0/g, '').trim(), end: at + 4 + len };
    };
    const name = read(65, 64);
    const symbol = name && read(name.end, 32);
    return name && symbol ? { name: name.text, symbol: symbol.text } : null;
  }

  // Finds fee records that name this address in one of the ten payee places.
  const coinSearch = (address, slot) => [PROGRAM.fees, {
    encoding: 'base64', dataSlice: { offset: 0, length: 0 },
    filters: [{ memcmp: { offset: 0, bytes: toBase58(Uint8Array.from(SHARING)) } }, { memcmp: { offset: 80 + 34 * slot, bytes: address } }]
  }];

  // ---------- what people type ----------
  const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
  const REPO = /^[\w.-]{1,100}$/;
  function parseQuery(raw) {
    let q = String(raw || '').trim();
    const coinLink = q.match(/pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/i);
    if (coinLink && isAddress(coinLink[1])) return { kind: 'coin', mint: coinLink[1] };
    q = q.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^@/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
    if (isAddress(q)) return { kind: 'coin', mint: q };
    const [owner, repo] = q.split('/');
    if (LOGIN.test(owner || '')) {
      const name = (repo || '').replace(/\.git$/, '');
      if (!name) return { kind: 'dev', login: owner, repo: null };
      if (REPO.test(name) && name !== '.' && name !== '..') return { kind: 'dev', login: owner, repo: name };
    }
    return null;
  }

  // A coin or project inside a longer message, such as one shared from a phone. Ordinary words are never taken for names.
  function findIn(text) {
    for (const word of String(text || '').split(/\s+/)) {
      const q = /pump\.fun\/|github\.com\//i.test(word) || isAddress(word) ? parseQuery(word) : null;
      if (q) return q;
    }
    return null;
  }

  // The bookmark button. It runs on someone else's page, so it only reads the page and opens ours.
  // If the page could be about more than one coin it asks, because checking the wrong one is worse than checking none.
  function buttonCode(site) {
    const run = function (site) {
      const any = /[1-9A-HJ-NP-Za-km-z]{32,44}/, pump = /[1-9A-HJ-NP-Za-km-z]{28,40}pump(?![0-9A-Za-z])/g;
      const url = location.href;
      let coin = (String(getSelection()).trim().match(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/) || [])[0];
      if (!coin && /(^|\.)pump\.fun$/.test(location.hostname)) coin = (location.pathname.match(any) || [])[0];
      if (!coin) coin = (url.match(pump) || [])[0];
      if (!coin) {
        const links = [...document.querySelectorAll('a[href]')].map((a) => a.href).join(' ');
        const found = new Set((document.body.innerText + ' ' + links).match(pump) || []);
        if (found.size === 1) coin = [...found][0];
      }
      const to = site + (coin ? '?q=' + coin : '?which=1');
      if (!window.open(to, '_blank')) location.href = to;
    };
    return `(${run.toString().replace(/\s+/g, ' ')})(${JSON.stringify(site)})`;
  }
  const bookmark = (site = SITE) => 'javascript:void ' + encodeURIComponent(buttonCode(site));

  // A server address, or just a Helius key on its own.
  function parseServer(raw) {
    const v = String(raw || '').trim().replace(/^["']|["']$/g, '');
    if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) return 'https://mainnet.helius-rpc.com/?api-key=' + v;
    try { const u = new URL(/^[\w-]+(\.[\w-]+)+\//.test(v) ? 'https://' + v : v); return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : null; }
    catch (e) { return null; }
  }

  // ---------- the statement file ----------
  const STATUS = { 'mine': 'mine', 'known': 'known', 'not mine': 'not-mine' };
  const FEES = ['claiming', 'not claiming', 'undecided'];
  function readStatement(text) {
    if (typeof text !== 'string' || text.length > 20000 || !/^not-my-coin:\s*1\s*$/im.test(text)) return null;
    const s = { others: null, fees: null, updated: null, coins: {} };
    for (const line of text.split(/\r?\n/)) {
      let m;
      if ((m = line.match(/^any other coin:\s*not mine\s*$/i))) s.others = 'not-mine';
      else if ((m = line.match(/^fees:\s*(.+?)\s*$/i)) && FEES.includes(m[1].toLowerCase())) s.fees = m[1].toLowerCase();
      else if ((m = line.match(/^updated:\s*(\d{4}-\d{2}-\d{2})\s*$/i))) s.updated = m[1];
      else if ((m = line.match(/^coin:\s*(\S+)\s+(mine|known|not mine)\s*$/i)) && isAddress(m[1])) {
        const status = STATUS[m[2].toLowerCase()];
        s.coins[m[1]] = s.coins[m[1]] && s.coins[m[1]] !== status ? 'unclear' : status;
      }
    }
    return s;
  }
  function statementOn(statement, mint) {
    if (!statement) return 'silent';
    return Object.prototype.hasOwnProperty.call(statement.coins, mint) ? statement.coins[mint] : statement.others || 'silent';
  }
  function writeStatement({ login, coins = [], fees = 'undecided', date }) {
    const mine = coins.filter((c) => c.status === 'mine');
    const known = coins.filter((c) => c.status === 'known');
    const lines = [`# Coins and ${login}`, ''];
    if (!mine.length && !known.length) lines.push('I have not made or approved any coin or token. If one uses my name or my projects, it is not mine.');
    else {
      if (mine.length) lines.push(`I made or approved the coin${mine.length > 1 ? 's' : ''} marked "mine" below.`);
      if (known.length) lines.push(`I know about the coin${known.length > 1 ? 's' : ''} marked "known" below, but I did not make ${known.length > 1 ? 'them' : 'it'} and I do not run ${known.length > 1 ? 'them' : 'it'}.`);
      lines.push('Any other coin using my name or my projects is not mine.');
    }
    lines.push('');
    if (fees === 'claiming') lines.push('I claim the creator fees that traders send to my GitHub account. That does not mean I recommend buying a coin.', '');
    if (fees === 'not claiming') lines.push('I do not claim creator fees from any coin.', '');
    lines.push('```', 'not-my-coin: 1', `Updated: ${date}`);
    for (const c of coins) lines.push(`Coin: ${c.mint} ${c.status === 'not-mine' ? 'not mine' : c.status}`);
    lines.push('Any other coin: not mine', `Fees: ${fees}`, '```', '');
    lines.push('Checked by [Not My Coin](https://lifeboatlabs.github.io/not-my-coin/).', '');
    return lines.join('\n');
  }

  // ---------- what a README already says ----------
  // Picks out whole paragraphs about crypto coins, word for word. It never decides what they mean.
  function readmeLines(text, coins = []) {
    if (typeof text !== 'string') return [];
    const plain = text.slice(0, 400000).replace(/\r/g, '').replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1.*$/gm, '\n\n').replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<\/?(p|div|br|h\d|li|tr|td|table|ul|ol|blockquote|details|summary)\b[^>]*>/gi, '\n\n').replace(/<[^>\n]{1,500}>/g, '');
    const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const names = coins.map((c) => String(c.symbol || '').replace(/^\$/, '')).filter((s) => s.length > 1);
    const ticker = names.length ? new RegExp('\\$(' + [...new Set(names)].map(escape).join('|') + ')(?![\\w])', 'i') : null;
    const out = [];
    for (const part of plain.split(/\n\s*\n|\n(?=\s*(?:[-*+]|\d+\.|#{1,6})\s)/)) {
      const t = part.split('\n').map((l) => l.replace(/^\s*(>\s*)+/, '').replace(/^\s*(?:[-*+]|\d+\.|#{1,6})\s+/, '').replace(/^\[![A-Z]+\]\s*$/, '')).join(' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
      const about = coins.some((c) => t.includes(c.mint)) || (ticker && ticker.test(t)) || /\bmeme ?-?coins?\b/i.test(t)
        || (/\bpump\.?fun\b/i.test(t) && /\b(coins?|tokens?)\b/i.test(t))
        || (/\b(no|not|never|any|official)\b[^.!?]{0,40}\b(coin|token|cryptocurrency)s?\b/i.test(t) && /\b(crypto\w*|solana|coin)\b/i.test(t));
      if (about && t.length > 12 && !out.includes(t)) out.push(t);
    }
    return out;
  }
  // Long paragraphs stop at the end of a sentence, so a cut never changes what was said without showing it.
  function shorten(t, max = 420) {
    if (t.length <= max) return t;
    const end = Math.max(...['. ', '! ', '? '].map((e) => t.lastIndexOf(e, max)));
    return (end > 80 ? t.slice(0, end + 1) : t.slice(0, max)) + ' …';
  }
  // A coin called "Tube Haus" is probably about a project called tube-haus or tubehaus. Most common names first.
  function likelyProjects(coins) {
    const n = new Map();
    for (const c of coins) for (const raw of new Set([c.name, c.symbol])) {
      const s = String(raw || '').toLowerCase().replace(/^\$/, '').trim();
      for (const r of new Set([s.replace(/\s+/g, '-'), s.replace(/\s+/g, '')])) if (REPO.test(r) && !/^\.+$/.test(r)) n.set(r, (n.get(r) || 0) + 1);
    }
    return [...n].sort((a, b) => b[1] - a[1]).map(([r]) => r);
  }

  // The file that turns on alerts. Each person gets a different time of day, so they don't all check at once.
  function writeWatch(random = Math.random()) {
    const minute = Math.floor(random * 24 * 60);
    return ['name: Coin watch', '# Opens an issue here if someone makes a pump.fun coin that pays this account.', '# Delete this file to stop. More: https://github.com/LifeboatLabs/not-my-coin#alerts', 'on:', '  schedule:',
      `    - cron: '${minute % 60} ${Math.floor(minute / 60)} * * *'`, '  workflow_dispatch:', 'permissions:', '  issues: write', 'jobs:', '  watch:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: LifeboatLabs/not-my-coin@main', ''].join('\n');
  }

  // A picture for a README that links to the live answer. It never says "mine": the page does that, from the file.
  function writeBadge({ login, stance = 'none' }) {
    const [file, words] = stance === 'none' ? ['not-mine', 'No coin is mine'] : ['which-coins', 'See which coins are mine'];
    return `[![${words}](${SITE}badges/${file}.svg)](${SITE}?q=${login})`;
  }

  // ---------- talking to Solana and GitHub ----------
  function client({ rpc, fetch: fetchFn, timeoutMs = 25000 }) {
    const doFetch = fetchFn || ((...a) => fetch(...a));
    async function get(url, options) {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), timeoutMs);
      try { return await doFetch(url, { ...options, signal: stop.signal }); }
      finally { clearTimeout(timer); }
    }
    const servers = [].concat(rpc);
    const best = {}; // which server last answered each kind of question
    async function ask(server, method, params, tries = 4) {
      const host = new URL(server).hostname; // never the whole address: it can hold a key
      const fail = (code, message, why) => new LookupError(code, message, `${host}: ${why}`);
      let res;
      try {
        res = await get(server, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      } catch (e) { throw fail('SOLANA_DOWN', 'The Solana server did not answer.', e && e.name === 'AbortError' ? 'took too long' : 'no answer'); }
      if (res.status === 429 && tries > 1) { await new Promise((r) => setTimeout(r, (5 - tries) * 1000)); return ask(server, method, params, tries - 1); }
      if (res.status === 429) throw fail('SOLANA_BUSY', 'The Solana server is too busy.', 'too many requests (429)');
      if (res.status === 401 || res.status === 403) throw fail('SOLANA_BUSY', 'The Solana server turned this request away.', `not allowed (${res.status})`);
      let body = null;
      try { body = await res.json(); } catch (e) { /* handled below */ }
      if (!res.ok || !body || body.error || !('result' in body)) throw fail('SOLANA_REFUSED', 'The Solana server could not answer this kind of question.', body && body.error ? `error ${String(body.error.code).slice(0, 12)}` : `status ${res.status}`);
      return body.result;
    }
    async function call(method, params) {
      const order = best[method] ? [best[method], ...servers.filter((x) => x !== best[method])] : servers;
      let last;
      for (const server of order) {
        try { const r = await ask(server, method, params); best[method] = server; return r; }
        catch (e) { last = e; }
      }
      throw last;
    }
    async function github(path) {
      let res;
      try { res = await get('https://api.github.com' + path, { headers: { accept: 'application/vnd.github+json' } }); }
      catch (e) { throw new LookupError('GITHUB_DOWN', 'GitHub did not answer.'); }
      if (res.status === 404) return null;
      if (res.status === 403 || res.status === 429) throw new LookupError('GITHUB_BUSY', 'GitHub only allows so many lookups an hour from one connection.');
      if (!res.ok) throw new LookupError('GITHUB_DOWN', 'GitHub did not answer.');
      const u = await res.json();
      return { id: String(u.id), login: u.login, type: u.type };
    }
    async function accounts(addresses, options = { encoding: 'base64' }) {
      const out = [];
      for (let i = 0; i < addresses.length; i += 100) {
        const r = await call('getMultipleAccounts', [addresses.slice(i, i + 100), options]);
        out.push(...r.value);
      }
      return out;
    }
    const bytesOf = (a) => (a && Array.isArray(a.data) ? fromBase64(a.data[0]) : null);
    const ownedByFees = (a) => !!a && a.owner === PROGRAM.fees;

    // Can this server do the coin search? Asks one small, real question.
    const probe = () => call('getProgramAccounts', coinSearch(feeAccount(1), 0));

    // Does this account have the profile project a statement goes in? null means no, undefined means we couldn't tell.
    async function profileBranch(login) {
      try {
        const res = await get(`https://api.github.com/repos/${login}/${login}`, { headers: { accept: 'application/vnd.github+json' } });
        if (res.status === 404) return null;
        return res.ok ? (await res.json()).default_branch || 'main' : undefined;
      } catch (e) { return undefined; }
    }

    // A repo's own statement comes first, then the account's.
    async function statement(login, repo) {
      const places = [...(repo ? [repo] : []), login, '.github'];
      for (const place of [...new Set(places)]) {
        let res;
        try { res = await get(`https://raw.githubusercontent.com/${login}/${encodeURIComponent(place)}/HEAD/${FILE}`); }
        catch (e) { throw new LookupError('GITHUB_DOWN', 'GitHub did not answer.'); }
        if (res.status === 404) continue;
        if (!res.ok) throw new LookupError('GITHUB_BUSY', 'GitHub would not show the statement file.');
        const parsed = readStatement(await res.text());
        if (parsed) return { ...parsed, url: `https://github.com/${login}/${place}/blob/HEAD/${FILE}` };
      }
      return null;
    }

    // Looks for lines about coins in an account's own READMEs. Only ever an extra: it never fails the lookup.
    async function readmes(login, coins, repo) {
      const places = [...new Set([repo, login, ...likelyProjects(coins)].filter(Boolean).map((r) => r.toLowerCase()))].slice(0, 7);
      const found = await Promise.all(places.map(async (place) => {
        try {
          const res = await get(`https://raw.githubusercontent.com/${login}/${encodeURIComponent(place)}/HEAD/README.md`);
          if (!res.ok) return null;
          return { repo: `${login}/${place}`, url: `https://github.com/${login}/${place}#readme`, lines: readmeLines(await res.text(), coins).slice(0, 2).map((t) => shorten(t)) };
        } catch (e) { return null; }
      }));
      return found.filter(Boolean);
    }

    async function names(mints) {
      const found = {};
      if (!mints.length) return found;
      try {
        const parsed = await accounts(mints, { encoding: 'jsonParsed' });
        const classic = [];
        parsed.forEach((a, i) => {
          const info = a && a.data && a.data.parsed && a.data.parsed.info;
          const ext = info && (info.extensions || []).find((e) => e.extension === 'tokenMetadata');
          if (ext && ext.state) found[mints[i]] = { name: String(ext.state.name || ''), symbol: String(ext.state.symbol || '') };
          else classic.push(mints[i]);
        });
        if (classic.length) {
          const meta = await accounts(classic.map(metadataAccount));
          meta.forEach((a, i) => { const b = bytesOf(a); const n = b && readMetadataName(b); if (n) found[classic[i]] = n; });
        }
      } catch (e) { /* names are a nicety: carry on with addresses */ }
      return found;
    }

    function feeSummary(account, stable, deposit) {
      const b = ownedByFees(account) ? bytesOf(account) : null;
      const f = b && readFeeAccount(b);
      if (!f) return null;
      const s = bytesOf(stable);
      return {
        ...f,
        waiting: Math.max(0, account.lamports - deposit) / 1e9,
        waitingUsdc: s && s.length >= 72 ? Number(viewOf(s).getBigUint64(64, true)) / 1e6 : 0
      };
    }

    async function developer(login, repo) {
      const user = await github('/users/' + encodeURIComponent(login));
      if (!user) throw new LookupError('NO_USER', `There is no GitHub account called ${login}.`);
      const address = feeAccount(user.id);
      const [pair, deposit, said] = await Promise.all([
        accounts([address, tokenAccount(address, USDC)]),
        call('getMinimumBalanceForRentExemption', [SOCIAL_SIZE]),
        statement(user.login, repo).catch(() => undefined)
      ]);
      return { kind: 'dev', user, repo: repo || null, address, fees: feeSummary(pair[0], pair[1], deposit), statement: said };
    }

    // Coins that name this fee account in any of the ten payee places.
    async function coinsPaying(address, onStep) {
      const at = new Map();
      for (let i = 0; i < MAX_PAYEES; i += 2) {
        const pair = await Promise.all([i, i + 1].map((slot) => call('getProgramAccounts', coinSearch(address, slot))));
        pair.flat().forEach((r) => at.set(r.pubkey, true));
        if (onStep) onStep((i + 2) / MAX_PAYEES);
      }
      const keys = [...at.keys()].sort();
      return { total: keys.length, coins: await describe(address, keys.slice(0, LIST_LIMIT)), rest: keys.slice(LIST_LIMIT) };
    }

    // The coin, share and lock behind each fee record.
    async function describe(address, keys) {
      const raw = keys.length ? await accounts(keys, { encoding: 'base64', dataSlice: { offset: 0, length: 420 } }) : [];
      const splits = raw.map((a) => (ownedByFees(a) ? readSplit(bytesOf(a)) : null)).filter(Boolean);
      const named = await names(splits.map((s) => s.mint));
      return splits.map((s) => ({
        mint: s.mint, locked: s.locked, active: s.active, ...(named[s.mint] || { name: '', symbol: '' }),
        bps: s.payees.filter((p) => p.address === address).reduce((n, p) => n + p.bps, 0)
      }));
    }

    async function coin(mint) {
      const [account, mintAccount] = await accounts([splitAccount(mint), mint]);
      if (!mintAccount) throw new LookupError('NO_COIN', 'There is no coin at that address on Solana.');
      const named = (await names([mint]))[mint] || { name: '', symbol: '' };
      const split = ownedByFees(account) ? readSplit(bytesOf(account)) : null;
      if (!split) return { kind: 'coin', mint, ...named, split: null, payees: [] };
      const raw = await accounts(split.payees.map((p) => p.address));
      const payees = await Promise.all(split.payees.map(async (p, i) => {
        const b = ownedByFees(raw[i]) ? bytesOf(raw[i]) : null;
        const f = b && readFeeAccount(b);
        if (!f || f.platform !== GITHUB) return { ...p, kind: 'wallet' };
        if (!/^\d+$/.test(f.userId)) return { ...p, kind: 'broken', userId: f.userId };
        const claimed = f.claimed > 0 || f.claimedUsdc > 0;
        let user;
        try { user = await github('/user/' + f.userId); }
        catch (e) { return { ...p, kind: 'github', userId: f.userId, user: null, claimed, statement: undefined, says: 'unknown' }; } // GitHub is busy, but the split is still right
        if (!user) return { ...p, kind: 'gone', userId: f.userId };
        const said = await statement(user.login).catch(() => undefined);
        const says = said === undefined ? 'unknown' : statementOn(said, mint);
        return { ...p, kind: 'github', userId: f.userId, user, claimed, statement: said, says, readmes: says === 'silent' ? await readmes(user.login, [{ mint, ...named }]) : [] };
      }));
      return { kind: 'coin', mint, ...named, split: { locked: split.locked, active: split.active }, payees };
    }

    // "It says it's for owner/repo": does the money go there, and what does the owner say?
    async function project(result, login, repo) {
      const user = await github('/users/' + encodeURIComponent(login));
      if (!user) throw new LookupError('NO_USER', `There is no GitHub account called ${login}.`);
      const said = await statement(user.login, repo);
      return { user, repo: repo || null, paid: result.payees.some((p) => p.kind === 'github' && p.userId === user.id), statement: said, says: statementOn(said, result.mint), readmes: said ? [] : await readmes(user.login, [result], repo) };
    }

    return { developer, coinsPaying, describe, readmes, coin, project, statement, profileBranch, probe };
  }

  // One answer for the whole coin. It only ever repeats what developers have said.
  function verdict(result, project) {
    if (project) return project.says;
    const says = result.payees.filter((p) => p.kind === 'github').map((p) => p.says);
    if (!says.length) return 'no-developer';
    for (const v of ['not-mine', 'unclear', 'unknown']) if (says.includes(v)) return v;
    if (says.every((v) => v === 'mine')) return 'mine';
    if (says.every((v) => v === 'mine' || v === 'known')) return 'known';
    return 'silent';
  }

  return {
    VERSION, FILE, PROGRAM, USDC, LIST_LIMIT, LookupError, client, verdict, parseQuery, findIn, readmeLines, shorten, likelyProjects, buttonCode, bookmark, parseServer, isAddress,
    readStatement, writeStatement, writeBadge, writeWatch, statementOn, readSplit, readFeeAccount, readMetadataName,
    feeAccount, splitAccount, tokenAccount, metadataAccount, sha256, toBase58, fromBase58, onCurve
  };
});
