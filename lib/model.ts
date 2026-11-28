// LaunchScope's pricing engine: a sealed snapshot of the protocol universe goes in,
// a ranked board of pre-token protocols comes out.
//
// Who gets ranked: every slug on the snapshot's watchlist — that list is a floor, not a
// ceiling — plus the credible pre-token protocols sitting below the floor, because finding
// those early is the whole point of a launch radar. A protocol reads as pre-token when its
// record shows no token at all (no market cap, no CoinGecko id, no symbol). The data can
// only say none is recorded; it can never prove none will exist. Products that merely wrap,
// stake or bridge another protocol's asset, exchange house entries and versioned pools are
// not launches in their own right, so the early set applies the watchlist's own product
// exclusions at any size.
//
// Prices come from the snapshot's own market, never from a house constant:
//
//   peer set     token-bearing protocols with a real market cap (>= $1M) and TVL above zero,
//                products of another protocol excluded: a derivative prices its parent
//   multiple(c)  the median mcap/TVL of category c's peers, winsorised into [0.005, 10],
//                shrunk toward the global median with a pseudo-count of 3, then clamped
//                into [0.02, 2.5]; a category with no peers falls back to the global median
//   momentum     1 + clamp(change_7d, -50, +100) / 100 * 0.4   (a week of TVL flow, damped)
//   maturity     0.65 + 0.35 * min(age_days, 1095) / 1095      (unknown age counts as 365d)
//   breadth      1 + 0.03 * min(chains - 1, 8)                 (reach across chains)
//   implied      round(tvl * multiple * momentum * maturity * breadth), floored at $1
//
// Each factor is printed on its row, so any reader can dispute a single factor and reprice
// the row by hand. No name is ever special-cased: one function scores every row, and the
// run is deterministic — ages derive from the snapshot's own as_of date, not the clock.

/** One protocol record, carrying exactly the ten fields the sealed snapshot provides. */
export interface SnapshotProtocol {
  slug: string; // DefiLlama's identifier for the protocol
  name: string; // display name
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null; // seven-day TVL change, percent
  mcap_usd: number | null; // null while no token trades
  listed_at: string | null; // first tracked date, YYYY-MM-DD
  gecko_id: string | null;
  symbol: string | null;
}

/** The snapshot document as a whole. */
export interface Snapshot {
  as_of: string; // the date every age is measured against
  source: string;
  floor_usd: number; // the watchlist's TVL floor
  protocols: SnapshotProtocol[];
  watchlist: string[]; // slugs, all owed a board row
}

/** The model's tunables, restated in the dashboard so the pricing stays auditable. */
export interface ModelConstants {
  peer_min_mcap_usd: number; // smallest market cap that counts as peer evidence
  winsor_lo: number;
  winsor_hi: number;
  shrink_pseudo_count: number; // weight of the global median in each category's shrink
  multiple_lo: number;
  multiple_hi: number;
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  maturity_floor: number; // the multiplier a brand-new protocol gets
  maturity_range: number; // the extra multiplier three years of survival earns
  maturity_days: number; // age at which maturity tops out
  unknown_age_days: number; // stand-in age when listed_at is missing
  breadth_per_chain: number;
  breadth_max_extra_chains: number;
}

export const MODEL: ModelConstants = {
  peer_min_mcap_usd: 1000000,
  winsor_lo: 0.005,
  winsor_hi: 10,
  shrink_pseudo_count: 3,
  multiple_lo: 0.02,
  multiple_hi: 2.5,
  momentum_weight: 0.4,
  momentum_floor: -50,
  momentum_cap: 100,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_per_chain: 0.03,
  breadth_max_extra_chains: 8,
};

/** Version label for the model: the dashboard names it and every board carries it. */
export const MODEL_VERSION = 'scope-3';

/** How many already-trading protocols the dashboard's peer strip shows, by market cap. */
export const LIVE_ROWS = 24;

/** One launched peer behind a category's multiple: the snapshot figures it priced from. */
export interface PeerRow {
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  multiple: number; // this peer's own mcap/TVL, winsorised like every other
}

/** One category's peer evidence: the launched peers behind it and the multiple in force. */
export interface PeerStat {
  category: string;
  peers: number;
  raw_median: number | null; // the category's own median before shrinkage
  multiple: number; // after shrinkage and clamping: the number rows are priced with
  peer_rows: PeerRow[]; // the category's largest peers by market cap, the evidence itself
}

/** The full factor breakdown a single board row was priced from. */
export interface RowModel {
  category_multiple: number;
  peer_count: number;
  global_multiple: number;
  momentum_pct: number; // the clamped 7d change that fed the momentum factor
  momentum_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  age_days: number | null;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: RowModel;
  farm_steps: string[];
}

/** A board row trimmed to what the dashboard renders: row, factors and farm plan. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  category_multiple: number;
  peer_count: number;
  momentum_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  signal_tier: SignalTier;
  signal_score: number;
  farm_capital_usd: number;
  farm_hold_days: number;
  farm_steps: string[];
}

/**
 * How strongly a row's own printed factors argue for farming it now. Display only:
 * ranking stays by implied value, and the tier never feeds back into the price.
 */
export type SignalTier = 'Strong signal' | 'Building' | 'Early' | 'Thin';

/**
 * The launch signal, summed from the row's printed factors so a reader can recompute
 * it by hand: momentum above 1, maturity above its 0.65 floor, breadth above 1, and
 * up to 0.15 for the depth of launched peers behind the category multiple.
 */
export function launchSignal(row: RowModel): { tier: SignalTier; score: number } {
  const score =
    (row.momentum_multiplier - 1) +
    (row.maturity_multiplier - 0.65) +
    (row.breadth_multiplier - 1) +
    (Math.min(row.peer_count, 10) / 10) * 0.15;
  const tier: SignalTier = score >= 0.55 ? 'Strong signal' : score >= 0.35 ? 'Building' : score >= 0.15 ? 'Early' : 'Thin';
  return { tier, score: roundTo4(score) };
}

/** A protocol that already trades: the board shows the market's value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The dashboard's complete dataset: board, live set, peer evidence and the model itself. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_multiple: number;
  peer_protocols: number;
  universe_size: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  peers: PeerStat[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Raised when the snapshot is not a document this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const MS_PER_DAY = 86400000;

/** Round to four decimal places, the precision every printed factor carries. */
function roundTo4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** Pin `n` inside [lo, hi]. */
function bound(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** `value` when it is a finite number, otherwise `fallback`. */
function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `listedAt` to `asOf`, never negative; null if either date is unusable. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const end = Date.parse(asOf + 'T00:00:00Z');
  const start = Date.parse(listedAt + 'T00:00:00Z');
  if (!Number.isFinite(end) || !Number.isFinite(start)) return null;
  const days = Math.floor((end - start) / MS_PER_DAY);
  return days > 0 ? days : 0;
}

/** True when the record shows no token: no market cap, no CoinGecko id, no symbol. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is another protocol's pool. */
const VERSIONED_NAME = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are always a product of something else, or an exchange's own entry. */
const PRODUCT_CATEGORIES = new Set<string>('Bridge|Canonical Bridge|Liquid Staking|Liquid Restaking|Restaked BTC|CEX'.split('|'));
/** A whole word marking a wrapped or staked derivative of another asset. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** A name opening with an exchange's name belongs to that exchange, not to a launch. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/**
 * Whether a protocol is a product of something else rather than a launch of its own:
 * a wrapped, staked or bridged derivative, an exchange's house entry, or a versioned
 * pool of another protocol. The watchlist's product test, stated once so the board,
 * the peer evidence and the live strip all exclude the same names.
 */
export function isProduct(p: SnapshotProtocol): boolean {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return true;
  if (VERSIONED_NAME.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  if (EXCHANGE_PREFIX.test(p.name)) return true;
  return false;
}

/**
 * Whether a protocol is a credible launch candidate in its own right: it records no token,
 * and it is not a wrapped, staked or bridged product of another protocol, not an exchange
 * entry and not a versioned pool. This is the watchlist's own product test, at any size.
 */
export function isCredible(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isProduct(p);
}

/** The median of a non-empty list of numbers, taken over a sorted copy. */
function medianOf(values: number[]): number {
  const ordered = values.slice().sort((x, y) => x - y);
  const half = Math.floor(ordered.length / 2);
  if (ordered.length % 2 === 1) return ordered[half]!;
  return (ordered[half - 1]! + ordered[half]!) / 2;
}

/** Append `value` to the list stored under `key`, creating the list on first use. */
function pushTo(map: Map<string, number[]>, key: string, value: number): void {
  const existing = map.get(key);
  if (existing === undefined) map.set(key, [value]);
  else existing.push(value);
}

/** How many of a category's peers the dashboard names individually, largest first. */
const PEER_ROWS_SHOWN = 6;

/**
 * The peer evidence behind every price. A peer is a token-bearing protocol whose market
 * cap clears the model's floor and whose TVL is above zero — and which is a launch of
 * its own, not a wrapped, staked or bridged product, an exchange entry or a versioned
 * pool: a derivative's market cap prices its parent, not its category, so products are
 * excluded from the evidence exactly as they are from the board. Its mcap/TVL is
 * winsorised so a single broken print cannot price a whole category. Each category's
 * median is then shrunk toward the global median by a pseudo-count, and clamped into
 * the model's range. The largest peers are kept by name, so the dashboard can show
 * the figures behind each multiple instead of only their count.
 */
export function peerStats(snapshot: Snapshot, model: ModelConstants = MODEL): { global: number; peers: number; byCategory: Map<string, PeerStat> } {
  const perCategory = new Map<string, number[]>();
  const rowsByCategory = new Map<string, PeerRow[]>();
  const every: number[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null) continue;
    if (p.mcap_usd < model.peer_min_mcap_usd || p.tvl_usd <= 0) continue;
    if (isProduct(p)) continue;
    const multiple = bound(p.mcap_usd / p.tvl_usd, model.winsor_lo, model.winsor_hi);
    every.push(multiple);
    const category = p.category ?? 'Uncategorised';
    pushTo(perCategory, category, multiple);
    const rows = rowsByCategory.get(category);
    const row: PeerRow = { name: p.name, mcap_usd: p.mcap_usd, tvl_usd: p.tvl_usd, multiple: roundTo4(multiple) };
    if (rows === undefined) rowsByCategory.set(category, [row]);
    else rows.push(row);
  }
  const globalRaw = every.length > 0 ? medianOf(every) : 0.25;
  const byCategory = new Map<string, PeerStat>();
  for (const [category, list] of perCategory) {
    const raw = medianOf(list);
    const shrunk = (list.length * raw + model.shrink_pseudo_count * globalRaw) / (list.length + model.shrink_pseudo_count);
    const peerRows = (rowsByCategory.get(category) ?? [])
      .sort((a, b) => b.mcap_usd - a.mcap_usd || (a.name < b.name ? -1 : 1))
      .slice(0, PEER_ROWS_SHOWN);
    byCategory.set(category, {
      category,
      peers: list.length,
      raw_median: roundTo4(raw),
      multiple: roundTo4(bound(shrunk, model.multiple_lo, model.multiple_hi)),
      peer_rows: peerRows,
    });
  }
  return { global: roundTo4(globalRaw), peers: every.length, byCategory };
}

/** The multiple a protocol is priced with, and how many launched peers stand behind it. */
function multipleFor(p: SnapshotProtocol, stats: ReturnType<typeof peerStats>, model: ModelConstants): { multiple: number; peerCount: number } {
  const stat = p.category === null ? undefined : stats.byCategory.get(p.category);
  if (stat !== undefined) return { multiple: stat.multiple, peerCount: stat.peers };
  // No launched peers in its category (or no category at all): the global median speaks.
  return { multiple: bound(stats.global, model.multiple_lo, model.multiple_hi), peerCount: 0 };
}

/** Every factor for one protocol under `model`, and the implied value they multiply to. */
export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  stats: ReturnType<typeof peerStats>,
  model: ModelConstants = MODEL,
): { implied: number; model: RowModel } {
  const age = ageDays(asOf, p.listed_at);
  const { multiple, peerCount } = multipleFor(p, stats, model);
  const momentumPct = bound(finiteOr(p.change_7d, 0), model.momentum_floor, model.momentum_cap);
  const momentumMult = 1 + (momentumPct / 100) * model.momentum_weight;
  const effectiveAge = age === null ? model.unknown_age_days : age;
  const maturityMult = model.maturity_floor + (bound(effectiveAge, 0, model.maturity_days) / model.maturity_days) * model.maturity_range;
  const extraChains = Math.min(Math.max(p.chains.length - 1, 0), model.breadth_max_extra_chains);
  const breadthMult = 1 + model.breadth_per_chain * extraChains;
  const implied = Math.max(1, Math.round(p.tvl_usd * multiple * momentumMult * maturityMult * breadthMult));
  return {
    implied,
    model: {
      category_multiple: multiple,
      peer_count: peerCount,
      global_multiple: stats.global,
      momentum_pct: roundTo4(momentumPct),
      momentum_multiplier: roundTo4(momentumMult),
      maturity_multiplier: roundTo4(maturityMult),
      breadth_multiplier: roundTo4(breadthMult),
      age_days: age,
    },
  };
}

// ------------------------------------------------------------------ farm plans

/** The working group a category farms like; a plan's actions follow the group, not the label. */
type FarmGroup = 'lending' | 'dex' | 'derivatives' | 'bridge' | 'yield' | 'staking' | 'rwa' | 'stable' | 'prediction' | 'launchpad' | 'chain' | 'payments' | 'other';

/**
 * Ordered rules mapping a lowercased category label to its working group. Order matters:
 * the first rule that matches wins, exactly as a hand-written chain of tests would.
 */
const GROUP_RULES: [FarmGroup, (label: string) => boolean][] = [
  ['lending', (c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral')],
  ['dex', (c) => c.includes('dex') || c.includes('liquidity manager')],
  ['derivatives', (c) => c.includes('derivative') || c.includes('option') || c.includes('perpetual')],
  ['bridge', (c) => c.includes('bridge')],
  ['staking', (c) => c.includes('staking') || c.includes('restak') || c.includes('anchor btc') || c.includes('decentralized btc')],
  ['yield', (c) => c.includes('yield') || c.includes('curator') || c.includes('allocator') || c.includes('leveraged farm') || c === 'farm' || c.includes('basis')],
  ['rwa', (c) => c.includes('rwa')],
  ['stable', (c) => c.includes('stable') || c.includes('reserve currency')],
  ['prediction', (c) => c.includes('prediction')],
  ['launchpad', (c) => c.includes('launchpad')],
  ['chain', (c) => c === 'chain'],
  ['payments', (c) => c.includes('payment') || c.includes('card') || c.includes('cedefi')],
];

function groupOf(category: string | null): FarmGroup {
  const label = (category ?? '').toLowerCase();
  for (const [group, matches] of GROUP_RULES) {
    if (matches(label)) return group;
  }
  return 'other';
}

/** TVL bands and the capital one farm position needs at each: bigger books, bigger ticket. */
const CAPITAL_BANDS: [number, number][] = [
  [1000000000, 250],
  [250000000, 150],
  [50000000, 100],
];

function capitalFor(tvlUsd: number): number {
  for (const [floor, capital] of CAPITAL_BANDS) {
    if (tvlUsd >= floor) return capital;
  }
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Assemble one board step: the action, then its cost, then its time; capped at 600 chars. */
function step(action: string, cost: string, time: string): string {
  const text = action + ' Cost: ' + cost + '. Time: ' + time + '.';
  return text.length > 600 ? text.slice(0, 596) + '...' : text;
}

/** The facts a group's two core actions are written from. */
interface FarmContext {
  name: string;
  capital: number;
  chain: string; // the protocol's first chain, or a placeholder phrase when it lists none
  chain2: string | null; // its second chain, when it has one
}

/**
 * Each group's core position and its second surface, in words a farmer can follow.
 * The strings these builders return are the board's own words and must not drift.
 */
const CORE_ACTIONS: Record<FarmGroup, (ctx: FarmContext) => [string, string]> = {
  lending: ({ name, capital, chain }) => [
    `Supply $${capital} of USDC to ${name} on ${chain}, ` +
      `then borrow a modest amount against it and re-supply the borrow once, so both sides of the market see the wallet.`,
    `Repay and re-borrow a small tranche every couple of weeks ` +
      `to keep the loop live, and never let the health factor drift near liquidation.`,
  ],
  dex: ({ name, capital, chain }) => [
    `Provide $${capital} of liquidity to ${name}'s busiest pool on ${chain}, ` +
      `split across the pair's two assets, and keep the LP position open.`,
    `Route a few swaps a week through ${name} itself rather than an aggregator, ` +
      `so the wallet builds both LP and trader history.`,
  ],
  derivatives: ({ name, capital }) => [
    `Deposit $${capital} of USDC as margin on ${name} and open one small, hedged position; ` +
      `size it to survive a bad week, not to win one.`,
    `Trade a small contract each week and use one advanced feature (a limit order, a vault or a sub-account) ` +
      `so the activity is not one-dimensional.`,
  ],
  bridge: ({ name, capital, chain, chain2 }) => [
    `Bridge $${capital} of USDC from Ethereum to ${chain2 ?? chain} through ${name}, ` +
      `then bridge a smaller amount back a few days later.`,
    `Use the bridged funds in one app on the destination chain instead of bridging straight back, ` +
      `so the trip reads as real usage.`,
  ],
  yield: ({ name, capital, chain }) => [
    `Deposit $${capital} into a flagship ${name} vault on ${chain} ` +
      `and keep the vault shares in the same wallet that deposited.`,
    `Split a second, smaller deposit across another ${name} vault or strategy, ` +
      `and rebalance once a month rather than chasing weekly yield changes.`,
  ],
  staking: ({ name, capital, chain }) => [
    `Stake $${capital} of the underlying asset through ${name} on ${chain} ` +
      `and hold the receipt position without wrapping or moving it on.`,
    `Claim and re-stake any staking rewards inside ${name} itself, ` +
      `so the compounding happens on the protocol's own books.`,
  ],
  rwa: ({ name, capital, chain }) => [
    `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} through its own app ` +
      `and hold it past at least one distribution cycle.`,
    `Complete the protocol's investor or KYC steps early if it asks for them, ` +
      `and keep a small second mint on the calendar each month.`,
  ],
  stable: ({ name, capital, chain }) => [
    `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} ` +
      `and hold the position rather than swapping straight back out.`,
    `Use the stable asset in one partner app ${name} lists (a lending market or a DEX pool), ` +
      `so the wallet shows both mint and circulation activity.`,
  ],
  prediction: ({ name, capital }) => [
    `Fund $${capital} on ${name} and place small positions in several markets instead of one large bet, ` +
      `favouring markets that settle within the month.`,
    `Come back to settle finished positions promptly and roll the proceeds into new markets, ` +
      `building a steady participation record.`,
  ],
  launchpad: ({ name, capital }) => [
    `Register the wallet with ${name} and take part in one live launch with $${capital}, ` +
      `completing every step the launch page asks for.`,
    `Hold at least part of any allocation rather than selling on day one, ` +
      `and join the next launch window when it opens.`,
  ],
  chain: ({ capital, chain }) => [
    `Bridge $${capital} of USDC onto ${chain} and make it the wallet's home chain for a month: ` +
      `pay gas, swap and save there weekly.`,
    `Use three different native apps on ${chain} (a DEX, a lending market and one local app) ` +
      `so the wallet's activity is broad, not scripted.`,
  ],
  payments: ({ name, capital, chain }) => [
    `Onboard $${capital} through ${name} on ${chain} ` +
      `and run ordinary payment-sized transactions rather than one large transfer.`,
    `Keep a balance parked with ${name} between transactions ` +
      `and use its card or payment rail for a few real purchases if it offers one.`,
  ],
  other: ({ name, capital, chain }) => [
    `Deposit $${capital} of USDC into ${name} on ${chain} through its own app ` +
      `and keep the position open past the first week.`,
    `Use a second feature of ${name} (a different market, pool or module) with a smaller amount, ` +
      `so the wallet is not a single-transaction visitor.`,
  ],
};

/**
 * A protocol's farm plan: six steps built from its own record — its category's working
 * group, its first chains, a capital size from its TVL and a hold window from its age.
 * The steps position for a potential launch; they promise nothing, and step five says so.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const capital = capitalFor(p.tvl_usd);
  const hold = holdDaysFor(age);
  const ctx: FarmContext = {
    name: p.name,
    capital,
    chain: p.chains.length > 0 ? p.chains[0]! : 'its main chain',
    chain2: p.chains.length > 1 ? p.chains[1]! : null,
  };
  const [core, second] = CORE_ACTIONS[groupOf(p.category)](ctx);
  const breadthNote =
    p.chains.length > 2
      ? ` ${p.name} also runs on ${p.chains[1]} and ${p.chains[2]}, ` + `so repeat the core position on one of them later.`
      : '';
  return [
    step(
      `Set up a fresh wallet for ${p.name} that holds only the funds you plan to farm, ` +
        `keep its seed phrase offline, and send a small test transaction on ${ctx.chain} first.`,
      'under $3 of gas for the test',
      '10 minutes',
    ),
    step(core, `$${capital} of capital plus a few dollars of gas`, '15 minutes to set up'),
    step(second + breadthNote, 'a few dollars of gas', '10 minutes a week'),
    step(
      `Hold the position for at least ${hold} days and make one qualifying action each week, ` +
        `so the wallet appears in several weekly snapshots instead of a single spike.`,
      `the $${capital} stays in the position`,
      `${hold} days`,
    ),
    step(
      `Check ${p.name}'s own points, rewards or governance page before withdrawing, ` +
        `and claim only from links the protocol itself publishes; a launch is a possibility to position for, never a promise, and no genuine claim ever asks for a fee or a seed phrase.`,
      'nothing to check, and never pay to claim',
      '10 minutes',
    ),
    step(
      `Log the wallet, the dates and every transaction hash in a farm log, ` +
        `and take one governance or community action (a vote, a forum post or a feedback form) if ${p.name} runs one.`,
      'nothing but the log',
      '15 minutes',
    ),
  ];
}

// ------------------------------------------------------------------ the board

/** An index of the snapshot's protocols by slug. */
function indexBySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  const index = new Map<string, SnapshotProtocol>();
  for (const p of protocols) index.set(p.slug, p);
  return index;
}

/** The headline figures: watchlist size, board size, and the early/live split. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The ranked board itself: every chosen protocol priced, strongest first, ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const stats = peerStats(snapshot, model);
  const index = indexBySlug(snapshot.protocols);
  const onWatchlist = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: each of its slugs is owed a row, whatever the model thinks.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every credible pre-token protocol below the floor. On this snapshot
  // the set is small enough to carry whole (178 rows), so no candidate dies by an arbitrary cap.
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) continue;
    if (p.tvl_usd < snapshot.floor_usd && isCredible(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const priced = impliedValue(p, snapshot.as_of, stats, model);
    return { protocol: p, implied: priced.implied, rowModel: priced.model };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.protocol.slug < b.protocol.slug ? -1 : a.protocol.slug > b.protocol.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.protocol.slug,
    name: s.protocol.name,
    category: s.protocol.category,
    chains: s.protocol.chains,
    tvl_usd: s.protocol.tvl_usd,
    change_7d: s.protocol.change_7d,
    mcap_usd: s.protocol.mcap_usd,
    listed_at: s.protocol.listed_at,
    gecko_id: s.protocol.gecko_id,
    symbol: s.protocol.symbol,
    token_status: 'pre-token',
    watchlist: onWatchlist.has(s.protocol.slug),
    age_days: s.rowModel.age_days,
    implied_value_usd: s.implied,
    model: s.rowModel,
    farm_steps: farmSteps(s.protocol, s.rowModel.age_days),
  }));
}

/** The already-trading protocols, by market cap, for the dashboard's peer strip. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  // The strip shows launches of their own, so it applies the same product test as the
  // peer evidence: no wrapped or staked derivatives, no exchange entries, no versions.
  const trading = snapshot.protocols.filter((p) => !isPreToken(p) && !isProduct(p));
  trading.sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
  return trading.slice(0, LIVE_ROWS).map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd,
    change_7d: p.change_7d,
  }));
}

/** A board row reshaped for data.js: the row, its factors and its farm plan. */
export function radarRow(row: BoardRow): RadarRow {
  const signal = launchSignal(row.model);
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    watchlist: row.watchlist,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    peer_count: row.model.peer_count,
    momentum_multiplier: row.model.momentum_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    signal_tier: signal.tier,
    signal_score: signal.score,
    farm_capital_usd: capitalFor(row.tvl_usd),
    farm_hold_days: holdDaysFor(row.age_days),
    farm_steps: row.farm_steps,
  };
}

/** Board plus dashboard dataset, from the snapshot: everything one run produces. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const stats = peerStats(snapshot, model);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const peers = [...stats.byCategory.values()].sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    global_multiple: stats.global,
    peer_protocols: stats.peers,
    universe_size: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !r.watchlist).length,
    live_size: live.length,
    peers,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** One raw protocol entry, coerced field by field into the shape the model scores. */
function coerceProtocol(value: unknown, at: number): SnapshotProtocol {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new SnapshotError(`snapshot.json's protocol ${at} is not an object`);
  }
  const p = value as Record<string, unknown>;
  if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
    throw new SnapshotError(`snapshot.json's protocol ${at} lacks a slug, a name or a TVL`);
  }
  const stringOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
  const numberOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    slug: p.slug,
    name: p.name,
    category: stringOrNull(p.category),
    chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
    tvl_usd: p.tvl_usd,
    change_7d: numberOrNull(p.change_7d),
    mcap_usd: numberOrNull(p.mcap_usd),
    listed_at: stringOrNull(p.listed_at),
    gecko_id: stringOrNull(p.gecko_id),
    symbol: stringOrNull(p.symbol),
  };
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
  const doc = raw as Record<string, unknown>;
  if (typeof doc.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(doc.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof doc.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof doc.floor_usd !== 'number' || !Number.isSafeInteger(doc.floor_usd) || doc.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(doc.watchlist) || doc.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  return {
    as_of: doc.as_of,
    source: doc.source,
    floor_usd: doc.floor_usd,
    protocols: doc.protocols.map((v, i) => coerceProtocol(v, i)),
    watchlist: doc.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null when it is: coverage, ranks, order, spread, steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const covered = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !covered.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  }
  const ranksInOrder = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranksInOrder.length; i++) {
    if (ranksInOrder[i] !== i + 1) return `rank ${i + 1} is ${ranksInOrder[i]}`;
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const row of board) {
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `${row.slug} has ${row.farm_steps.length} farm steps`;
    for (const s of row.farm_steps) {
      const trimmed = s.trim();
      if (trimmed.length < 20 || trimmed.length > 600) return `${row.slug} has a farm step of ${trimmed.length} characters`;
    }
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 100000000000000) {
      return `${row.slug} has implied value ${row.implied_value_usd}`;
    }
  }
  return null;
}

/** data.js as one compact script: the dashboard's whole dataset, no fetch, no network. */
export function dataScript(radar: RadarData): string {
  return 'window.RADAR=' + JSON.stringify(radar) + ';\n';
}
