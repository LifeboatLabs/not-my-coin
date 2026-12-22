/* The alert: checks which coins pay an account, and opens an issue when there's a new one. No dependencies.
   Its memory is the issues it opened before, so there is nothing else to store. */
'use strict';
const core = require('../core.js');

const SITE = 'https://lifeboatlabs.github.io/not-my-coin/';
const MARK = 'not-my-coin-watch';
const BOT = 'github-actions[bot]';
const SERVERS = ['https://api.mainnet-beta.solana.com', 'https://not-my-coin.lifeboatlabs.workers.dev/'];

// Strangers choose coin names, and an issue can mention people or show pictures. Code marks stop that.
const plain = (s) => String(s || '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[`|<>\\]/g, '').trim().slice(0, 40);
const code = (s) => '`' + (plain(s) || 'no name') + '`';

// Coins already reported for this account. Only the bot's own issues count, so nobody else can hide a coin.
function known(issues, login) {
  const seen = new Set();
  for (const i of issues) {
    if (!i || !i.user || i.user.login !== BOT) continue;
    const m = String(i.body || '').match(new RegExp(`<!-- ${MARK} ([\\w-]+) ([\\w ]*)-->`));
    if (m && m[1].toLowerCase() === login.toLowerCase()) m[2].trim().split(/\s+/).forEach((x) => seen.add(x));
  }
  return seen;
}

const SHOWN = 100;
const MEMORY = 800; // addresses that fit in one issue; any more go in the next one
function write(login, coins, first) {
  const n = coins.length, one = n === 1;
  const title = first ? `${n} pump.fun coin${one ? ' pays' : 's pay'} ${login}` : `${one ? 'A new pump.fun coin pays' : n + ' new pump.fun coins pay'} ${login}`;
  const rows = coins.slice(0, SHOWN).map((c) => `| ${code(c.name)} | ${code(c.symbol)} | [${c.mint.slice(0, 6)}…${c.mint.slice(-6)}](${SITE}?q=${c.mint}) | ${c.bps / 100}% |`);
  const body = [
    `Someone made ${one ? 'a coin that sends' : 'coins that send'} trading fees to **${login}**. That doesn't mean you made or approved ${one ? 'it' : 'them'}, and you don't have to do anything.`, '',
    '| Coin | Symbol | Check it | Your share |', '|---|---|---|---|', ...rows, '',
    ...(n > SHOWN ? [`Showing ${SHOWN} of ${n}. [See them all](${SITE}?q=${login}).`, ''] : []),
    `**If ${one ? 'it isn\'t' : 'they aren\'t'} yours, you can say so in one small file.** [Write your COIN.md](${SITE}#statement).`, '',
    '**Watch out for messages about this.** Never use a link someone sends you to "claim your fees", and never share a wallet\'s recovery phrase.', '',
    `Sent by [Not My Coin](https://github.com/LifeboatLabs/not-my-coin). Close this whenever you like. To stop these, delete the \`coin-watch.yml\` file.`, '',
    `<!-- ${MARK} ${login} ${coins.map((c) => c.mint).join(' ')} -->`
  ].join('\n');
  return { title, body };
}

async function everyCoin(client, address) {
  const found = await client.coinsPaying(address);
  const coins = [...found.coins];
  for (let i = 0; i < found.rest.length; i += 100) coins.push(...await client.describe(address, found.rest.slice(i, i + 100)));
  return coins;
}

async function run({ env = process.env, fetch: f = fetch, log = console.log, wait = 20000 } = {}) {
  const input = (k) => (env['INPUT_' + k.toUpperCase()] || '').trim();
  const dry = input('dry-run') === 'true';
  const repo = env.GITHUB_REPOSITORY, api = env.GITHUB_API_URL || 'https://api.github.com';
  const headers = { accept: 'application/vnd.github+json', authorization: 'Bearer ' + input('token'), 'user-agent': 'not-my-coin-watch' };
  const own = input('solana-server');
  if (own && log === console.log) log('::add-mask::' + own);
  // Our helper only answers this site and this action, so say who is asking. GitHub lookups use the token's bigger allowance.
  const ask = (url, o = {}) => f(url, { ...o, headers: { ...(o.headers || {}), ...(url.startsWith('https://api.github.com/') ? headers : url === SERVERS[1] ? { origin: 'https://lifeboatlabs.github.io' } : {}) } });
  const client = core.client({ rpc: own ? [own, ...SERVERS] : SERVERS, fetch: ask });

  async function github(method, path, body) {
    const res = await f(api + path, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    if (!res.ok) { const e = new Error(res.status === 410 ? 'Issues are turned off for this project. Turn them on in Settings, or put the file in another project.' : res.status === 403 ? 'GitHub said no. The file needs the line "issues: write" under "permissions".' : `GitHub answered ${res.status}.`); e.status = res.status; throw e; }
    return res.json();
  }
  async function myIssues() {
    const all = [];
    for (let page = 1; page <= 10; page++) {
      const some = await github('GET', `/repos/${repo}/issues?state=all&creator=${encodeURIComponent(BOT)}&per_page=100&page=${page}`);
      all.push(...some);
      if (some.length < 100) break;
    }
    return all;
  }
  async function look(login) {
    for (let tries = 1; ; tries++) {
      try {
        const d = await client.developer(login);
        if (!d.fees) return { login: d.user.login, coins: [] };
        const coins = await everyCoin(client, d.address);
        // An account with fees must have a coin behind it, so an empty answer means the server is hiding them.
        if (!coins.length) throw new Error('The Solana server did not show the coins.');
        return { login: d.user.login, coins };
      } catch (e) {
        if (e.code === 'NO_USER' || tries === 3) throw e;
        log(`Trying ${login} again: ${e.detail || e.message}`);
        await new Promise((r) => setTimeout(r, wait * tries));
      }
    }
  }

  const names = [...new Set((input('accounts') || env.GITHUB_REPOSITORY_OWNER || '').split(/[\s,]+/).map((s) => s.replace(/^@/, '')).filter(Boolean))];
  if (!names.length || names.some((n) => { const q = core.parseQuery(n); return !q || q.kind !== 'dev' || q.repo; })) throw new Error('"accounts" should be GitHub names separated by commas, like octocat, hubot');
  const problems = [];
  let issues = null, opened = 0;
  for (const name of names) {
    try {
      const { login, coins } = await look(name);
      if (dry) { log(`${login}: ${coins.length} coin${coins.length === 1 ? '' : 's'}`); coins.slice(0, 5).forEach((c) => log(`  ${plain(c.name)} ${c.mint}`)); continue; }
      if (!coins.length) { log(`${login}: no pump.fun coin pays this account.`); continue; }
      issues = issues || await myIssues();
      const seen = known(issues, login);
      const fresh = coins.filter((c) => !seen.has(c.mint)).slice(0, MEMORY);
      if (!fresh.length) { log(`${login}: nothing new. ${coins.length} known.`); continue; }
      const issue = write(login, fresh, !seen.size);
      const to = login.toLowerCase() === String(env.GITHUB_REPOSITORY_OWNER).toLowerCase() ? [login] : [];
      try { await github('POST', `/repos/${repo}/issues`, { ...issue, assignees: to }); }
      catch (e) { if (e.status !== 422 || !to.length) throw e; await github('POST', `/repos/${repo}/issues`, issue); } // organisations can't be assigned
      opened++;
      log(`${login}: opened an issue about ${fresh.length} new coin${fresh.length === 1 ? '' : 's'}.`);
    } catch (e) { problems.push(`${name}: ${e.message}${e.detail ? ' (' + e.detail + ')' : ''}`); }
  }
  // Better a failed run, which GitHub emails about, than a check that quietly isn't checking.
  if (problems.length) throw new Error('Couldn\'t check everything. ' + problems.join(' '));
  return opened;
}

module.exports = { run, known, write, plain, MEMORY };
if (require.main === module) run().catch((e) => { console.log('::error::' + e.message.replace(/[\r\n]+/g, ' ')); process.exitCode = 1; });
