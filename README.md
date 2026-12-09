[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/cendelobening/token-radar-01-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/cendelobening/token-radar-01-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

A token launch radar for make.fun's token-radar-01 bounty. It reads the sealed DefiLlama
snapshot (`/input/snapshot.json`: 758 protocols, 40 of them on the house watchlist), finds the
protocols that still record no token and are not a wrapped or staked product of one that trades,
prices what a launch of each would be worth — as a value **band** with a **confidence grade**,
not a bare point — and hands in a static dashboard that ranks them, each with the concrete
steps to farm it.

This is the radar-3 build: it ranks the snapshot's **whole pre-token universe** (198 of 198
protocols on this snapshot), where the previous build stopped at a $10,000,000 early-find
cutoff of its own and ranked 154.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node 22 or later, standard library only, no network. The run writes, into the output directory:

- `board.json` — the ranked board (`rows`, one object per protocol);
- `data.js` — the dashboard's dataset, written beside the page;
- `dashboard/` — the static page (board, filters, a detail view per protocol, methodology);
- `screenshots/` — the three hand-in screenshots;
- `dossier.json` — the judge's dossier, built with `buildDossier` from `vendor/makefun-board.ts`.

Running it twice writes the same bytes. The entrypoint also pre-flights the hand-in: it
refuses a dashboard whose source would overflow the dossier's text cap, and a screenshot past
the gate's byte or dimension caps, rather than handing in an entry the scorer zeroes.

## The board

- **Coverage.** Every watchlist slug is ranked (the floor), plus **every** other protocol in
  the snapshot that records no token and passes the derivative filter below — down to the
  snapshot's own $5,000,000 floor. There is no second, higher cutoff of the radar's own: the
  smaller early finds are ranked with the giants, and their bands and grades say how much
  weight each number can bear.
- **Derivative filter.** A protocol is left out when it is a product of something that already
  trades rather than a launch of its own — the house watchlist rule's own tests, applied to
  every row, above the floor as well as below it: its category is Bridge, Canonical Bridge,
  Liquid Staking, Liquid Restaking or Restaked BTC; its name carries a whole word *wrapped*,
  *staked* or *staking*; it ends in a version marker (V2, 2.0, …); it begins with an exchange's
  name; or it is a CEX. This is what keeps WBTC (a Bridge-category record with no token fields
  of its own and $7.9B of TVL) and USDT0 off the board: bridged forms of assets that already
  trade, not launches still to come. The snapshot carries no parent-protocol field, so names
  and categories are the evidence used, and the same test is applied to every protocol.
- **Separation.** Protocols whose token already trades are never ranked. The largest of them
  are listed in the dashboard apart, at the market's own market caps — they are the peer set
  the valuation multiples come from.

## The implied-value model (radar-3, banded peer-anchored)

```
implied = TVL x peerMultiple(category) x growthFactor x maturityFactor x breadthFactor
```

- **peerMultiple.** For every category, take the protocols whose token already trades and
  compute `mcap_usd / tvl_usd` — what the market pays per dollar of TVL there. The category's
  multiple is the **median** of those ratios, **shrunk toward the market-wide median** so thin
  categories cannot dominate on one observation:
  `multiple = clamp((n x categoryMedian + 4 x marketMedian) / (n + 4), 0.02, 2.00)`.
  A category with no trading peers gets the market median. This anchors every implied value in
  the snapshot's own market evidence instead of a single hand-picked TVL multiple.
- **The band.** A point value pretends to a precision one snapshot cannot carry, so every row
  also carries `implied_low_usd` / `implied_high_usd`: the same formula priced at the
  category's **first- and third-quartile** peer multiples, shrunk the same way. A wide band is
  information, not failure — it says the category's own market disagrees with itself.
- **The grade.** Every row is graded **A, B or C** for the evidence behind its number: A needs
  eight or more trading peers in the category and a complete record; C means the category has
  no trading peers at all, or the record lacks both a listing date and a seven-day change, so
  the market median is doing the work. On this snapshot the mix is A:67, B:113, C:18.
- **growthFactor** = `1 + clamp(change_7d, -50, +100)% x 0.35` — a protocol whose TVL is moving
  is worth more at launch than a shrinking one with the same size.
- **maturityFactor** = `0.75 + 0.25 x min(age_days, 1460) / 1460` (unknown listing date counts
  as 365 days) — years run with no token means an established user base to launch to.
- **breadthFactor** = `1 + 0.02 x min(chains - 1, 5)` — a protocol live on several chains has
  more wallets to launch to than a single-chain one of the same size; capped at 1.10x so it
  adjusts a ranking, never makes one.

Every row of `board.json` carries its own working (`model.peer_multiple`, `peer_multiple_low`,
`peer_multiple_high`, `peer_count`, `growth_factor`, `maturity_factor`, `breadth_factor`), and
the dashboard recomputes each value in the page and shows the arithmetic, the band and the
grade in the detail view, so board, code and screenshots agree. No protocol name is
special-cased anywhere: one function prices every row.

## Farm plans

Each row carries 3–12 steps (six, in practice) generated from the protocol's own record: the
category's core action (supply and borrow for a lender, vault deposits for a risk curator,
liquidity plus routed swaps for a DEX, mint-and-hold for RWA, and so on); a **second-chain
step** naming the protocol's next deployment when it has one; a **hold step that reads the
protocol's own seven-day trend** (a shrinking protocol gets a smaller, watched position; a
growing one a note to check whether the growth holds); a capital tier scaled to the protocol's
TVL ($100–$500); gas ranges for its chains; a weekly cadence; a hold window scaled to its age
(30–90 days); a monthly points/governance check; and log-keeping and safe-claim discipline.
Every step states what it costs and how long it takes, and each row carries its plan's capital
and hold window as data (`farm_capital_usd`, `farm_hold_days`) so the detail view can total
the plan's budget.

## Honest limits

The snapshot is one frozen fetch. TVL is the only size figure it carries — there are no fee or
revenue figures — and DefiLlama's record is not proof: a protocol may hold a token its record
does not show. That is why the board says a protocol *records no token*, never that it has
none, why every value arrives with its band and grade, and why an implied value is this
entry's own claim about a hypothetical launch, not a prediction that a token will be issued.

## Layout

- `main.ts` — the entrypoint: snapshot in, board, data, dashboard, screenshots, dossier out.
- `lib/model.ts` — the model: selection, peer multiples and quartiles, valuation, farm plans, gate self-check.
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte.
- `dashboard/` — `index.html`, `app.css`, `app.js`: the static page, no network, no framework.
- `screenshots/` — board, one protocol's detail view, one filtered view, rendered from this
  dashboard in a headless browser.
