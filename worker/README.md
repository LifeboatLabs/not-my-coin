# The helper for a busy site

Free public Solana servers limit how much each person can ask, and most won't search for all of a developer's coins. Before a launch, run this small helper so lookups go through your own Solana server without showing its key.

It runs on Cloudflare Workers. You need a free Cloudflare account and a free account with a Solana provider that allows `getProgramAccounts` (Helius does). One developer lookup uses roughly 110 Helius credits, so a free plan of 1 million a month covers about 9,000 lookups.

1. In this folder, run `npx wrangler login`.
2. Run `npx wrangler secret put RPC_URL` and paste your provider's full address, including the key. It's stored by Cloudflare, not in these files.
3. Run `npx wrangler deploy`. It prints an address ending in `workers.dev`.
4. In `config.js` in the main folder, make that address the only one in `rpc` and set `helper` to `true`, which updates the page's privacy note.
5. Open the live site and look up an account.

It only accepts the few questions this site asks, only from the site named in `wrangler.toml`, and at most 120 questions a minute from one connection (about six lookups). Answers are kept for a minute so repeat lookups are free. It doesn't log anything itself.
