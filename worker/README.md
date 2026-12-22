# The helper for the public site

Free public Solana servers won't search for all of a developer's coins, and they limit busy sites. This small helper sends the site's lookups through your own Solana server, without anyone seeing its key.

You need a free [Cloudflare](https://dash.cloudflare.com/sign-up) account, and a free account with a Solana provider that allows `getProgramAccounts` (Helius does). One developer lookup uses roughly 110 Helius credits, so 1 million a month covers about 9,000 lookups. Repeat lookups are remembered for a few minutes and cost less.

## Set it up in the browser

1. In Cloudflare, open **Workers & Pages**, create a Worker from the "Hello World" example, name it `not-my-coin` and deploy it.
2. Choose **Edit code**, delete what's there, paste in all of [worker.js](worker.js) and deploy again.
3. In the Worker's **Settings**, add a variable. Set the type to **Secret**, the name to `RPC_URL` and the value to your whole Solana address, including the key. Deploy.
4. In `config.js` in the main folder, make the Worker's address (it ends in `workers.dev`) the only one in `rpc`, and set `helper` to `true`. That updates the page's privacy note too.
5. Open the live site and look up an account.

## Or from a terminal

In this folder: `npx wrangler login`, then `npx wrangler secret put RPC_URL`, then `npx wrangler deploy`.

## What it allows

Only the few questions this site asks, only from the site named by `SITE` (https://lifeboatlabs.github.io unless you set it), and a limited number a minute from one connection. It doesn't log anything itself.
