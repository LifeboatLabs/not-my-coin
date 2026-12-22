/* Not My Coin: the page. Everything shown is built with textContent, because coin names are written by strangers. */
(function () {
  'use strict';
  const core = window.NotMyCoin;
  const $ = (id) => document.getElementById(id);
  const SERVER_KEY = 'not-my-coin-server';

  function el(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else node.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined) node.append(kid);
    return node;
  }
  const link = (href, text) => el('a', { href, rel: 'noopener noreferrer', target: '_blank', text });
  const p = (...kids) => el('p', {}, ...kids);
  const short = (a) => a.slice(0, 5) + '…' + a.slice(-5);
  const sol = (n) => (n > 0 && n < 0.01 ? 'under 0.01' : n.toLocaleString('en-GB', { maximumFractionDigits: n < 100 ? 2 : 0 })) + ' SOL';
  const share = (bps) => (bps / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 }) + '%';
  const day = (seconds) => new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  // Strangers choose these: drop control and direction characters, and keep them short.
  const clean = (s) => String(s || '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 40);
  const coinName = (c) => (clean(c.name) || 'Unnamed coin') + (clean(c.symbol) ? ` (${clean(c.symbol)})` : '');

  function server() {
    try { const s = localStorage.getItem(SERVER_KEY); if (s) return s; } catch (e) { /* storage can be off */ }
    return window.NMC_CONFIG.rpc;
  }
  const openServers = () => { $('servers').open = true; };
  const newClient = () => core.client({ rpc: server() });

  // ---------- the coin in the corner ----------
  function face(kind, word) {
    const c = $('coin');
    if (c.dataset.face === kind && $('coin-word').textContent === word) return;
    c.classList.remove('turning');
    void c.offsetWidth;
    c.classList.add('turning');
    c.dataset.face = kind;
    $('coin-word').textContent = word;
  }

  const badge = (kind, word) => el('div', { class: 'coin small', 'data-face': kind, 'aria-hidden': 'true' }, el('div', { class: 'coin-face' }, el('span', { text: word })));

  const SAYS = {
    'mine': { text: 'The developer says it’s theirs', tone: 'yes' },
    'known': { text: 'The developer knows about it, but didn’t make it', tone: '' },
    'not-mine': { text: 'The developer says it’s not theirs', tone: 'no' },
    'unclear': { text: 'The developer’s file says two different things', tone: '' },
    'unknown': { text: 'Couldn’t check their file just now', tone: '' },
    'silent': { text: 'Nothing in a COIN.md file', tone: '' }
  };
  const VERDICT = {
    'mine': ['yes', 'Theirs', 'The developer says this coin is theirs', 'That’s their word, in a file only they can put on GitHub. It doesn’t mean the coin is a good buy.'],
    'known': ['blank', 'Known', 'The developer knows about this coin, but didn’t make it', 'Somebody else launched it and runs it.'],
    'not-mine': ['no', 'Not mine', 'A developer says this coin is not theirs', 'If someone tells you it’s the developer’s coin, the developer disagrees.'],
    'unclear': ['blank', 'Unclear', 'The developer’s file says two different things', 'Ask them before you believe anything about this coin.'],
    'unknown': ['blank', 'Whose?', 'Couldn’t check the developer’s file', 'GitHub is busy, or this connection has used up its lookups for now. Try again in an hour.'],
    'silent': ['blank', 'No file', 'There’s no COIN.md file about this coin', 'It sends a developer money, but that doesn’t mean they made it, back it or even know about it.'],
    'quoted': ['blank', 'Read this', 'The developer’s README mentions coins', 'Here are their words. There’s no COIN.md file, so we can’t sum it up for you.'],
    'no-developer': ['blank', 'Nobody', 'This coin doesn’t pay a GitHub account directly', 'If it says its fees go to a developer, the blockchain doesn’t show that. Someone may be passing the money on by hand, or it may not be true.']
  };

  // Their own words, shown as they are. The page never turns these into an answer.
  function quotes(readmes) {
    const known = (readmes || []).filter((r, i, all) => all.findIndex((x) => x.repo === r.repo) === i);
    const said = known.filter((r) => r.lines.length);
    if (!known.length) return p('We couldn’t find a README to check. They may have said something on social media.');
    if (!said.length) return p('We looked in ', ...known.flatMap((r, i) => [i ? ', ' : '', link(r.url, r.repo)]), ' and found nothing about coins. They may have said something on social media.');
    return el('div', { class: 'quotes' }, el('h3', { text: 'From their README' }),
      said.flatMap((r) => r.lines.map((t) => el('blockquote', {}, el('p', { text: t.replace(/[\p{Cc}\p{Cf}]/gu, '') }), el('footer', {}, link(r.url, r.repo))))),
      el('p', { class: 'hint', text: 'We only pick out the lines that mention coins. Read the whole page before you rely on it.' }));
  }

  function show(...nodes) {
    const r = $('result');
    r.replaceChildren(...nodes);
    r.hidden = false;
  }
  function said(statement) {
    if (statement === undefined) return p('Couldn’t check for a COIN.md file just now.');
    if (!statement) return null;
    return p(link(statement.url, 'Read their COIN.md file'), statement.updated ? `, updated ${statement.updated}.` : '.');
  }
  function error(e) {
    const known = e instanceof core.LookupError;
    const busy = known && /^SOLANA/.test(e.code);
    face('blank', 'Whose?');
    show(el('h2', { text: known ? e.message : 'Something went wrong' }), busy && e.detail ? el('p', { class: 'hint', text: 'What the server said: ' + e.detail }) : '',
      busy ? p('The free public server gets busy and limits some lookups. Wait a minute and try again, or ', el('a', { href: '#servers', onclick: openServers, text: 'use a different Solana server' }), '.')
        : known && e.code === 'GITHUB_BUSY' ? p('Try again in an hour, or from another connection.')
          : known && /^NO_/.test(e.code) ? p('Check the spelling and try again.')
            : p('Try again in a minute. If it keeps happening, ', link('https://github.com/LifeboatLabs/not-my-coin/issues', 'tell us on GitHub'), '.'));
  }

  // ---------- a developer ----------
  function drawDeveloper(d) {
    const f = d.fees;
    const waiting = f ? f.waiting : 0;
    const parts = [el('h2', {}, link('https://github.com/' + d.user.login, d.user.login))];
    const left = el('div', {});
    if (!f) {
      left.append(el('p', { class: 'amount', text: 'No fees set up' }), p('Nobody has set up pump.fun fees for this account, so no pump.fun coin pays it directly.'));
      face('blank', 'None');
    } else {
      left.append(el('p', { class: 'amount', text: sol(waiting) + ' waiting' }));
      if (f.waitingUsdc >= 0.01) left.append(p(`Plus ${f.waitingUsdc.toLocaleString('en-GB', { maximumFractionDigits: 2 })} USDC.`));
      left.append(p(f.lastClaimed ? `Claimed so far: ${sol(f.claimed)}, most recently on ${day(f.lastClaimed)}.` : 'Never claimed.'));
      if (d.user.type === 'Organization') left.append(p('This is an organisation, not a person. It may not be possible to claim fees sent to one.'));
      left.append(p('If this is you, you don’t have to take it. To claim, type pump.fun into your browser yourself and sign in with GitHub. Never follow a link someone sends you.'));
      face('blank', 'Yours?');
    }
    const right = el('div', {});
    const s = d.statement;
    right.append(el('h3', { text: 'Their COIN.md' }));
    if (s) {
      right.append(p(Object.values(s.coins).includes('mine') ? 'They say at least one coin is theirs.' : s.others ? 'They say coins using their name are not theirs.' : 'They have a file, but it doesn’t rule other coins out.'), said(s));
      if (s.others && !Object.values(s.coins).includes('mine')) face('no', 'Not mine');
    } else {
      right.append(s === undefined ? said(s) : p('There’s no COIN.md file.'), el('div', { id: 'readmes' }),
        p(el('a', { class: 'button', href: '#statement', text: 'Write your statement', onclick: () => { $('w-login').value = d.user.login; write(); } })));
    }
    parts.push(el('div', { class: 'split' }, left, right));
    const list = el('div', { id: 'coin-list' });
    if (f) parts.push(list);
    show(...parts);
    return list;
  }

  const MORE = 200;
  function drawCoins(list, d, found, c) {
    if (!found.total) {
      // The fee account exists, so some coin set it up. Free servers sometimes answer "none" instead of refusing.
      list.replaceChildren(el('h3', { text: 'Couldn’t find the coins' }), p('Someone has set up fees for this account, but this Solana server didn’t show any coins. It may be hiding them. To be sure, ', el('a', { href: '#servers', onclick: openServers, text: 'use a different Solana server' }), '.'));
      return;
    }
    const row = (x) => {
      const s = SAYS[d.statement === undefined ? 'unknown' : core.statementOn(d.statement, x.mint)];
      return el('tr', {},
        el('td', {}, coinName(x), el('div', { class: 'addr', text: x.mint })),
        el('td', { class: 'num', text: share(x.bps) }),
        el('td', { text: x.locked ? 'Locked' : 'Can be changed' }),
        el('td', { class: s.tone ? 'said-' + s.tone : '', text: s.text }));
    };
    const body = el('tbody', {}, found.coins.map(row));
    const waiting = [...(found.rest || [])];
    const title = () => (found.total === 1 ? '1 coin sends fees to this account' : `${found.total.toLocaleString('en-GB')} coins send fees to this account` + (waiting.length ? `. Showing ${(found.total - waiting.length).toLocaleString('en-GB')}.` : ''));
    const caption = el('caption', { text: title() });
    const label = () => (waiting.length > MORE ? `Show ${MORE} more` : `Show the other ${waiting.length}`);
    const problem = el('p', { class: 'field-error', role: 'alert' });
    const more = el('button', { type: 'button', class: 'button quiet', text: label(), onclick: async () => {
      more.disabled = true;
      more.textContent = 'Finding them';
      problem.textContent = '';
      try {
        const next = await c.describe(d.address, waiting.slice(0, MORE));
        waiting.splice(0, MORE);
        const added = next.map(row);
        body.append(...added);
        caption.textContent = title();
        if (added[0]) { added[0].tabIndex = -1; added[0].focus({ preventScroll: true }); }
      } catch (e) { problem.textContent = 'The Solana server didn’t answer. Try again in a minute.'; }
      more.disabled = false;
      more.textContent = label();
      more.hidden = !waiting.length;
    } });
    list.replaceChildren(
      el('div', { class: 'table-box', tabindex: '0', role: 'region', 'aria-label': 'Coins that pay this account' }, el('table', {},
        caption,
        el('thead', {}, el('tr', {}, el('th', { text: 'Coin' }), el('th', { class: 'num', text: 'Their share' }), el('th', { text: 'The split' }), el('th', { text: 'Their COIN.md' }))),
        body)),
      ...(waiting.length ? [more, problem] : []),
      p('Being listed here doesn’t mean the developer made or approved a coin. More fees can be waiting inside a coin until someone shares them out.'));
  }

  async function lookUpDeveloper(c, q) {
    const d = await c.developer(q.login, q.repo);
    const list = drawDeveloper(d);
    const readmes = async (coins) => { const box = $('readmes'); if (box) box.replaceChildren(quotes(await c.readmes(d.user.login, coins, q.repo))); };
    if (!d.fees) return readmes([]);
    const bar = el('div', {});
    list.replaceChildren(p('Finding the coins that pay this account. This can take a few seconds.'), el('div', { class: 'progress' }, bar));
    try {
      const found = await c.coinsPaying(d.address, (x) => { bar.style.width = Math.round(x * 100) + '%'; });
      drawCoins(list, d, found, c);
      await readmes(found.coins);
    }
    catch (e) {
      list.replaceChildren(el('h3', { text: 'Couldn’t list the coins' }), p('The amount above is right, but this Solana server won’t search for the coins themselves. ', el('a', { href: '#servers', onclick: openServers, text: 'Use a free server of your own' }), ' to see them.'), el('p', { class: 'hint', text: 'What the server said: ' + (e.detail || 'unknown') }));
      await readmes([]);
    }
  }

  // ---------- a coin ----------
  function drawCoin(c, r, project) {
    const verdict = core.verdict(r, project);
    const readmes = project ? project.readmes : r.payees.flatMap((x) => x.readmes || []);
    const quoted = verdict === 'silent' && (readmes || []).some((x) => x.lines.length);
    const [f, word, title, text] = VERDICT[quoted ? 'quoted' : verdict];
    face(f, word);
    const words = el('div', {}, el('h2', { text: title }), p(text));
    const box = el('div', { class: 'verdict' }, badge(f, word), words);
    if (project) {
      const name = project.user.login + (project.repo ? '/' + project.repo : '');
      words.append(p(project.paid ? `It does send fees to ${name}’s owner.` : `It does not send any fees to ${name}’s owner.`), said(project.statement) || '');
    }
    const parts = [box, el('p', {}, el('strong', { text: coinName(r) }), el('span', { class: 'addr', text: ' ' + r.mint }))];
    if (verdict === 'silent') parts.splice(1, 0, quotes(readmes));
    if (r.payees.length) {
      parts.push(el('div', { class: 'table-box', tabindex: '0', role: 'region', 'aria-label': 'Who gets the fees' }, el('table', {},
        el('caption', { text: 'Who gets the creator fees' }),
        el('thead', {}, el('tr', {}, el('th', { text: 'Paid to' }), el('th', { class: 'num', text: 'Share' }), el('th', { text: 'Their COIN.md' }))),
        el('tbody', {}, r.payees.map((x) => {
          if (x.kind !== 'github') return el('tr', {}, el('td', { text: x.kind === 'wallet' ? 'A wallet, ' + short(x.address) : x.kind === 'gone' ? 'A GitHub account that no longer exists' : 'A GitHub account typed in wrong, so nobody can claim it' }), el('td', { class: 'num', text: share(x.bps) }), el('td', { text: 'Unknown who this is' }));
          const s = SAYS[x.says];
          return el('tr', {}, el('td', {}, x.user ? link('https://github.com/' + x.user.login, x.user.login) : `GitHub account number ${x.userId}`, x.claimed ? ', who has claimed fees before' : ''),
            el('td', { class: 'num', text: share(x.bps) }), el('td', { class: s.tone ? 'said-' + s.tone : '' }, x.statement ? link(x.statement.url, s.text) : s.text));
        })))),
      p(r.split.locked ? 'The creator has locked this split.' : 'The creator can still change this split, so the money could go to someone else later.', r.split.active ? '' : ' Sharing is paused at the moment.'));
    }
    const input = el('input', { id: 'claim', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '200' });
    const problem = el('p', { class: 'field-error', role: 'alert' });
    const form = el('form', { class: 'lookup', novalidate: '' }, el('label', { for: 'claim', text: 'Which GitHub project does it say it’s for?' }),
      el('div', { class: 'lookup-row' }, input, el('button', { type: 'submit', text: 'Check the project' })), problem);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = core.parseQuery(input.value);
      if (!q || q.kind !== 'dev') { problem.textContent = 'Type a project like owner/name, or paste its GitHub link.'; return; }
      if (!c) { problem.textContent = 'This is only an example. Look up a real coin to check its project.'; return; }
      problem.textContent = '';
      try {
        drawCoin(c, r, await c.project(r, q.login, q.repo));
        remember(r.mint, nameOf(q));
        thanks();
        $('result').focus({ preventScroll: true });
      }
      catch (err) { problem.textContent = err instanceof core.LookupError ? err.message : 'Something went wrong. Try again.'; }
    });
    parts.push(form);
    show(...parts);
  }

  // ---------- looking up ----------
  const nameOf = (q) => (q.kind === 'coin' ? q.mint : q.login + (q.repo ? '/' + q.repo : ''));
  // Keeps the page's address pointing at the answer on screen, so it can be shared.
  function remember(q, project) {
    history.replaceState(null, '', '?' + new URLSearchParams(project ? { q, for: project } : { q }));
  }
  let running = 0;
  async function lookUp(raw, project) {
    const q = core.parseQuery(raw);
    $('q-error').textContent = q ? '' : 'Type a GitHub name like octocat, or paste a coin’s full address.';
    if (!q) { $('q').focus(); return; }
    const me = ++running;
    const button = $('lookup').querySelector('button');
    button.disabled = true;
    face('blank', 'Looking');
    show(el('h2', { text: 'Looking it up' }), p('Asking GitHub and Solana.'));
    $('result').scrollIntoView({ block: 'nearest' });
    try {
      const c = newClient();
      if (q.kind === 'dev') await lookUpDeveloper(c, q);
      else {
        const r = await c.coin(q.mint);
        const f = core.parseQuery(project);
        const checked = f && f.kind === 'dev' ? await c.project(r, f.login, f.repo).catch(() => null) : null;
        drawCoin(c, r, checked);
        if (!checked) project = null;
      }
      if (me === running) remember(nameOf(q), q.kind === 'coin' && project);
      thanks();
    } catch (e) { error(e); }
    finally { button.disabled = false; $('result').focus({ preventScroll: true }); $('result').scrollIntoView({ block: 'start' }); }
  }

  // ---------- examples: invented people and coins ----------
  const FAKE = ['So1ExampLeCoinAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'So1ExampLeCoinBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'];
  const exampleSaid = { others: 'not-mine', fees: 'undecided', updated: '2026-12-21', coins: { [FAKE[0]]: 'known' }, url: 'https://github.com/LifeboatLabs/not-my-coin#the-file' };
  const note = () => el('p', { class: 'example-note', text: 'This is an example. The account, coins and amounts are made up.' });
  function exampleDeveloper() {
    const d = { user: { login: 'example-developer', type: 'User' }, statement: null, fees: { waiting: 41.7, waitingUsdc: 0, claimed: 0, lastClaimed: null } };
    const list = drawDeveloper(d);
    drawCoins(list, d, { total: 2, coins: [{ mint: FAKE[0], name: 'Example Project', symbol: 'EXAMPLE', bps: 10000, locked: true }, { mint: FAKE[1], name: 'Example Inu', symbol: 'EXINU', bps: 5000, locked: false }] });
    $('readmes').replaceChildren(quotes([{ repo: 'example-developer/example-project', url: 'https://github.com/example-developer', lines: ['Example Project has no coin or token. If you see one using our name, someone else made it.'] }]));
    finishExample();
  }
  function exampleCoin() {
    drawCoin(null, { mint: FAKE[1], name: 'Example Inu', symbol: 'EXINU', split: { locked: false, active: true }, payees: [
      { kind: 'github', user: { login: 'example-developer' }, bps: 5000, says: 'not-mine', claimed: false, statement: exampleSaid }, { kind: 'wallet', address: FAKE[0], bps: 5000 }] });
    finishExample();
  }
  // Asked once there's a real answer on screen, never before.
  function thanks() {
    const copy = el('button', { type: 'button', class: 'button quiet', text: 'Copy a link to this answer' });
    copy.addEventListener('click', () => copyText(copy, location.href, 'Link copied'));
    $('result').append(el('div', { class: 'share' }, copy), el('p', { class: 'thanks' }, 'Was this useful? ', link('https://github.com/LifeboatLabs/not-my-coin', 'Star it on GitHub'), ' so other developers find it.'));
  }
  function finishExample() {
    $('q-error').textContent = '';
    $('result').querySelectorAll('a[href*="example-developer"]').forEach((a) => a.replaceWith(a.textContent));
    $('result').prepend(note());
    $('result').focus({ preventScroll: true });
    $('result').scrollIntoView({ block: 'start' });
  }

  // ---------- the statement ----------
  const profiles = new Map(); // GitHub name -> its profile project's main branch, or null if there isn't one
  let typing;
  function checkProfile(login) {
    clearTimeout(typing);
    typing = setTimeout(async () => { profiles.set(login, await newClient().profileBranch(login)); write(); }, 600);
  }
  let badgeText = '';
  const watchFile = core.writeWatch();
  async function copyText(button, text, done) {
    const before = button.dataset.label || (button.dataset.label = button.textContent);
    try { await navigator.clipboard.writeText(text); button.textContent = done; }
    catch (e) { button.textContent = 'Your browser blocked copying'; }
    setTimeout(() => { button.textContent = before; }, 2500);
  }
  const picked = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
  function write() {
    const q = core.parseQuery($('w-login').value);
    const login = q && q.kind === 'dev' ? q.login : null;
    const stance = picked('stance');
    $('w-mint-box').hidden = stance === 'none';
    const c = core.parseQuery($('w-mint').value);
    const mint = c && c.kind === 'coin' ? c.mint : null;
    $('w-mint-error').textContent = stance !== 'none' && $('w-mint').value.trim() && !mint ? 'That isn’t a full coin address.' : '';
    const ready = !!login && (stance === 'none' || !!mint);
    const text = core.writeStatement({ login: login || 'your-name', fees: picked('fees'), date: new Date().toLocaleDateString('en-CA'), coins: stance !== 'none' && mint ? [{ mint, status: stance }] : [] });
    $('w-out').textContent = text;
    $('w-copy').disabled = !ready;
    const a = $('w-github');
    const missing = profiles.get(login) === null;
    const checking = ready && !profiles.has(login);
    a.hidden = !ready || checking;
    if (login && !profiles.has(login)) checkProfile(login);
    if (ready) {
      a.textContent = missing ? 'Create your profile project' : 'Add it on GitHub';
      a.href = missing ? `https://github.com/new?name=${login}&visibility=public`
        : `https://github.com/${login}/${login}/new/${profiles.get(login) || 'main'}?filename=${core.FILE}&value=${encodeURIComponent(text)}`;
      a.target = '_blank';
    }
    $('w-badge').hidden = !ready;
    $('w-badge-img').src = stance === 'none' ? 'badges/not-mine.svg' : 'badges/which-coins.svg';
    $('w-badge-img').alt = stance === 'none' ? 'No coin is mine' : 'See which coins are mine';
    badgeText = ready ? core.writeBadge({ login, stance }) : '';
    const branch = profiles.get(login);
    $('w-watch').hidden = !login || !branch;
    if (branch) $('w-watch-add').href = `https://github.com/${login}/${login}/new/${branch}?filename=${encodeURIComponent('.github/workflows/coin-watch.yml')}&value=${encodeURIComponent(watchFile)}`;
    const again = el('button', { type: 'button', class: 'linkish', text: 'check again', onclick: () => { profiles.delete(login); write(); } });
    $('w-hint').replaceChildren(...(!ready ? [login ? 'Add the coin’s address to finish.' : 'Type your GitHub name to finish.']
      : checking ? ['Checking your GitHub account.']
        : missing ? [`You don’t have a profile project yet, and that’s where this file goes. Create a public project called ${login}, tick “Add README”, then come back and `, again, '.']
          : [`This goes in your profile project, ${login}/${login}, and covers everything you make. You can also put the file in a single project.`]));
  }

  // ---------- start ----------
  $('lookup').addEventListener('submit', (e) => { e.preventDefault(); lookUp($('q').value); });
  $('example-dev').addEventListener('click', exampleDeveloper);
  $('example-coin').addEventListener('click', exampleCoin);
  $('writer').addEventListener('input', write);
  $('writer').addEventListener('submit', (e) => e.preventDefault());
  $('w-copy').addEventListener('click', async () => {
    const b = $('w-copy');
    try { await navigator.clipboard.writeText($('w-out').textContent); b.textContent = 'Copied'; }
    catch (e) { getSelection().selectAllChildren($('w-out')); b.textContent = 'Selected: now press copy'; }
    setTimeout(() => { b.textContent = 'Copy the text'; }, 2500);
  });
  $('w-badge-copy').addEventListener('click', () => copyText($('w-badge-copy'), badgeText, 'Copied'));
  $('server-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = $('server-note'), button = $('server-form').querySelector('button');
    const raw = $('server').value.trim();
    if (!raw) {
      try { localStorage.removeItem(SERVER_KEY); } catch (err) { /* storage can be off */ }
      note.textContent = 'Back to the usual servers.';
      return;
    }
    const v = core.parseServer(raw);
    if (!v) { note.textContent = 'That isn’t a server address. In Helius, copy the whole Mainnet address, starting with https://'; return; }
    button.disabled = true;
    note.textContent = 'Checking that it works.';
    try {
      await core.client({ rpc: v }).probe();
      try { localStorage.setItem(SERVER_KEY, v); } catch (err) { note.textContent = 'It works, but this browser won’t let the page save it.'; return; }
      note.textContent = 'It works, and it’s saved. Lookups use it now.';
      if ($('q').value.trim()) lookUp($('q').value);
    } catch (err) { note.textContent = 'Not saved, because that server didn’t work. It said: ' + (err.detail || 'no answer'); }
    finally { button.disabled = false; }
  });
  // If this site uses its own helper, say so.
  if (window.NMC_CONFIG.helper) $('privacy').textContent = 'GitHub lookups go straight from your browser. Solana lookups pass through our helper, which doesn’t keep a record of them, or a free public server if it’s busy.';
  try {
    $('server').value = localStorage.getItem(SERVER_KEY) || '';
    if ($('server').value) $('server-note').textContent = 'Lookups are using this server.';
  } catch (e) { /* storage can be off */ }
  write();
  $('bookmark').href = core.bookmark();
  $('bookmark').addEventListener('click', (e) => { e.preventDefault(); $('bookmark-hint').textContent = 'Don’t click it here. Hold it down and drag it up to your bookmarks bar.'; });
  const asked = new URLSearchParams(location.search);
  if (asked.get('which')) {
    history.replaceState(null, '', location.pathname);
    $('q-error').textContent = 'We couldn’t tell which coin that page was about. Copy the coin’s address and paste it here.';
    $('q').focus();
  }
  // Shared from a phone: the coin's link can be in any of these.
  const shared = core.findIn(['url', 'text', 'title'].map((k) => asked.get(k)).join(' '));
  if (shared) { $('q').value = nameOf(shared); lookUp(nameOf(shared)); }
  if (asked.get('q')) { $('q').value = asked.get('q'); lookUp(asked.get('q'), asked.get('for')); }
})();
