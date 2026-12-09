// Token Launch Radar — the scoring model (radar-3, banded peer-anchored).
//
// The model takes one sealed snapshot and produces one ranked board. For every
// protocol in the snapshot that has not issued a token, it estimates what a
// launch would be worth if nothing about the protocol changed:
//
//     implied = TVL x peerMultiple x growthFactor x maturityFactor x breadthFactor
//
// peerMultiple is learned from the snapshot itself. Protocols whose token
// already trades disclose, through mcap_usd / tvl_usd, what the market pays for
// a dollar of TVL in their category. A category's headline multiple is the
// median of its trading peers' ratios, pulled toward the market-wide median
// with a shrinkage weight so a thin category cannot rule the board on one or
// two observations:
//
//     multiple = clamp((n x categoryMedian + K x marketMedian) / (n + K), 0.02, 2.00),  K = 4
//
// Every row also carries a value band: the identical formula evaluated at the
// category's first- and third-quartile peer ratios (shrunk the same way), plus
// a confidence grade — A, B or C — summarising how much evidence backs the
// figure: the depth of the category's peer set and whether the record reports
// an age and a seven-day change at all.
//
// The remaining factors:
//   growthFactor    1 + clamp(change_7d, -50%, +100%) x 0.35 — rewards TVL that moves.
//   maturityFactor  0.75 rising linearly to 1.00 across 1,460 days tracked with no
//                   token issued — survival without a launch is itself evidence.
//   breadthFactor   1 + 2% per additional chain, at most five extra chains — a
//                   protocol live on more chains has more wallets to launch to.
//
// Who gets ranked: the whole pre-token universe the snapshot carries. Every
// watchlist slug is on the board by construction, and so is every other
// protocol that records no token and is not a derivative of something that
// already trades. The snapshot's own $5,000,000 TVL floor is the only size
// cutoff; the radar adds no second floor of its own (198 protocols qualify on
// this snapshot). Derivative products are recognised from the snapshot's ten
// fields alone: a wrapper category (Bridge, Canonical Bridge, Liquid Staking,
// Liquid Restaking, Restaked BTC), a whole word wrapped / staked / staking in
// the name, a trailing version marker (a pool of another protocol), or a name
// opening with an exchange's name. Those tests are what keep records such as
// WBTC and USDT0 — wrapped forms of assets that already trade — off the board.
// Protocols whose token trades are never ranked; the largest of them are
// listed separately as the peer set the multiples are drawn from.

/* ------------------------------------------------------------------ types */

/** One protocol record, exactly as the sealed snapshot carries it. */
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

/** The snapshot document as a whole. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants. The dashboard prints them so any figure can be re-derived. */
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

/** Version label for this model; the dashboard displays it verbatim. */
export const MODEL_VERSION = 'radar-3 banded peer-anchored';

/** How many trading protocols the dashboard shows as the visible peer set. */
export const LIVE_ROWS = 16;

/** Trading-peer evidence for one category: peer count plus median and quartile ratios. */
export interface PeerStat {
  peers: number;
  median: number | null;
  q1: number | null;
  q3: number | null;
}

/** A single row of board.json — the ranked figure with the model's working attached. */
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
  /** Band edges: the same formula priced at the category's quartile peer multiples. */
  implied_low_usd: number;
  implied_high_usd: number;
  /** Evidence grade behind the row's number: peer depth and record completeness. */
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
  /** The farm plan's headline figures, carried as data so the page need not parse prose. */
  farm_capital_usd: number;
  farm_hold_days: number;
  farm_steps: string[];
}

/** The dashboard's per-row view: a board row, farm plan included. */
export interface RadarRow extends BoardRow {}

/** A protocol whose token already trades, listed apart at the market's own value. */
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

/** One category's peer summary, for the dashboard's methodology panel. */
export interface CategoryStat {
  category: string;
  peers: number;
  median_multiple: number | null;
  quartile_low: number | null;
  quartile_high: number | null;
  applied_multiple: number;
}

/** The complete payload the dashboard renders. */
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
  /** All rankable pre-token protocols in the snapshot: the board's denominator. */
  universe_size: number;
  live_size: number;
  categories: CategoryStat[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Raised when a snapshot is not in a shape this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

/* ------------------------------------------------------- numeric helpers */

const MS_PER_DAY = 86_400_000;

/** Round to four decimal places, the precision the board publishes its factors at. */
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Clamp `n` into the inclusive range [lo, hi]. */
const clampTo = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** An ascending copy of a list of numbers; the input is left untouched. */
function ascending(values: number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

/** The middle value of a list, or the mean of the two middle values; null when empty. */
function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const ordered = ascending(values);
  const half = Math.floor(ordered.length / 2);
  if (ordered.length % 2 === 1) return ordered[half]!;
  return (ordered[half - 1]! + ordered[half]!) / 2;
}

/** The q-quantile (0..1) of a list by linear interpolation between closest ranks; null when empty. */
function quantileOf(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const ordered = ascending(values);
  if (ordered.length === 1) return ordered[0]!;
  const position = (ordered.length - 1) * q;
  const lower = Math.floor(position);
  const fraction = position - lower;
  return ordered[lower]! + (ordered[lower + 1]! - ordered[lower]!) * fraction;
}

/**
 * Whole days from `listedAt` until `asOf`, never negative. Returns null when
 * either date is missing or unparseable — an unknown age is data, not zero.
 */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const end = Date.parse(`${asOf}T00:00:00Z`);
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(end) || !Number.isFinite(start)) return null;
  return Math.max(0, Math.floor((end - start) / MS_PER_DAY));
}

/* --------------------------------------------------- protocol classification */

/** True when the snapshot shows no token for a protocol: no cap, no listing id, no symbol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** A trailing release marker in a name: the record is a pool of another protocol. */
const TRAILING_VERSION = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whole words that mark a wrapped or staked form of an asset that already trades. */
const WRAPPER_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange names: a product whose name opens with one belongs to that exchange. */
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Categories that are bridged, wrapped or staked products by construction. */
const WRAPPER_CATEGORIES: ReadonlySet<string> = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
]);

/**
 * True when a protocol is a derivative product of something that already
 * trades. The snapshot has no parent field, so the judgement rests on the
 * category and the name — the same evidence the watchlist rule itself uses.
 */
export function isDerivativeProduct(p: SnapshotProtocol): boolean {
  if (p.category !== null && WRAPPER_CATEGORIES.has(p.category)) return true;
  if (WRAPPER_WORD.test(p.name)) return true;
  if (TRAILING_VERSION.test(p.name)) return true;
  if (EXCHANGE_NAME.test(p.name)) return true;
  return false;
}

/** True when the board may rank a protocol: tokenless, not an exchange, not a derivative. */
export function isRankable(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && p.category !== 'CEX' && !isDerivativeProduct(p);
}

/* --------------------------------------------------------- peer evidence */

/** Peer evidence for the whole snapshot: per-category stats plus market-wide figures. */
export interface PeerStats {
  byCategory: Map<string, PeerStat>;
  marketMedian: number;
  marketQ1: number;
  marketQ3: number;
}

/** Bucket key for a protocol's category; uncategorised records share one bucket. */
const categoryKey = (p: SnapshotProtocol): string => p.category ?? '(uncategorised)';

/**
 * Gather the mcap/TVL ratios of every trading protocol — the only place the
 * model learns what a dollar of TVL is worth — grouped by category, then
 * summarise each group and the market as a whole. A protocol counts as a peer
 * only when it trades (records a token) with a positive cap and positive TVL.
 * The market fallbacks (0.2 / 0.1 / 0.4) apply only when the snapshot carries
 * no trading protocol at all.
 */
export function peerStats(snapshot: Snapshot): PeerStats {
  const ratiosByCategory = new Map<string, number[]>();
  const everyRatio: number[] = [];
  for (const p of snapshot.protocols) {
    if (recordsNoToken(p)) continue;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    everyRatio.push(ratio);
    const key = categoryKey(p);
    const bucket = ratiosByCategory.get(key);
    if (bucket === undefined) ratiosByCategory.set(key, [ratio]);
    else bucket.push(ratio);
  }
  const byCategory = new Map<string, PeerStat>();
  for (const [category, ratios] of ratiosByCategory) {
    byCategory.set(category, {
      peers: ratios.length,
      median: medianOf(ratios),
      q1: quantileOf(ratios, 0.25),
      q3: quantileOf(ratios, 0.75),
    });
  }
  return {
    byCategory,
    marketMedian: medianOf(everyRatio) ?? 0.2,
    marketQ1: quantileOf(everyRatio, 0.25) ?? 0.1,
    marketQ3: quantileOf(everyRatio, 0.75) ?? 0.4,
  };
}

/**
 * Blend a category figure toward its market-wide counterpart. The blend
 * weight is the peer count against the model's shrinkage constant, so deep
 * categories mostly speak for themselves and thin ones lean on the market;
 * the result is clamped into the model's multiple band.
 */
function blendWithMarket(categoryFigure: number, marketFigure: number, peers: number, model: ModelConstants): number {
  const blended = (peers * categoryFigure + model.shrink_k * marketFigure) / (peers + model.shrink_k);
  return clampTo(blended, model.multiple_floor, model.multiple_cap);
}

/**
 * The multiples one category is priced at: the shrunk median, and the shrunk
 * first and third quartiles that bound its value band. A category with no
 * trading peers falls back to the market figures throughout, and the band is
 * forced to bracket the point estimate after blending and clamping.
 */
export function peerMultiple(
  category: string | null,
  stats: PeerStats,
  model: ModelConstants,
): { multiple: number; low: number; high: number; peers: number } {
  const stat = category === null ? undefined : stats.byCategory.get(category);
  const peers = stat?.peers ?? 0;
  const multiple = blendWithMarket(stat?.median ?? stats.marketMedian, stats.marketMedian, peers, model);
  const low = Math.min(blendWithMarket(stat?.q1 ?? stats.marketQ1, stats.marketQ1, peers, model), multiple);
  const high = Math.max(blendWithMarket(stat?.q3 ?? stats.marketQ3, stats.marketQ3, peers, model), multiple);
  return { multiple, low, high, peers };
}

/* -------------------------------------------------------------- row pricing */

/** The distribution factor: each extra chain is more wallets a launch can reach. */
export function breadthFactor(p: SnapshotProtocol, model: ModelConstants): number {
  const extraChains = clampTo(p.chains.length - 1, 0, model.breadth_chain_cap);
  return 1 + extraChains * model.breadth_per_chain;
}

/**
 * Grade the evidence behind a row's number. A needs a deep peer set (eight or
 * more trading peers in the category) and a complete record. C means the
 * market median is carrying the row — no trading peers in its category — or
 * the record reports neither its age nor its seven-day change. B is everything
 * in between.
 */
export function confidenceOf(peers: number, age: number | null, change7d: number | null): 'A' | 'B' | 'C' {
  const gaps = (age === null ? 1 : 0) + (change7d === null ? 1 : 0);
  if (peers === 0 || gaps === 2) return 'C';
  if (peers >= 8 && gaps === 0) return 'A';
  return 'B';
}

/** The full pricing of one protocol: value, band, and every factor that produced them. */
export interface PricedRow {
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
}

/**
 * Price one protocol under the model. The point value and both band edges
 * share a single combined adjustment (growth x maturity x breadth); only the
 * multiple varies between them. Values are whole dollars, floored at $1, and
 * the band's top edge never sits below the point value.
 */
export function impliedValue(p: SnapshotProtocol, asOf: string, stats: PeerStats, model: ModelConstants): PricedRow {
  const age = ageDays(asOf, p.listed_at);
  const band = peerMultiple(p.category, stats, model);

  const reportedChange = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : 0;
  const growthPct = clampTo(reportedChange, model.growth_floor_pct, model.growth_cap_pct);
  const growthFactor = 1 + (growthPct / 100) * model.growth_weight;

  const effectiveAge = clampTo(age ?? model.unknown_age_days, 0, model.maturity_days);
  const maturityFactor = model.maturity_base + (effectiveAge / model.maturity_days) * model.maturity_span;

  const breadth = breadthFactor(p, model);
  const adjustment = growthFactor * maturityFactor * breadth;

  const implied = Math.max(1, Math.round(p.tvl_usd * band.multiple * adjustment));
  const impliedLow = Math.max(1, Math.round(p.tvl_usd * band.low * adjustment));
  const impliedHigh = Math.max(implied, Math.round(p.tvl_usd * band.high * adjustment));

  return {
    implied,
    impliedLow,
    impliedHigh,
    multiple: band.multiple,
    multipleLow: band.low,
    multipleHigh: band.high,
    peers: band.peers,
    growthFactor,
    maturityFactor,
    breadth,
    confidence: confidenceOf(band.peers, age, p.change_7d),
    age,
  };
}

/* -------------------------------------------------------------- farm plans */

/** Chains in the order a farm plan should prefer them: best-known first. */
const CHAIN_PRIORITY = ['Ethereum', 'Solana', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Avalanche', 'BNB Chain', 'Binance', 'Tron', 'Sui', 'Aptos', 'Near', 'Cosmos', 'Bitcoin'];

/** The chain a farm plan should work first: the best-known of the protocol's chains. */
export function mainChain(p: SnapshotProtocol): string {
  const preferred = CHAIN_PRIORITY.find((c) => p.chains.includes(c));
  if (preferred !== undefined) return preferred;
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The chain a multi-chain plan should work second, or null when there is none. */
export function secondChain(p: SnapshotProtocol): string | null {
  const first = mainChain(p);
  const preferred = CHAIN_PRIORITY.find((c) => c !== first && p.chains.includes(c));
  if (preferred !== undefined) return preferred;
  return p.chains.find((c) => c !== first) ?? null;
}

/** Chains whose per-transaction cost sits in the cheapest band a farmer budgets for. */
const CHEAP_GAS_CHAINS: ReadonlySet<string> = new Set(['Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB Chain', 'Binance']);

/** The gas budget line for one transaction on a chain, in plain farmer's ranges. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $4 to $10 of gas';
  if (chain === 'Solana') return 'well under $0.10 of fees';
  if (chain === 'Bitcoin') return 'about $1 to $3 of network fees';
  if (CHEAP_GAS_CHAINS.has(chain)) return 'about $0.05 to $0.50 of gas';
  return 'a dollar or less of gas on a typical day';
}

/** Capital tiers by TVL: [minimum TVL, position size], richest tier first. */
const CAPITAL_TIERS: ReadonlyArray<readonly [number, number]> = [
  [1_000_000_000, 500],
  [250_000_000, 250],
  [50_000_000, 150],
];

/** How much capital one farm position needs, scaled to the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  for (const [floor, capital] of CAPITAL_TIERS) if (p.tvl_usd >= floor) return capital;
  return 100;
}

/** How long to hold, from the protocol's age: younger protocols earn a longer window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 60;
  if (age < 180) return 90;
  if (age < 365) return 60;
  if (age < 730) return 45;
  return 30;
}

/** What a category rule needs to write its two steps: the protocol's name, capital and main chain. */
interface PlanContext {
  name: string;
  capital: number;
  chain: string;
}

/**
 * The category playbook: [category keywords, the two core actions — open the
 * position, then deepen it]. Rules are tried in order and the first whose
 * keyword appears in the protocol's lower-cased category writes the plan's
 * core; a protocol whose category matches nothing falls through to the
 * generic pair after the table.
 */
const CATEGORY_PLAYBOOK: ReadonlyArray<readonly [readonly string[], (ctx: PlanContext) => [string, string]]> = [
  [['risk curator', 'curator', 'allocator'], ({ name: n, capital, chain }) => [
    `Deposit $${capital} of USDC into a ${n} vault on ${chain} — pick the vault whose strategy and fee page you can read in full, and note its vault share token in your log.`,
    `After the first week, add a second, smaller deposit (about a quarter of the first) into a different ${n} vault or the same vault on a second chain it serves, so your activity is not a single deposit.`,
  ]],
  [['lend', 'uncollateralized'], ({ name: n, capital, chain }) => [
    `Supply $${capital} of USDC or ETH to ${n} on ${chain}; supplying the asset the market borrows most keeps utilisation — and any points weight — highest.`,
    `Borrow no more than 40% of your supplied value against the position and re-supply half of the borrow, so the wallet shows both sides of the market without sitting near liquidation.`,
  ]],
  [['dex', 'liquidity manager'], ({ name: n, capital, chain }) => [
    `Provide $${capital} of liquidity to ${n}'s deepest pool on ${chain} (the USDC or ETH pair with the most volume) and keep the LP position open.`,
    `Route one ordinary swap a week through ${n} itself rather than an aggregator, sized like a normal user's trade ($25 to $100), so the wallet reads as a user, not a mercenary.`,
  ]],
  [['rwa'], ({ name: n, capital, chain }) => [
    `Complete ${n}'s onboarding or whitelist check if it asks for one, then mint $${capital} of its yield-bearing asset on ${chain} and hold it in the farming wallet.`,
    `Hold the asset across at least one full distribution or reporting date on ${n}'s calendar, and keep the mint receipt and statements with your farm log.`,
  ]],
  [['cdp'], ({ name: n, capital, chain }) => [
    `Deposit $${capital} of ETH or the chain's main collateral into ${n} on ${chain} and mint its stablecoin at a conservative ratio, keeping the health factor above 2.`,
    `Use part of the minted stablecoin inside ${n}'s own ecosystem (a stability pool or its savings rate, if offered) and check the position weekly against liquidation.`,
  ]],
  [['bridge'], ({ name: n, capital, chain }) => [
    `Bridge $${capital} of USDC from Ethereum to ${chain} through ${n}, then put the bridged funds to work in a basic position on the destination chain instead of bridging straight back.`,
    `Repeat the crossing on a second route or chain ${n} serves, once a month, so the wallet's history spans more than one corridor.`,
  ]],
  [['derivative', 'perpetual', 'options'], ({ name: n, capital, chain }) => [
    `Deposit $${capital} of USDC as margin on ${n} and open one small, hedged position (for example a long fully backed by a spot holding elsewhere) rather than a directional bet.`,
    `Trade a small amount each week — one open and one close is enough — so the account shows steady, ordinary use across several weeks.`,
  ]],
  [['basis'], ({ name: n, capital, chain }) => [
    `Deposit $${capital} of USDC into ${n}'s basis-trading vault on ${chain} and hold the shares; the strategy, not your trading, does the work.`,
    `Claim or compound whatever the vault distributes on its normal schedule, and keep the deposit across at least one full funding-rate cycle.`,
  ]],
  [['chain'], ({ name: n, capital, chain }) => [
    `Bridge $${capital} of assets onto ${n}'s chain and hold them there; a chain rewards wallets that keep value on it, not wallets that pass through.`,
    `Use two or three of the chain's native applications each week (a swap, a lend, a stake) so the wallet builds a real on-chain history on ${n}.`,
  ]],
  [['payment'], ({ name: n, capital, chain }) => [
    `Fund the wallet with $${capital} and make real payments or transfers through ${n} on ${chain} each week, the way an ordinary user of the network would.`,
    `If ${n} supports channels or recurring payments, open one and keep it funded for the full hold period rather than settling it early.`,
  ]],
  [['staking', 'restak'], ({ name: n, capital, chain }) => [
    `Stake $${capital} of the chain's staking asset through ${n} on ${chain} and keep the receipt token in the farming wallet for the whole hold.`,
    `Claim staking rewards on ${n}'s normal schedule and restake them once, so the position compounds the way a long-term holder's would.`,
  ]],
  [['insurance'], ({ name: n, capital, chain }) => [
    `Put $${capital} of capital into ${n}'s underwriting pool on ${chain}, or buy a real cover policy if underwriting is closed, and keep it for the full term.`,
    `Renew or extend the position once before it lapses, so the wallet shows cover held across two separate periods.`,
  ]],
  [['prediction'], ({ name: n, capital, chain }) => [
    `Fund $${capital} on ${n} and take positions in a handful of markets you actually have a view on, sized $10 to $25 each.`,
    `Trade a little each week and let at least one position settle, so the account shows completed market participation, not just deposits.`,
  ]],
  [['stablecoin', 'stable'], ({ name: n, capital, chain }) => [
    `Mint or deposit $${capital} of ${n}'s stable asset on ${chain} through the protocol itself, and hold the stablecoin in the farming wallet.`,
    `Put part of the holding to work in ${n}'s own savings or staking module if it offers one, and keep the rest liquid in the wallet.`,
  ]],
  [['leveraged', 'farm'], ({ name: n, capital, chain }) => [
    `Open a small leveraged position on ${n} with $${capital} of collateral on ${chain}, at no more than 2x, in the pool with the most liquidity.`,
    `Check the position twice a week and top up or trim it before it nears liquidation; an open, healthy position is the activity that counts.`,
  ]],
  [['yield'], ({ name: n, capital, chain }) => [
    `Deposit $${capital} of USDC or ETH into ${n}'s main vault on ${chain} and keep the vault shares in the farming wallet.`,
    `Once a month, review ${n}'s vault list and rotate a small part of the position into a second vault, so the wallet is an active allocator, not a parked deposit.`,
  ]],
];

/** The two core actions for a protocol: its category rule's pair, or the generic pair. */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string): [string, string] {
  const category = (p.category ?? '').toLowerCase();
  const ctx: PlanContext = { name: p.name, capital, chain };
  for (const [keywords, writePlan] of CATEGORY_PLAYBOOK) {
    if (keywords.some((k) => category.includes(k))) return writePlan(ctx);
  }
  const n = p.name;
  return [
    `Deposit $${capital} of USDC into ${n}'s main product on ${chain} and keep the position open; if it offers several products, start with the one holding the most TVL.`,
    `Make one further qualifying action in ${n} each week — a deposit, a claim, a vote or a small trade — so the wallet's history is a pattern of use, not a single transaction.`,
  ];
}

/** One step as a single string: the action, then its cost and its time, capped at 600 characters. */
function renderStep(action: string, cost: string, time: string): string {
  const step = `${action} Cost: ${cost}. Time: ${time}.`;
  return step.length > 600 ? `${step.slice(0, 596)}...` : step;
}

/** A plan step before rendering: [action, cost, time]. */
type DraftStep = readonly [string, string, string];

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time,
 * all derived from the protocol's own record — its category's core actions,
 * its main chain's gas, a second-chain step naming its next deployment when
 * it has one, a hold step that reads its own seven-day trend, a capital tier
 * from its TVL and a hold window from its age. No hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = mainChain(p);
  const second = secondChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const [openStep, deepenStep] = actionsFor(p, capital, chain);

  // Points programs routinely weight a wallet that shows up on two of a
  // protocol's deployments over one that does not, so a multi-chain protocol
  // earns a step naming its second chain; a single-chain one deepens at home.
  const expansionStep: DraftStep =
    second === null
      ? [deepenStep, 'the added deposit plus ' + gas, '10 minutes']
      : [
          `Repeat the core position on ${second}, where ${p.name} also holds TVL: bridge about a third of the capital there and open the same kind of position, so the wallet is active on two of ${p.name}'s deployments, not one.`,
          `about a third of the capital plus ${gasFor(second)}`,
          '20 minutes',
        ];

  // The hold step reads the protocol's own seven-day trend: a shrinking
  // protocol gets a watched, unexpanded position; a fast-growing one gets the
  // standard cadence plus a note to check whether the growth is holding.
  const trend = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null;
  const holdAction =
    trend !== null && trend <= -5
      ? `Hold the ${p.name} position for at least ${hold} days, but re-check its TVL every week before adding anything: it shrank ${Math.abs(trend).toFixed(1)}% in the last seven days, so keep the position at its opening size until the trend turns.`
      : trend !== null && trend >= 10
        ? `Keep the ${p.name} position open for at least ${hold} days and make one small qualifying action each week; its TVL grew ${trend.toFixed(1)}% in seven days, so note each week whether the growth is holding or was a one-week spike.`
        : `Keep the ${p.name} position open for at least ${hold} days and make one small qualifying action each week, so the activity appears in several weekly snapshots rather than one.`;

  const draft: DraftStep[] = [
    [
      `Start with a fresh wallet funded only with the farming capital, and bridge or buy the gas token for ${chain} before you touch ${p.name}.`,
      'under $3 to fund and prepare',
      '10 minutes',
    ],
    [openStep, `$${capital} of capital plus ${gas}`, '15 minutes to set up'],
    expansionStep,
    [
      holdAction,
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
  return draft.map(([action, cost, time]) => renderStep(action, cost, time));
}

/* --------------------------------------------------------- board assembly */

/**
 * Assemble the ranked board. Membership is the watchlist first — every
 * watchlist slug the snapshot carries, whatever its size or kind — then every
 * remaining rankable protocol at or above the model's TVL floor. Rows are
 * priced, ordered by implied value descending (slug ascending breaks ties),
 * and numbered from 1.
 */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const stats = peerStats(snapshot);
  const watch = new Set(snapshot.watchlist);
  const bySlug = new Map<string, SnapshotProtocol>();
  for (const p of snapshot.protocols) if (!bySlug.has(p.slug)) bySlug.set(p.slug, p);

  const members = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p !== undefined) members.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (members.has(p.slug)) continue;
    if (!isRankable(p)) continue;
    if (p.tvl_usd < model.early_min_tvl_usd) continue;
    members.set(p.slug, p);
  }

  const priced = [...members.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of, stats, model) }));
  priced.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  return priced.map((s, i) => ({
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

/** The largest trading protocols by market cap, for the dashboard's peer-set view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  const trading = snapshot.protocols.filter((p) => !recordsNoToken(p) && p.category !== 'CEX');
  trading.sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
  return trading.slice(0, LIVE_ROWS).map((p) => ({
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

/** Per-category peer summaries for the methodology panel, deepest peer set first. */
export function categoryStats(snapshot: Snapshot, model: ModelConstants = MODEL): CategoryStat[] {
  const stats = peerStats(snapshot);
  const summaries: CategoryStat[] = [];
  for (const [category, stat] of stats.byCategory) {
    summaries.push({
      category,
      peers: stat.peers,
      median_multiple: stat.median === null ? null : round4(stat.median),
      quartile_low: stat.q1 === null ? null : round4(stat.q1),
      quartile_high: stat.q3 === null ? null : round4(stat.q3),
      applied_multiple: round4(peerMultiple(category, stats, model).multiple),
    });
  }
  return summaries.sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
}

/** Build the board and the dashboard's full payload in one pass over the snapshot. */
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

/* ---------------------------------------------------------- input parsing */

/** A finite number out of an unknown value, else null. */
const finiteOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** A string out of an unknown value, else null. */
const stringOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Read one protocol record out of the snapshot's raw JSON, refusing malformed entries. */
function readProtocol(value: unknown, index: number): SnapshotProtocol {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new SnapshotError(`snapshot.json's protocol ${index} is not an object`);
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.slug !== 'string' || typeof raw.name !== 'string' || typeof raw.tvl_usd !== 'number' || !Number.isFinite(raw.tvl_usd)) {
    throw new SnapshotError(`snapshot.json's protocol ${index} lacks a slug, a name or a TVL`);
  }
  return {
    slug: raw.slug,
    name: raw.name,
    category: stringOrNull(raw.category),
    chains: Array.isArray(raw.chains) ? raw.chains.filter((c): c is string => typeof c === 'string') : [],
    tvl_usd: raw.tvl_usd,
    change_7d: finiteOrNull(raw.change_7d),
    mcap_usd: finiteOrNull(raw.mcap_usd),
    listed_at: stringOrNull(raw.listed_at),
    gecko_id: stringOrNull(raw.gecko_id),
    symbol: stringOrNull(raw.symbol),
  };
}

/**
 * Parse a snapshot out of a file's text. Anything short of the documented
 * shape — an as-of date, a source, a positive integer floor, a protocol list
 * and a watchlist of slugs — is refused with a SnapshotError rather than
 * scored on a guess. Optional protocol fields degrade to null (or an empty
 * chain list) instead of failing the parse.
 */
export function parseSnapshot(text: string): Snapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  const doc = parsed as Record<string, unknown>;
  if (typeof doc.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(doc.as_of)) {
    throw new SnapshotError('snapshot.json has no as_of date');
  }
  if (typeof doc.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof doc.floor_usd !== 'number' || !Number.isSafeInteger(doc.floor_usd) || doc.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(doc.watchlist) || doc.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  }
  return {
    as_of: doc.as_of,
    source: doc.source,
    floor_usd: doc.floor_usd,
    protocols: doc.protocols.map((value, i) => readProtocol(value, i)),
    watchlist: doc.watchlist as string[],
  };
}

/* -------------------------------------------------------- board validation */

/**
 * Why a board is not one the gate will take, or null when it is: full
 * watchlist coverage, at least 100 rows, ranks exactly 1..n, implied values
 * non-increasing down the board and not all identical, every value a positive
 * whole dollar figure, and every farm plan 3–12 steps of 20–600 characters.
 */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const boardSlugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !boardSlugs.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  }
  if (board.length < 100) return `the board holds ${board.length} rows, under the 100-row floor`;

  const ranksAscending = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranksAscending.length; i++) {
    if (ranksAscending[i] !== i + 1) return `rank ${i + 1} is ${ranksAscending[i]}`;
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value: a board that ranks nothing by value is not a ranking`;
  }
  for (const row of board) {
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `${row.slug} has ${row.farm_steps.length} farm steps`;
    for (const step of row.farm_steps) {
      const trimmed = step.trim();
      if (trimmed.length < 20 || trimmed.length > 600) return `${row.slug} has a farm step of ${trimmed.length} characters`;
    }
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0) {
      return `${row.slug} has implied value ${row.implied_value_usd}`;
    }
  }
  return null;
}

/** The dashboard's dataset as one compact script: no fetch, no network, just the data. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
