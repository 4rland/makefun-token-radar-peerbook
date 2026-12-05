# makefun-token-radar-peerbook

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/4rland/makefun-token-radar-peerbook/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/4rland/makefun-token-radar-peerbook/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A radar of what the launch of a protocol with no token would be worth, priced from the multiple the market already pays for protocols of its kind: 233 protocols ranked, 109 benched with a reason, against the 128 that trade.

## The model

Every figure on the board is measured from the snapshot in the bounty's input folder, none of it assumed:

1. **Peer multiple.** For each category, take the median of market cap over TVL across the protocols in that category that already trade. A category with few peers is pulled toward the market median (`0.2138`) by `n / (n + 8)`, so a single peer cannot set a price by itself.
2. **Size tilt.** The snapshot's own protocols show a slope of `-0.387` of multiple against TVL on a log-log fit. The model applies half of it around a `$50M` reference, clamped to `0.6–1.6`, so a giant treasury is not credited with a small protocol's multiple.
3. **Momentum.** A quarter of the seven-day TVL change reaches the value, clamped to `-50%`…`+60%`.
4. **Maturity.** A long record under DefiLlama lowers launch risk, so age adds `0.75 → 1.00` over 730 days; a protocol with no listing date is scored at 180 days.

`implied = TVL × category multiple × size tilt × momentum × maturity`, rounded to whole dollars, and the board is ranked on that figure.

The house rule that shapes the board: a protocol that records no token is not automatically a launch subject. Exchanges, later releases (`V2`, `V3`), wrapped, staked or bridged products of a token that already trades, venue products, and names that are bare tickers (an asset, and an asset is a token by definition) are benched with their reason written down. The watchlist's 40 protocols are always ranked.

## What is in here

- `main.ts` reads the snapshot, builds the board and writes `out/board.json`, `out/data.js`, the dashboard and the dossier.
- `lib/model.ts` holds the model, the board, the benched list and the farm plans.
- `vendor/makefun-board.ts` is the kit's vendored dossier builder, unchanged.
- `dashboard/` is the page: `index.html`, `app.css`, `app.js`, no network, no frameworks, under 64 KB of source. It reads `../data.js` and draws the board, the category book, the benched list, the live set, and a drawer with one protocol's arithmetic and farm steps.
- `screenshots/` holds the three views: the board, a protocol's detail, a filtered board.

## Run it

```sh
mkdir -p out
NODE_OPTIONS=--experimental-strip-types MAKEFUN_OUTPUT_DIR=out node main.ts --input <the kit's input/snapshot.json>
```

Then open `out/dashboard/index.html` in a browser. Two runs over the same snapshot write the same bytes.

## Farm plans

Each row's farm steps are written for a reader with nothing but an ordinary wallet: what to deposit, what to hold, what to watch, what it costs, and where the risk sits. They are steps through the protocol's own surfaces, not investment advice.

---

<sub>Entered on [make.fun](https://make.fun/?ref=arland-yusran&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>