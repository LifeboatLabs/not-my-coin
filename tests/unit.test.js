/* node tests/unit.test.js (no dependencies) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const core = require('../core.js');
const fx = require('./fixtures.json');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const bytes = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const addr = () => core.toBase58(new Uint8Array(crypto.randomBytes(32)));

test('sha256 matches Node', () => {
  for (let i = 0; i < 200; i++) { const b = crypto.randomBytes(i); assert.deepEqual(Buffer.from(core.sha256(b)), crypto.createHash('sha256').update(b).digest()); }
});
test('addresses match pump.fun’s official SDK', () => {
  for (const x of fx.githubFeeAddresses) assert.equal(core.feeAccount(x.id), x.address);
  for (const x of fx.splitAddresses) assert.equal(core.splitAccount(x.mint), x.address);
});
test('accounts made with pump.fun’s published layout read back exactly', () => {
  for (const x of fx.splits) assert.deepEqual(core.readSplit(bytes(x.data)), x.want);
  for (const x of fx.feeAccounts) assert.deepEqual(core.readFeeAccount(bytes(x.data)), x.want);
});
test('damaged or unrelated accounts are refused, not guessed', () => {
  const b = bytes(fx.splits[2].data);
  assert.equal(core.readSplit(b.slice(0, 90)), null);
  const wrong = b.slice(); wrong[0] ^= 1; assert.equal(core.readSplit(wrong), null);
  const many = b.slice(); many[76] = 200; assert.equal(core.readSplit(many), null);
  assert.equal(core.readFeeAccount(b), null);
  assert.equal(core.readFeeAccount(new Uint8Array(0)), null);
  assert.equal(core.readMetadataName(new Uint8Array(80).fill(255)), null);
});
test('what people type', () => {
  const mint = fx.splitAddresses[0].mint;
  const dev = (login, repo = null) => ({ kind: 'dev', login, repo });
  assert.deepEqual(core.parseQuery(' @octocat '), dev('octocat'));
  assert.deepEqual(core.parseQuery('https://github.com/octocat/Hello-World.git?x=1#y'), dev('octocat', 'Hello-World'));
  assert.deepEqual(core.parseQuery('github.com/octocat/'), dev('octocat'));
  assert.deepEqual(core.parseQuery(mint), { kind: 'coin', mint });
  assert.deepEqual(core.parseQuery(`https://pump.fun/coin/${mint}?ref=1`), { kind: 'coin', mint });
  for (const bad of ['', '  ', '-bad', 'bad-', 'a--b', 'has space', 'a/..', 'x'.repeat(40), '<script>', null]) assert.equal(core.parseQuery(bad), null, String(bad));
});
test('a statement survives being written and read', () => {
  const [a, b, c] = [addr(), addr(), addr()];
  const text = core.writeStatement({ login: 'octocat', date: '2026-12-21', fees: 'not claiming', coins: [{ mint: a, status: 'known' }, { mint: b, status: 'mine' }] });
  const s = core.readStatement(text);
  assert.equal(s.fees, 'not claiming'); assert.equal(s.updated, '2026-12-21');
  assert.equal(core.statementOn(s, a), 'known'); assert.equal(core.statementOn(s, b), 'mine'); assert.equal(core.statementOn(s, c), 'not-mine');
  assert.deepEqual(core.readStatement(text.replace(/\n/g, '\r\n')), s);
  assert.match(core.writeStatement({ login: 'x', date: '2026-12-21' }), /not made or approved any coin/);
});
test('statements that are missing, vague or contradictory never count as approval', () => {
  const a = addr();
  assert.equal(core.readStatement('My coin is great, buy it'), null);
  assert.equal(core.readStatement('not-my-coin: 1\n' + 'x'.repeat(20001)), null);
  assert.equal(core.statementOn(null, a), 'silent');
  assert.equal(core.statementOn(core.readStatement('not-my-coin: 1'), a), 'silent');
  assert.equal(core.statementOn(core.readStatement(`not-my-coin: 1\nCoin: ${a} mine\nCoin: ${a} not mine`), a), 'unclear');
  assert.equal(core.statementOn(core.readStatement(`not-my-coin: 1\nCoin: ${a} probably mine`), a), 'silent');
  assert.equal(core.statementOn(core.readStatement('not-my-coin: 1'), 'constructor'), 'silent');
});
test('the overall answer takes the most careful reading', () => {
  const r = (...says) => ({ payees: says.map((s) => ({ kind: 'github', says: s })) });
  assert.equal(core.verdict(r('mine')), 'mine');
  assert.equal(core.verdict(r('mine', 'known')), 'known');
  assert.equal(core.verdict(r('mine', 'silent')), 'silent');
  assert.equal(core.verdict(r('mine', 'not-mine')), 'not-mine');
  assert.equal(core.verdict(r('mine', 'unknown')), 'unknown');
  assert.equal(core.verdict({ payees: [{ kind: 'wallet' }] }), 'no-developer');
  assert.equal(core.verdict(r('mine'), { says: 'not-mine' }), 'not-mine');
});

// ---------- a pretend Solana and GitHub ----------
const b58 = (a) => core.fromBase58(a);
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
function splitData(mint, payees, locked = true) {
  const b = Buffer.concat([Buffer.from([216, 74, 9, 0, 56, 140, 93, 75, 1, 2, 1]), b58(mint), b58(addr()), Buffer.from([locked ? 1 : 0]), u32(payees.length), ...payees.flatMap(([a, bps]) => [b58(a), u16(bps)])]);
  return Buffer.concat([b, Buffer.alloc(1024 - b.length)]);
}
const feeData = (id, platform = 2, claimed = 0) => Buffer.concat([Buffer.from([139, 96, 53, 17, 42, 169, 206, 150, 1, 1]), u32(id.length), Buffer.from(id), Buffer.from([platform]), u64(claimed), u64(claimed ? 1766000000 : 0), u64(0), Buffer.alloc(120 + 20 - id.length)]);
function world() {
  const w = { accounts: {}, files: {}, users: { octocat: { id: 583231, login: 'octocat', type: 'User' } }, status: {} };
  w.put = (a, data, lamports = 1e6, owner = core.PROGRAM.fees) => { w.accounts[a] = { data, lamports, owner }; };
  w.fetch = async (url, o) => {
    const reply = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => String(body) });
    if (url.startsWith('https://api.github.com')) {
      if (w.status.github) return reply(w.status.github, {});
      const [, kind, key] = url.match(/com\/(users?)\/(.+)$/);
      const u = Object.values(w.users).find((x) => (kind === 'users' ? x.login.toLowerCase() === key.toLowerCase() : String(x.id) === key));
      return u ? reply(200, u) : reply(404, {});
    }
    if (url.startsWith('https://raw.')) { const f = w.files[url.replace('https://raw.githubusercontent.com/', '')]; return f ? reply(200, f) : reply(404, ''); }
    const { method, params } = JSON.parse(o.body);
    if (w.status[method]) return reply(w.status[method], {});
    const give = (a, opt) => a && { lamports: a.lamports, owner: a.owner, data: a.parsed && opt.encoding === 'jsonParsed' ? a.parsed : [Buffer.from(opt.dataSlice ? a.data.subarray(0, opt.dataSlice.length) : a.data).toString('base64'), 'base64'] };
    if (method === 'getMinimumBalanceForRentExemption') return reply(200, { result: 1000000 });
    if (method === 'getMultipleAccounts') return reply(200, { result: { value: params[0].map((a) => give(w.accounts[a], params[1]) || null) } });
    const f = params[1].filters[1].memcmp;
    return reply(200, { result: Object.entries(w.accounts).filter(([, a]) => a.owner === core.PROGRAM.fees && a.data.length === 1024 && core.toBase58(new Uint8Array(a.data.subarray(f.offset, f.offset + 32))) === f.bytes).map(([pubkey]) => ({ pubkey })) });
  };
  w.client = core.client({ rpc: 'https://solana.test', fetch: w.fetch });
  w.coin = (payees, name, locked) => {
    const mint = addr();
    w.put(core.splitAccount(mint), splitData(mint, payees, locked));
    w.accounts[mint] = { lamports: 1, owner: core.PROGRAM.token, data: Buffer.alloc(82), parsed: { parsed: { info: { extensions: name ? [{ extension: 'tokenMetadata', state: { name, symbol: 'TST' } }] : [] } } } };
    return mint;
  };
  return w;
}

test('a developer: the money waiting and every coin, wherever they sit in the split', async () => {
  const w = world(), me = core.feeAccount(583231), other = addr();
  w.put(me, feeData('583231'), 2.5e9 + 1e6);
  const first = w.coin([[me, 10000]], 'First');
  const last = w.coin([...Array.from({ length: 9 }, () => [addr(), 1000]), [me, 1000]], 'Last', false);
  w.coin([[other, 10000]], 'Someone else');
  const d = await w.client.developer('OctoCat');
  assert.equal(d.user.login, 'octocat'); assert.equal(d.fees.waiting, 2.5); assert.equal(d.fees.lastClaimed, null); assert.equal(d.statement, null);
  const steps = [];
  const found = await w.client.coinsPaying(d.address, (x) => steps.push(x));
  assert.equal(found.total, 2); assert.equal(steps.at(-1), 1);
  const by = Object.fromEntries(found.coins.map((c) => [c.mint, c]));
  assert.equal(by[first].bps, 10000); assert.equal(by[first].name, 'First'); assert.equal(by[last].bps, 1000); assert.equal(by[last].locked, false);
});
test('a developer with nothing set up, or who doesn’t exist', async () => {
  const w = world();
  assert.equal((await w.client.developer('octocat')).fees, null);
  await assert.rejects(w.client.developer('nobody'), { code: 'NO_USER' });
});
test('a coin: who is paid and what they’ve said', async () => {
  const w = world(), me = core.feeAccount(583231), wallet = addr();
  w.put(me, feeData('583231', 2, 5e9));
  const mint = w.coin([[me, 6000], [wallet, 4000]], 'Test');
  let r = await w.client.coin(mint);
  assert.deepEqual(r.payees.map((p) => [p.kind, p.bps]), [['github', 6000], ['wallet', 4000]]);
  assert.equal(r.payees[0].claimed, true); assert.equal(core.verdict(r), 'silent');
  w.files['octocat/octocat/HEAD/COIN.md'] = core.writeStatement({ login: 'octocat', date: '2026-12-21' });
  r = await w.client.coin(mint);
  assert.equal(core.verdict(r), 'not-mine');
  const p = await w.client.project(r, 'octocat', 'app');
  assert.equal(p.paid, true); assert.equal(p.says, 'not-mine');
});
test('a coin still shows who is paid when GitHub is busy', async () => {
  const w = world(), me = core.feeAccount(583231);
  w.put(me, feeData('583231', 2, 5e9)); w.status.github = 403;
  const r = await w.client.coin(w.coin([[me, 10000]], 'Test'));
  assert.equal(r.payees[0].userId, '583231'); assert.equal(r.payees[0].user, null); assert.equal(core.verdict(r), 'unknown');
});
test('claiming fees is never treated as approval', async () => {
  const w = world(), me = core.feeAccount(583231);
  w.put(me, feeData('583231', 2, 5e9));
  assert.equal(core.verdict(await w.client.coin(w.coin([[me, 10000]], 'Test'))), 'silent');
});
test('a coin that names a project but pays someone else', async () => {
  const w = world();
  const r = await w.client.coin(w.coin([[addr(), 10000]], 'Fake'));
  assert.equal(core.verdict(r), 'no-developer');
  assert.equal((await w.client.project(r, 'octocat', 'app')).paid, false);
});
test('a project’s own file wins over the account’s', async () => {
  const w = world(), a = addr();
  w.files['octocat/octocat/HEAD/COIN.md'] = 'not-my-coin: 1\nAny other coin: not mine';
  w.files['octocat/app/HEAD/COIN.md'] = `not-my-coin: 1\nCoin: ${a} mine`;
  assert.equal(core.statementOn(await w.client.statement('octocat', 'app'), a), 'mine');
  assert.equal(core.statementOn(await w.client.statement('octocat'), a), 'not-mine');
});
test('look-alike accounts owned by another program are ignored', async () => {
  const w = world(), me = core.feeAccount(583231), mint = addr();
  w.put(core.splitAccount(mint), splitData(mint, [[me, 10000]]), 1e6, addr());
  w.accounts[mint] = { lamports: 1, owner: core.PROGRAM.token, data: Buffer.alloc(82) };
  assert.equal((await w.client.coin(mint)).split, null);
});
test('problems are named, not hidden', async () => {
  const w = world();
  await assert.rejects(w.client.coin(addr()), { code: 'NO_COIN' });
  w.status.getMultipleAccounts = 403; await assert.rejects(w.client.coin(addr()), { code: 'SOLANA_BUSY' });
  w.status = { github: 403 }; await assert.rejects(w.client.developer('octocat'), { code: 'GITHUB_BUSY' });
});
test('if one Solana server refuses, the next one is asked and remembered', async () => {
  const w = world(), hits = [];
  const c = core.client({ rpc: ['https://one.test', 'https://two.test'], fetch: (u, o) => { if (u.includes('.test')) { hits.push(u); if (u.includes('one')) throw new TypeError('Failed to fetch'); } return w.fetch(u, o); } });
  const mint = w.coin([[addr(), 10000]], 'Test');
  assert.equal((await c.coin(mint)).name, 'Test');
  assert.equal(hits.filter((u) => u.includes('one')).length, 1);
});
test('a server problem is explained without giving away the address', async () => {
  const c = core.client({ rpc: 'https://solana.test/secret?api-key=SECRET', fetch: async () => ({ status: 401, ok: false }) });
  await assert.rejects(c.coin(addr()), (e) => e.detail === 'solana.test: not allowed (401)');
});
test('a server address, or just a Helius key', () => {
  const key = '01234567-89ab-cdef-0123-456789abcdef', full = 'https://mainnet.helius-rpc.com/?api-key=' + key;
  for (const x of [key, full, ` ${full} `, `"${full}"`, `mainnet.helius-rpc.com/?api-key=${key}`]) assert.equal(core.parseServer(x), full, x);
  for (const x of ['', 'hello', 'http://a.com', 'javascript:alert(1)', 'https://localhost', 'mainnet']) assert.equal(core.parseServer(x), null, x);
});
test('the helper only passes on this site’s questions', async () => {
  const { default: worker } = await import('../worker/worker.js');
  const site = 'https://lifeboatlabs.github.io', real = globalThis.fetch;
  let ip = 0;
  const ask = (body, origin = site, who = 'ip' + ip++, env = { RPC_URL: 'https://key.test/SECRET' }) => worker.fetch(new Request('https://w.test', { method: 'POST', headers: { origin, 'cf-connecting-ip': who }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env, {});
  const w = world(), me = core.feeAccount(583231), seen = [];
  w.put(me, feeData('583231')); const mint = w.coin([[me, 10000]], 'Test');
  const spy = core.client({ rpc: 'https://solana.test', fetch: (u, o) => { if (u === 'https://solana.test') seen.push(JSON.parse(o.body)); return w.fetch(u, o); } });
  await spy.coinsPaying((await spy.developer('octocat')).address); await spy.coin(mint); await spy.probe();
  globalThis.fetch = async (u) => { assert.equal(u, 'https://key.test/SECRET'); return new Response('{"result":1}'); };
  try {
    assert.ok(seen.length > 10);
    for (const q of seen) assert.equal((await ask(q)).status, 200, q.method);
    const wide = JSON.parse(JSON.stringify(seen.find((q) => q.method === 'getProgramAccounts'))); wide.params[1].filters.pop();
    assert.equal((await ask(wide)).status, 403);
    assert.equal((await ask({ jsonrpc: '2.0', method: 'sendTransaction', params: ['x'] })).status, 403);
    assert.equal((await ask(seen[0], 'https://evil.example')).status, 403);
    assert.equal((await ask('not json')).status, 403);
    assert.equal((await ask(seen[0], site, 'x', {})).status, 500);
    let last; for (let i = 0; i < 151; i++) last = await ask(seen[0], site, 'greedy');
    assert.equal(last.status, 429);
    globalThis.fetch = async () => { throw new Error('key.test/SECRET down'); };
    assert.ok(!(await (await ask(seen[0])).text()).includes('SECRET'));
  } finally { globalThis.fetch = real; }
});
test('a long list comes in parts, with nothing lost', async () => {
  const w = world(), me = core.feeAccount(583231), mints = [];
  w.put(me, feeData('583231'));
  for (let i = 0; i < 74; i++) mints.push(w.coin([[me, 10000]], 'Coin ' + i));
  const found = await w.client.coinsPaying(me);
  assert.equal(found.total, 74); assert.equal(found.coins.length, core.LIST_LIMIT); assert.equal(found.rest.length, 74 - core.LIST_LIMIT);
  const rest = await w.client.describe(me, found.rest);
  assert.deepEqual([...found.coins, ...rest].map((c) => c.mint).sort(), [...mints].sort());
});
test('the badge links back, names a picture that exists, and never claims a coin', () => {
  for (const stance of ['none', 'known', 'mine']) {
    const b = core.writeBadge({ login: 'octocat', stance }), file = b.match(/badges\/[\w-]+\.svg/)[0];
    assert.ok(b.endsWith('(https://lifeboatlabs.github.io/not-my-coin/?q=octocat)'));
    assert.ok(read(file).startsWith('<svg'));
    if (stance !== 'none') assert.ok(!b.includes('not-mine'));
  }
});
test('a coin is found inside a shared message, and words aren’t taken for names', () => {
  const mint = 'HL8iyMPwp6NNztsmABLHNMUxS264bUadnxUXFT8Jpump';
  assert.equal(core.findIn(`Look at this https://pump.fun/coin/${mint} wow`).mint, mint);
  assert.equal(core.findIn('null null ' + mint).mint, mint);
  assert.equal(core.findIn('see https://github.com/octocat/app today').login, 'octocat');
  for (const x of ['', null, 'hello there', 'null null null']) assert.equal(core.findIn(x), null, String(x));
});
test('README lines about coins are found and left alone', () => {
  const md = '# TubeHaus\n\nA player. Get an API token first.\n\n> [!WARNING]\n> **Do not buy $TUBEHAUS.** TubeHaus has no coin or token.\n> It was made [by someone else](https://x.test) on `pump.fun`.\n\n```\nexport pump.fun coin\n```\n<p align="center">Watch <b>now</b></p>\n- item one\n- We never launched a memecoin.\n';
  assert.deepEqual(core.readmeLines(md, [{ mint: 'x'.repeat(44), symbol: 'TUBEHAUS' }]), ['Do not buy $TUBEHAUS. TubeHaus has no coin or token. It was made by someone else on pump.fun.', 'We never launched a memecoin.']);
  for (const ordinary of ['You need no token to use the API.', 'Set $PATH first.', 'Any access token works, never commit it.', 'Pays in the coin you choose.', '', null]) assert.deepEqual(core.readmeLines(ordinary, [{ mint: 'm'.repeat(44), symbol: 'REA' }]), [], String(ordinary));
});
test('a long README line is cut at a sentence and shows it', () => {
  const t = 'This is a full sentence that goes on for a while and says one thing clearly to everybody. ' + 'Then more words follow here. '.repeat(30);
  const s = core.shorten(t); assert.ok(s.endsWith('. …') && s.length < 430); assert.equal(core.shorten('Short.'), 'Short.');
});
test('README lines are shown for a coin with no file, and never change the answer', async () => {
  const w = world(), me = core.feeAccount(583231);
  w.put(me, feeData('583231')); const mint = w.coin([[me, 10000]], 'My App');
  w.files['octocat/my-app/HEAD/README.md'] = 'My App has no coin. Any coin using the name on pump.fun is not ours.';
  const r = await w.client.coin(mint);
  assert.equal(r.payees[0].readmes[0].repo, 'octocat/my-app'); assert.equal(r.payees[0].readmes[0].lines.length, 1); assert.equal(core.verdict(r), 'silent');
  assert.deepEqual(core.likelyProjects([{ name: 'My App', symbol: 'APP' }, { name: 'x', symbol: '$APP' }])[0], 'app');
});
test('the alert opens one issue per new coin, and never repeats itself', async () => {
  const { run } = require('../watch/index.js');
  const w = world(), me = core.feeAccount(583231), issues = [], log = [];
  const env = { GITHUB_REPOSITORY: 'octocat/octocat', GITHUB_REPOSITORY_OWNER: 'octocat', INPUT_TOKEN: 'secret-token' };
  let status = 201;
  const f = async (url, o = {}) => {
    if (url.includes('/repos/octocat/octocat/issues')) {
      assert.equal(o.headers.authorization, 'Bearer secret-token');
      if (o.method === 'GET') return { ok: true, status: 200, json: async () => issues };
      if (status !== 201) return { ok: false, status, json: async () => ({}) };
      issues.push({ ...JSON.parse(o.body), user: { login: 'github-actions[bot]' } });
      return { ok: true, status, json: async () => ({}) };
    }
    if (!url.startsWith('https://api.github.com/')) assert.ok(!JSON.stringify(o.headers || {}).includes('secret-token'), 'the token only goes to GitHub: ' + url);
    return w.fetch(url.startsWith('https://api.mainnet') || url.includes('workers.dev') ? 'https://solana.test' : url, o);
  };
  const go = (more) => run({ env: { ...env, ...more }, fetch: f, log: (x) => log.push(x), wait: 0 });
  assert.equal(await go(), 0); assert.equal(issues.length, 0);
  w.put(me, feeData('583231'));
  await assert.rejects(go(), /did not show the coins/);
  const first = w.coin([[me, 10000]], 'First');
  assert.equal(await go(), 1); assert.equal(await go(), 0); assert.equal(issues.length, 1); assert.deepEqual(issues[0].assignees, ['octocat']);
  issues.push({ user: { login: 'scammer' }, body: '<!-- not-my-coin-watch octocat ' + 'x'.repeat(44) + ' -->' });
  const second = w.coin([[me, 5000]], '`@octocat` ![x](http://bad.test/a.png) <img>');
  issues[1].body = issues[1].body.replace('x'.repeat(44), second);
  assert.equal(await go(), 1); const last = issues.at(-1);
  assert.ok(last.title.startsWith('A new pump.fun coin') && last.body.includes(second) && !last.body.includes(first));
  assert.ok(last.body.includes('| `@octocat ![x](http://bad.test/a.png) im` |') || /\| `[^`|]*@octocat[^`|]*` \|/.test(last.body)); assert.ok(!last.body.includes('<img'));
  assert.ok(!/\d SOL|waiting/.test(last.body));
  w.coin([[me, 10000]], 'Third'); status = 410; await assert.rejects(go(), /Issues are turned off/);
  assert.equal(await go({ 'INPUT_DRY-RUN': 'true' }), 0); await assert.rejects(go({ INPUT_ACCOUNTS: 'a b/c' }), /separated by commas/);
  assert.ok(!log.join().includes('secret-token'));
});
test('the alert remembers a very long list within GitHub’s limit', () => {
  const { write, known, MEMORY } = require('../watch/index.js');
  const coins = Array.from({ length: MEMORY }, (_, i) => ({ mint: addr(), name: 'x'.repeat(60), symbol: 'Y'.repeat(60), bps: 10000 }));
  const issue = write('octocat', coins, true);
  assert.ok(issue.body.length < 65536, String(issue.body.length)); assert.equal(known([{ ...issue, user: { login: 'github-actions[bot]' } }], 'Octocat').size, MEMORY);
});
test('the alert’s file asks for no more than it needs', () => {
  const y = core.writeWatch(0.5);
  assert.ok(/cron: '\d+ \d+ \* \* \*'/.test(y)); assert.ok(y.includes('issues: write') && !y.includes('contents')); assert.ok(y.includes('uses: LifeboatLabs/not-my-coin@main'));
  assert.ok(read('action.yml').includes("main: 'watch/index.js'"));
});
test('the bookmark button only reads and opens this site', () => {
  const code = core.buttonCode('https://lifeboatlabs.github.io/not-my-coin/');
  assert.ok(core.bookmark().startsWith('javascript:void ')); assert.equal(decodeURIComponent(core.bookmark().slice(16)), code);
  for (const bad of ['fetch', 'XMLHttp', 'cookie', 'localStorage', 'solana', 'phantom', 'createElement', 'innerHTML', '//']) assert.ok(!code.replace('https://lifeboatlabs.github.io/not-my-coin/', '').includes(bad), bad);
});
test('the phone app’s files exist and share to the page', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual(m.share_target.params, { title: 'title', text: 'text', url: 'url' });
  for (const i of m.icons) assert.equal(fs.readFileSync(path.join(__dirname, '..', i.src)).readUInt32BE(16), parseInt(i.sizes, 10));
});
test('the page can’t ask for a wallet, and versions match', () => {
  const all = read('index.html') + read('app.js') + read('core.js');
  for (const bad of ['window.solana', 'signTransaction', 'sendTransaction', 'wallet-adapter', 'innerHTML', 'eval(']) assert.ok(!all.includes(bad), bad);
  for (const f of ['core.js', 'app.js', 'config.js', 'styles.css']) assert.ok(read('index.html').includes(`${f}?v=${core.VERSION}`), f);
});
