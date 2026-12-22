# Not My Coin: notes for Claude

A free page that shows which pump.fun coins pay a GitHub account, and reads COIN.md, a file where developers say which
coins are theirs. Meant for https://lifeboatlabs.github.io/not-my-coin/ (GitHub Pages, `main`). Part of Lifeboat Labs.

## Files
- `core.js`: addresses, account layouts, the COIN.md format and the lookups. No page code; unit tests load it in Node.
- `app.js`: the page. Coin names are written by strangers: always `textContent`, never `innerHTML`, and go through `clean()`.
- `core.buttonCode()`: the "Whose coin?" bookmark. Copies already in people's bookmarks can't be updated, so `?q=` and `?which=1` must always work. It never guesses between two coins.
- `manifest.webmanifest`: lets Android install the page and share coins to it. Not yet tried on a real phone.
- `action.yml`, `watch/index.js`: the daily alert, a GitHub Action people use as `LifeboatLabs/not-my-coin@main`. It runs in other people's projects: no dependencies, only `issues: write`, its token only goes to GitHub, coin names always inside code marks, and never an amount of money. People run whatever is on `main`, so a broken push breaks their alerts: run the tests first. No `v1` release yet; when there is one, change `writeWatch()` and the README to use it.
- `badges/`: README badges, letters drawn as shapes. Their addresses are in people's READMEs, so never rename or remove one.
- `config.js`: which Solana servers to use. Our helper runs at not-my-coin.lifeboatlabs.workers.dev; its key is a Cloudflare secret. Never put a key in it.
- `worker/`: optional Cloudflare helper that hides a key. If `core.js` asks a new kind of question, update `allowed()` (a test checks). Export only the default handler, so it can be pasted into Cloudflare.
- `tests/fixtures.json`: made with pump.fun's official SDK 4.3.2 and IDL.

## Lines we keep
- No wallet connection, no sign-in, no claiming on the page. Never link to a claim page other than telling people to type pump.fun.
- No list or ranking of developers with unclaimed fees.
- Being paid, or claiming, is never shown as approval. Only COIN.md counts, and the most careful reading wins.
- Never say a developer "hasn't said anything": we only read COIN.md and the READMEs we can guess.
- README lines are shown word for word with their source. Never turn them into an answer (mine or not mine), and never cut one mid-sentence without showing the cut.
- Never call a coin safe or a good buy. Lifeboat Labs doesn't launch or promote a coin.

## Rules
- No build step, no dependencies. When JS or CSS changes, bump `?v=N` in `index.html` and `core.VERSION` together.
- The COIN.md format is public: don't change what version 1 means. Add `not-my-coin: 2` instead.
- Plain words, for people who don't know crypto.

## Facts to re-check
- pump.fun's layouts (https://github.com/pump-fun/pump-public-docs, `idl/pump_fees.json`).
- The 25 September 2026 count from payblame, used in `index.html` and `README.md`.

## Checked on the real network
- 22 December 2026: the full coin list works on the live site through the helper (74 coins for one account).
- 22 December 2026: an amount matched solscan.io (366 SOL here, 365.685 there).
- Automatic tests use pretend servers.

## Commits
Author commits as `LifeboatLabs <361480394+LifeboatLabs@users.noreply.github.com>`.
