# Not My Coin

**See which crypto coins use your GitHub name, and say publicly which ones aren't yours.** Free, no sign-in, and it never asks for a wallet.

**[Open Not My Coin](https://lifeboatlabs.github.io/not-my-coin/)**

[![No coin is mine](https://lifeboatlabs.github.io/not-my-coin/badges/not-mine.svg)](https://lifeboatlabs.github.io/not-my-coin/?q=LifeboatLabs/not-my-coin)

That's our own badge. Lifeboat Labs hasn't made or approved any coin, and [our file](COIN.md) says so.

![Not My Coin showing a made-up developer with two coins and fees waiting, then a coin the developer says is not theirs](demo.gif)

Since February 2026, pump.fun has let anyone send a coin's trading fees to any GitHub account. The developer doesn't have to agree, or even know. Traders can't tell whether a developer is involved, and developers get blamed for coins they never made.

On 25 September 2026, [payblame](https://github.com/lkristof55/payblame) counted 11,458 GitHub accounts with fees set up like this. 10,286 had never claimed.

## What it does

- **Type a GitHub name** to see the fees waiting for that account and the coins that send them.
- **Paste a coin's address** to see who gets its fees and what those developers have said. You can also check the project it says it's for. Every answer has its own link to share.
- **See what they've already said**: if there's no COIN.md, the page looks in the developer's READMEs and shows any lines about coins, word for word.
- **Use the button**: drag "Whose coin?" from [the page](https://lifeboatlabs.github.io/not-my-coin/#traders) to your bookmarks bar, then click it on any coin's page. On Android you can install the page and share a coin to it.
- **Write your statement**: one small file, COIN.md, that says which coins are yours, if any.

## The file

Put `COIN.md` in your profile project (`your-name/your-name`) and it covers everything you make. Or put it in one project to cover just that one, which wins over your profile. Organisations can use their `.github` project. The page writes it for you, or copy this:

```
not-my-coin: 1
Updated: 2026-12-21
Any other coin: not mine
Fees: undecided
```

To name a coin, add a line with its address and `mine`, `known` or `not mine`:

```
Coin: <the coin's address> known
```

| Line | What it means |
|---|---|
| `mine` | You made it or approved it |
| `known` | You know about it, but you didn't make it |
| `not mine` | It's nothing to do with you |
| `Any other coin: not mine` | Covers every coin you haven't listed |
| `Fees:` | `claiming`, `not claiming` or `undecided` |

You can write anything else you like around those lines. Anyone is welcome to read these files in their own tools.

## Alerts

Want to know when someone makes a coin that pays you? Add this file to any project of yours as `.github/workflows/coin-watch.yml`. The [page](https://lifeboatlabs.github.io/not-my-coin/#statement) can fill it in for you.

```yaml
name: Coin watch
on:
  schedule:
    - cron: '17 6 * * *'
  workflow_dispatch:
permissions:
  issues: write
jobs:
  watch:
    runs-on: ubuntu-latest
    steps:
      - uses: LifeboatLabs/not-my-coin@main
```

GitHub checks once a day and opens an issue when there's a new coin. If a coin already pays you, the first check tells you about it. If it can't check, the run fails so that you know.

- **It can only write issues.** It has no other access, uses no other code, and [all of it is here](watch/index.js).
- **In a public project, the issues are public.** Use a private one if you'd rather keep them to yourself.
- **Want it fixed to one version?** Replace `main` with the [commit](https://github.com/LifeboatLabs/not-my-coin/commits/main) you've read.
- **To watch more than one name**, add `with:` and `accounts: octocat, hubot` under the last line.
- **GitHub pauses scheduled jobs** in a public project after 60 days without activity. Turn it back on from the Actions tab.
- **Rather use your own Solana server?** Put its address in a secret and pass it as `solana-server`.

## The badge

[![No coin is mine](https://lifeboatlabs.github.io/not-my-coin/badges/not-mine.svg)](https://lifeboatlabs.github.io/not-my-coin/)

Once your file is up, the page gives you a badge for your README. It links to your result, so anyone can check your file and see the coins using your name. The badge is only a picture: the file is what counts.

## What it can't tell you

- **Being paid isn't approval.** Neither is claiming the fees. Only the developer's own file counts here.
- **"Mine" isn't advice.** It means the developer said so, not that a coin is a good buy.
- **It only knows about pump.fun coins that pay a GitHub account directly.** A coin can use your name and send you nothing. Paste its address to check it.
- **A statement is only as safe as the GitHub account it's in.** Turn on two-factor sign-in.

## Safety

- There is no wallet button and no sign-in, and there never will be. A test checks for this.
- It won't show a list of developers who haven't claimed. That would be a target list for scammers.
- To claim fees, type pump.fun into your browser yourself. Never use a link someone sends you.

## How it works

The page asks GitHub for the account's number, works out the address of its pump.fun fee account, and reads it from the Solana blockchain. It finds the coins by searching pump.fun's public fee records for that address. No dependencies and no build step. The addresses and record layouts are tested against pump.fun's own [published code](https://github.com/pump-fun/pump-public-docs).

To run it yourself, download it, run `python3 -m http.server` in the folder and open http://localhost:8000. For a busy site, see [worker](worker/README.md).

[![Tests](https://github.com/LifeboatLabs/not-my-coin/actions/workflows/tests.yml/badge.svg)](https://github.com/LifeboatLabs/not-my-coin/actions/workflows/tests.yml) `node tests/unit.test.js` and `python3 tests/e2e.py`.

## Thanks

[payblame](https://github.com/lkristof55/payblame) showed that coins could be found from the blockchain alone, and does the same lookup from a terminal.

Made by [Lifeboat Labs](https://lifeboatlabs.github.io/) with help from Claude (an AI). MIT licence. Not affiliated with GitHub, pump.fun or Solana. Not financial advice.
