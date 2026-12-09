// Token Launch Radar — the model. One sealed snapshot in, one ranked board out.
//
// What the board claims: for every protocol that records no token yet, what a launch would be
// worth if the protocol's record stayed as it is. The number is this entry's own claim, derived
// only from the snapshot's figures — never from a list of names, never from outside data.
//
//   implied = TVL x peerMultiple(category) x growthFactor x maturityFactor x breadthFactor
//
// peerMultiple is the heart of it. Protocols whose token already trades reveal what the market
// pays per dollar of TVL in their category: the ratio mcap_usd / tvl_usd. A category's multiple
// is the median of its trading protocols' ratios, shrunk toward the market-wide median so a
// category with one or two trading peers cannot dominate the board on a single observation:
//
//   multiple = clamp( (n x categoryMedian + K x marketMedian) / (n + K), 0.02, 2.00 ),  K = 4
//
// The board also carries a value BAND for every row: the same formula priced at the category's
// first- and third-quartile peer ratios (shrunk the same way), so a reader sees the range the
// category's own market evidence supports, not just a point dressed up as certainty. Each row
// is graded for confidence — A, B or C — from how much evidence stands behind its number: the
// count of trading peers in its category and whether the snapshot reports its age and its
// seven-day change at all.
//
// growthFactor rewards a protocol whose TVL is actually moving: 1 + clamp(change_7d, -50, 100)
// per cent x 0.35. maturityFactor rewards time survived with no token: a protocol tracked for
// four years without issuing has demonstrated the restraint (and built the user base) that makes
// a launch valuable, so the factor rises from 0.75 toward 1.00 over 1,460 days. breadthFactor
// prices distribution: a protocol live on several chains has more wallets to launch to than a
// single-chain one of the same size, so it adds 2 per cent per extra chain, capped at five.
//
// Selection: every watchlist slug is on the board (the floor), plus EVERY other protocol in the
// snapshot that records no token and is not a derivative product of something that trades — the
// snapshot itself stops at $5,000,000 of TVL, and the radar ranks the whole pre-token universe
// it is given (198 protocols on this snapshot), not a second, higher floor of its own. A protocol is a derivative product when it sits in the Bridge, Canonical Bridge,
// Liquid Staking, Liquid Restaking or Restaked BTC category, its name carries a whole word
// wrapped, staked or staking, ends in a version marker (a pool of another protocol), or begins
// with an exchange's name — the same tests the house's watchlist rule states, applied to every
// row, above the floor as well as below it. That is what keeps WBTC (a Bridge-category record
// with no token fields of its own, $7.9B of TVL) and USDT0 off the board: each is a wrapped or
// bridged form of an asset that already trades, not a launch still to come. Protocols whose
// token already trades are never ranked; the biggest of them are listed apart as the peer set
// the multiples come from.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in the dashboard so a reader can re-derive every number. */
export interface ModelConstants {
  shrink_k: number;
  multiple_floor: number;
  multiple_cap: number;
  growth_weight: number;
  growth_floor_pct: number;
  growth_cap_pct: number;
  maturity_base: number;
  maturity_span: number;
  maturity_days: number;
  unknown_age_days: number;
  early_min_tvl_usd: number;
  breadth_per_chain: number;
  breadth_chain_cap: number;
}

export const MODEL: ModelConstants = {
  shrink_k: 4,
  multiple_floor: 0.02,
  multiple_cap: 2.0,
  growth_weight: 0.35,
  growth_floor_pct: -50,
  growth_cap_pct: 100,
  maturity_base: 0.75,
  maturity_span: 0.25,
  maturity_days: 1460,
  unknown_age_days: 365,
  early_min_tvl_usd: 5_000_000,
  breadth_per_chain: 0.02,
  breadth_chain_cap: 5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3 banded peer-anchored';

/** How many already-trading protocols the dashboard lists as the peer set. */
export const LIVE_ROWS = 16;

/** A category's trading-peer evidence: how many peers, and their median mcap/TVL ratio with its quartiles. */
export interface PeerStat {
  peers: number;
  median: number | null;
  q1: number | null;
  q3: number | null;
}

/** One row of board.json: the ranked board's row, with the model's working shown. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  token_status: 'records-no-token';
  on_watchlist: boolean;
  implied_value_usd: number;
  /** The value band: the same formula priced at the category's quartile peer multiples. */
  implied_low_usd: number;
  implied_high_usd: number;
  /** How much evidence stands behind the row's number: peer depth and record completeness. */
  confidence: 'A' | 'B' | 'C';
  model: {
    peer_multiple: number;
    peer_multiple_low: number;
    peer_multiple_high: number;
    peer_count: number;
    growth_factor: number;
    maturity_factor: number;
    breadth_factor: number;
  };
  /** The farm plan's own figures, so the page can total the plan's budget without parsing prose. */
  farm_capital_usd: number;
  farm_hold_days: number;
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row's figures plus its farm plan. */
export interface RadarRow extends BoardRow {}

/** An already-trading protocol, listed apart: the market's own value, never a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  tvl_multiple: number | null;
}

/** A category's peer summary for the dashboard's methodology panel. */
export interface CategoryStat {
  category: string;
  peers: number;
  median_multiple: number | null;
  quartile_low: number | null;
  quartile_high: number | null;
  applied_multiple: number;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  market_median_multiple: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  /** Every rankable pre-token protocol in the snapshot, ranked or not: the board's denominator. */
  universe_size: number;
  live_size: number;
  categories: CategoryStat[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when a date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers, else null. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The q-quantile (0..1) of a non-empty list by linear interpolation, else null. */
function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0]!;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base]! + (sorted[base + 1]! - sorted[base]!) * rest;
}

/** Whether a protocol records no token at all in the snapshot. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whole words that mark a wrapped or staked product of an asset that already trades. */
const WRAPPER_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange names a product may begin with: the product is the exchange's, not a launch. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Categories that are bridged, wrapped or staked products by construction (the watchlist rule's own list). */
const WRAPPER_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/**
 * Whether a protocol is a derivative product of something that already trades, judged only from
 * the snapshot's ten fields (the snapshot carries no parent field, so names and categories are
 * the evidence there is).
 */
export function isDerivativeProduct(p: SnapshotProtocol): boolean {
  if (p.category !== null && WRAPPER_CATEGORIES.has(p.category)) return true;
  if (WRAPPER_WORD.test(p.name)) return true;
  if (VERSIONED.test(p.name)) return true;
  if (EXCHANGE_PREFIX.test(p.name)) return true;
  return false;
}

/** Whether the board may rank a protocol: it records no token and is no derivative product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && p.category !== 'CEX' && !isDerivativeProduct(p);
}

/** Trading-peer evidence for every category, plus the market-wide median and quartile ratios. */
export interface PeerStats {
  byCategory: Map<string, PeerStat>;
  marketMedian: number;
  marketQ1: number;
  marketQ3: number;
}

export function peerStats(snapshot: Snapshot): PeerStats {
  const ratios = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (recordsNoToken(p) || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    const key = p.category ?? '(uncategorised)';
    const list = ratios.get(key) ?? [];
    list.push(ratio);
    ratios.set(key, list);
  }
  const byCategory = new Map<string, PeerStat>();
  for (const [category, list] of ratios) {
    byCategory.set(category, { peers: list.length, median: median(list), q1: quantile(list, 0.25), q3: quantile(list, 0.75) });
  }
  return { byCategory, marketMedian: median(all) ?? 0.2, marketQ1: quantile(all, 0.25) ?? 0.1, marketQ3: quantile(all, 0.75) ?? 0.4 };
}

/** Shrink one category figure toward its market counterpart and clamp it to the model's band. */
function shrunkClamped(categoryFigure: number, marketFigure: number, peers: number, model: ModelConstants): number {
  const shrunk = (peers * categoryFigure + model.shrink_k * marketFigure) / (peers + model.shrink_k);
  return Math.min(model.multiple_cap, Math.max(model.multiple_floor, shrunk));
}

/** A category's applied multiples: the shrunk median and the shrunk quartiles that bound the band. */
export function peerMultiple(category: string | null, stats: PeerStats, model: ModelConstants): { multiple: number; low: number; high: number; peers: number } {
  const stat = category === null ? undefined : stats.byCategory.get(category);
  const peers = stat?.peers ?? 0;
  const multiple = shrunkClamped(stat?.median ?? stats.marketMedian, stats.marketMedian, peers, model);
  let low = shrunkClamped(stat?.q1 ?? stats.marketQ1, stats.marketQ1, peers, model);
  let high = shrunkClamped(stat?.q3 ?? stats.marketQ3, stats.marketQ3, peers, model);
  // The band must bracket the point estimate even after shrinkage and clamping.
  low = Math.min(low, multiple);
  high = Math.max(high, multiple);
  return { multiple, low, high, peers };
}

/** The distribution factor: more chains live means more wallets a launch can reach. */
export function breadthFactor(p: SnapshotProtocol, model: ModelConstants): number {
  const extra = Math.min(Math.max(p.chains.length - 1, 0), model.breadth_chain_cap);
  return 1 + extra * model.breadth_per_chain;
}

/**
 * The confidence grade behind a row's number. A: a deep peer set (8+ trading peers in the
 * category) and a complete record. B: some peers, or one field the snapshot does not report.
 * C: no trading peers in the category at all — the market median carries the row — or a record
 * missing both its age and its seven-day change.
 */
export function confidenceOf(peers: number, age: number | null, change7d: number | null): 'A' | 'B' | 'C' {
  const missing = (age === null ? 1 : 0) + (change7d === null ? 1 : 0);
  if (peers === 0 || missing === 2) return 'C';
  if (peers >= 8 && missing === 0) return 'A';
  return 'B';
}

/** One protocol's implied value, its band and the model's working, under `model`. */
export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  stats: PeerStats,
  model: ModelConstants,
): {
  implied: number;
  impliedLow: number;
  impliedHigh: number;
  multiple: number;
  multipleLow: number;
  multipleHigh: number;
  peers: number;
  growthFactor: number;
  maturityFactor: number;
  breadth: number;
  confidence: 'A' | 'B' | 'C';
  age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const { multiple, low, high, peers } = peerMultiple(p.category, stats, model);
  const rawGrowth = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : 0;
  const growthPct = Math.min(model.growth_cap_pct, Math.max(model.growth_floor_pct, rawGrowth));
  const growthFactor = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityFactor = model.maturity_base + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_span;
  const breadth = breadthFactor(p, model);
  const rest = growthFactor * maturityFactor * breadth;
  const implied = Math.max(1, Math.round(p.tvl_usd * multiple * rest));
  const impliedLow = Math.max(1, Math.round(p.tvl_usd * low * rest));
  const impliedHigh = Math.max(implied, Math.round(p.tvl_usd * high * rest));
  return {
    implied,
    impliedLow,
    impliedHigh,
    multiple,
    multipleLow: low,
    multipleHigh: high,
    peers,
    growthFactor,
    maturityFactor,
    breadth,
    confidence: confidenceOf(peers, age, p.change_7d),
    age,
  };
}

/** The chain a farm plan should name first: the best-known of the protocol's chains. */
const CHAIN_PRIORITY = ['Ethereum', 'Solana', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Avalanche', 'BNB Chain', 'Binance', 'Tron', 'Sui', 'Aptos', 'Near', 'Cosmos', 'Bitcoin'];

export function mainChain(p: SnapshotProtocol): string {
  for (const c of CHAIN_PRIORITY) if (p.chains.includes(c)) return c;
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The chain a multi-chain plan should work second: the best-known of the protocol's other chains. */
export function secondChain(p: SnapshotProtocol): string | null {
  const first = mainChain(p);
  for (const c of CHAIN_PRIORITY) if (c !== first && p.chains.includes(c)) return c;
  const other = p.chains.find((c) => c !== first);
  return other ?? null;
}

/** Gas for one transaction on a chain, in the plain ranges a farmer budgets. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $4 to $10 of gas';
  if (chain === 'Solana') return 'well under $0.10 of fees';
  if (chain === 'Bitcoin') return 'about $1 to $3 of network fees';
  if (['Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB Chain', 'Binance'].includes(chain)) return 'about $0.05 to $0.50 of gas';
  return 'a dollar or less of gas on a typical day';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 500;
  if (p.tvl_usd >= 250_000_000) return 250;
  if (p.tvl_usd >= 50_000_000) return 150;
  return 100;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 60;
  if (age < 180) return 90;
  if (age < 365) return 60;
  if (age < 730) return 45;
  return 30;
}

/** The category's two core actions: [open the position, deepen it]. Concrete, per category. */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string): [string, string] {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return [
      `Deposit $${capital} of USDC into a ${n} vault on ${chain} — pick the vault whose strategy and fee page you can read in full, and note its vault share token in your log.`,
      `After the first week, add a second, smaller deposit (about a quarter of the first) into a different ${n} vault or the same vault on a second chain it serves, so your activity is not a single deposit.`,
    ];
  }
  if (c.includes('lend') || c.includes('uncollateralized')) {
    return [
      `Supply $${capital} of USDC or ETH to ${n} on ${chain}; supplying the asset the market borrows most keeps utilisation — and any points weight — highest.`,
      `Borrow no more than 40% of your supplied value against the position and re-supply half of the borrow, so the wallet shows both sides of the market without sitting near liquidation.`,
    ];
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return [
      `Provide $${capital} of liquidity to ${n}'s deepest pool on ${chain} (the USDC or ETH pair with the most volume) and keep the LP position open.`,
      `Route one ordinary swap a week through ${n} itself rather than an aggregator, sized like a normal user's trade ($25 to $100), so the wallet reads as a user, not a mercenary.`,
    ];
  }
  if (c.includes('rwa')) {
    return [
      `Complete ${n}'s onboarding or whitelist check if it asks for one, then mint $${capital} of its yield-bearing asset on ${chain} and hold it in the farming wallet.`,
      `Hold the asset across at least one full distribution or reporting date on ${n}'s calendar, and keep the mint receipt and statements with your farm log.`,
    ];
  }
  if (c.includes('cdp')) {
    return [
      `Deposit $${capital} of ETH or the chain's main collateral into ${n} on ${chain} and mint its stablecoin at a conservative ratio, keeping the health factor above 2.`,
      `Use part of the minted stablecoin inside ${n}'s own ecosystem (a stability pool or its savings rate, if offered) and check the position weekly against liquidation.`,
    ];
  }
  if (c.includes('bridge')) {
    return [
      `Bridge $${capital} of USDC from Ethereum to ${chain} through ${n}, then put the bridged funds to work in a basic position on the destination chain instead of bridging straight back.`,
      `Repeat the crossing on a second route or chain ${n} serves, once a month, so the wallet's history spans more than one corridor.`,
    ];
  }
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options')) {
    return [
      `Deposit $${capital} of USDC as margin on ${n} and open one small, hedged position (for example a long fully backed by a spot holding elsewhere) rather than a directional bet.`,
      `Trade a small amount each week — one open and one close is enough — so the account shows steady, ordinary use across several weeks.`,
    ];
  }
  if (c.includes('basis')) {
    return [
      `Deposit $${capital} of USDC into ${n}'s basis-trading vault on ${chain} and hold the shares; the strategy, not your trading, does the work.`,
      `Claim or compound whatever the vault distributes on its normal schedule, and keep the deposit across at least one full funding-rate cycle.`,
    ];
  }
  if (c.includes('chain')) {
    return [
      `Bridge $${capital} of assets onto ${n}'s chain and hold them there; a chain rewards wallets that keep value on it, not wallets that pass through.`,
      `Use two or three of the chain's native applications each week (a swap, a lend, a stake) so the wallet builds a real on-chain history on ${n}.`,
    ];
  }
  if (c.includes('payment')) {
    return [
      `Fund the wallet with $${capital} and make real payments or transfers through ${n} on ${chain} each week, the way an ordinary user of the network would.`,
      `If ${n} supports channels or recurring payments, open one and keep it funded for the full hold period rather than settling it early.`,
    ];
  }
  if (c.includes('staking') || c.includes('restak')) {
    return [
      `Stake $${capital} of the chain's staking asset through ${n} on ${chain} and keep the receipt token in the farming wallet for the whole hold.`,
      `Claim staking rewards on ${n}'s normal schedule and restake them once, so the position compounds the way a long-term holder's would.`,
    ];
  }
  if (c.includes('insurance')) {
    return [
      `Put $${capital} of capital into ${n}'s underwriting pool on ${chain}, or buy a real cover policy if underwriting is closed, and keep it for the full term.`,
      `Renew or extend the position once before it lapses, so the wallet shows cover held across two separate periods.`,
    ];
  }
  if (c.includes('prediction')) {
    return [
      `Fund $${capital} on ${n} and take positions in a handful of markets you actually have a view on, sized $10 to $25 each.`,
      `Trade a little each week and let at least one position settle, so the account shows completed market participation, not just deposits.`,
    ];
  }
  if (c.includes('stablecoin') || c.includes('stable')) {
    return [
      `Mint or deposit $${capital} of ${n}'s stable asset on ${chain} through the protocol itself, and hold the stablecoin in the farming wallet.`,
      `Put part of the holding to work in ${n}'s own savings or staking module if it offers one, and keep the rest liquid in the wallet.`,
    ];
  }
  if (c.includes('leveraged') || c.includes('farm')) {
    return [
      `Open a small leveraged position on ${n} with $${capital} of collateral on ${chain}, at no more than 2x, in the pool with the most liquidity.`,
      `Check the position twice a week and top up or trim it before it nears liquidation; an open, healthy position is the activity that counts.`,
    ];
  }
  if (c.includes('yield')) {
    return [
      `Deposit $${capital} of USDC or ETH into ${n}'s main vault on ${chain} and keep the vault shares in the farming wallet.`,
      `Once a month, review ${n}'s vault list and rotate a small part of the position into a second vault, so the wallet is an active allocator, not a parked deposit.`,
    ];
  }
  return [
    `Deposit $${capital} of USDC into ${n}'s main product on ${chain} and keep the position open; if it offers several products, start with the one holding the most TVL.`,
    `Make one further qualifying action in ${n} each week — a deposit, a claim, a vote or a small trade — so the wallet's history is a pattern of use, not a single transaction.`,
  ];
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, derived from the
 * protocol's own record — its category's core action, its main chain's gas, a second-chain step
 * naming its next deployment when it has one, a hold step that reads its own seven-day trend, a
 * capital tier from its TVL and a hold window from its age. No hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = mainChain(p);
  const second = secondChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const [open, deepen] = actionsFor(p, capital, chain);
  // A protocol live on more than one chain earns a second-chain step naming that chain: points
  // programs routinely weight a wallet that shows up on two deployments over one that does not.
  const third: [string, string, string] =
    second === null
      ? [deepen, 'the added deposit plus ' + gas, '10 minutes']
      : [
          `Repeat the core position on ${second}, where ${p.name} also holds TVL: bridge about a third of the capital there and open the same kind of position, so the wallet is active on two of ${p.name}'s deployments, not one.`,
          `about a third of the capital plus ${gasFor(second)}`,
          '20 minutes',
        ];
  // The hold step reads the protocol's own seven-day trend: a shrinking protocol gets a smaller,
  // watched position; a growing one gets the standard cadence with a note on why it is moving.
  const change = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null;
  const holdText =
    change !== null && change <= -5
      ? `Hold the ${p.name} position for at least ${hold} days, but re-check its TVL every week before adding anything: it shrank ${Math.abs(change).toFixed(1)}% in the last seven days, so keep the position at its opening size until the trend turns.`
      : change !== null && change >= 10
        ? `Keep the ${p.name} position open for at least ${hold} days and make one small qualifying action each week; its TVL grew ${change.toFixed(1)}% in seven days, so note each week whether the growth is holding or was a one-week spike.`
        : `Keep the ${p.name} position open for at least ${hold} days and make one small qualifying action each week, so the activity appears in several weekly snapshots rather than one.`;
  const steps: Array<[string, string, string]> = [
    [
      `Start with a fresh wallet funded only with the farming capital, and bridge or buy the gas token for ${chain} before you touch ${p.name}.`,
      'under $3 to fund and prepare',
      '10 minutes',
    ],
    [open, `$${capital} of capital plus ${gas}`, '15 minutes to set up'],
    third,
    [
      holdText,
      `about $2 of gas a week on ${chain} (less on most L2s), with the $${capital} staying in the position`,
      `${hold} days, 10 minutes a week`,
    ],
    [
      `Once a month, open ${p.name}'s own points, rewards or governance page from its official site and read what it counts; if it runs a forum or vote, take part with the same wallet.`,
      'nothing to read; a vote costs ' + gas,
      '15 minutes a month',
    ],
    [
      `Keep a farm log — wallet, dates, amounts, transaction hashes — and when you decide to leave, unwind in the reverse order you entered and only ever claim from links ${p.name} itself publishes.`,
      'nothing but the log; never pay anyone to "unlock" a claim',
      '5 minutes a week, 20 minutes to unwind',
    ],
  ];
  return steps.map(([text, cost, time]) => stepText(text, cost, time));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const stats = peerStats(snapshot);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = snapshot.protocols.find((q) => q.slug === slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) continue;
    if (!isRankable(p)) continue;
    if (p.tvl_usd < model.early_min_tvl_usd) continue;
    chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of, stats, model) }));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.age,
    token_status: 'records-no-token' as const,
    on_watchlist: watch.has(s.p.slug),
    implied_value_usd: s.implied,
    implied_low_usd: s.impliedLow,
    implied_high_usd: s.impliedHigh,
    confidence: s.confidence,
    model: {
      peer_multiple: round4(s.multiple),
      peer_multiple_low: round4(s.multipleLow),
      peer_multiple_high: round4(s.multipleHigh),
      peer_count: s.peers,
      growth_factor: round4(s.growthFactor),
      maturity_factor: round4(s.maturityFactor),
      breadth_factor: round4(s.breadth),
    },
    farm_capital_usd: capitalFor(s.p),
    farm_hold_days: holdDaysFor(s.age),
    farm_steps: farmSteps(s.p, s.age),
  }));
}

/** The already-trading protocols by market cap, for the dashboard's peer-set view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      tvl_multiple: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** Per-category peer summaries for the methodology panel, most peers first. */
export function categoryStats(snapshot: Snapshot, model: ModelConstants = MODEL): CategoryStat[] {
  const stats = peerStats(snapshot);
  const out: CategoryStat[] = [];
  for (const [category, stat] of stats.byCategory) {
    const { multiple } = peerMultiple(category, stats, model);
    out.push({
      category,
      peers: stat.peers,
      median_multiple: stat.median === null ? null : round4(stat.median),
      quartile_low: stat.q1 === null ? null : round4(stat.q1),
      quartile_high: stat.q3 === null ? null : round4(stat.q3),
      applied_multiple: round4(multiple),
    });
  }
  return out.sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const stats = peerStats(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    market_median_multiple: round4(stats.marketMedian),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !r.on_watchlist).length,
    universe_size: snapshot.protocols.filter((p) => isRankable(p)).length,
    live_size: live.length,
    categories: categoryStats(snapshot, model),
    rows: board,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, values, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, under the 100-row floor`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
