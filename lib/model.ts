// The LaunchScope model (scope-3): how the radar prices a pre-token protocol.
//
// The board is built from the sealed snapshot alone. Every protocol that records no token and is not a
// wrapped, staked or bridged product of one that trades is a candidate; the snapshot's watchlist (the
// credible ones at or above the TVL floor) always makes the board, and the credible ones below the
// floor join it as early finds. Each candidate is priced from peer evidence: protocols whose token
// already trades give a market-cap-to-TVL multiple per category, winsorised and shrunk toward the
// global median, and where at least five peers sit within a 10x TVL band the size-matched median
// prices the protocol instead. The price is TVL x multiple, adjusted for seven-day momentum, for how
// long the protocol has run with no token, and for how many chains it runs on. A 0-100 launch signal
// sits beside the price and never moves it. Every row also carries a six-step farm plan whose capital
// and hold time follow the protocol's size and age.
//
// Nothing here reads the clock or a random source: the same snapshot always writes the same board.

/** One protocol as the snapshot records it: DefiLlama's ten fields, nothing derived. */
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

/** The sealed snapshot: the fetch's date and source, the watchlist floor, the universe and the watchlist. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** Every knob the model turns, in one place so the dashboard can print them beside the board. */
export interface ModelConstants {
  peer_min_mcap_usd: number;
  winsor_lo: number;
  winsor_hi: number;
  shrink_pseudo_count: number;
  multiple_lo: number;
  multiple_hi: number;
  size_match_min_peers: number;
  size_match_band: number;
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_per_chain: number;
  breadth_max_extra_chains: number;
  signal_age_weight: number;
  signal_size_weight: number;
  signal_momentum_weight: number;
  signal_breadth_weight: number;
  signal_strong_at: number;
  signal_building_at: number;
}

export const MODEL: ModelConstants = {
  peer_min_mcap_usd: 1_000_000,
  winsor_lo: 0.005,
  winsor_hi: 10,
  shrink_pseudo_count: 3,
  multiple_lo: 0.02,
  multiple_hi: 2.5,
  size_match_min_peers: 5,
  size_match_band: 10,
  momentum_weight: 0.4,
  momentum_floor: -50,
  momentum_cap: 100,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_per_chain: 0.03,
  breadth_max_extra_chains: 8,
  signal_age_weight: 35,
  signal_size_weight: 30,
  signal_momentum_weight: 20,
  signal_breadth_weight: 15,
  signal_strong_at: 60,
  signal_building_at: 38,
};

export const MODEL_VERSION = 'scope-3';

/** How many already-trading protocols the dashboard sets aside as the live reference strip. */
export const LIVE_ROWS = 24;

/** One launched peer named in a category's evidence: its name, market cap and winsorised multiple. */
export interface PeerName {
  name: string;
  mcap_usd: number;
  multiple: number;
}

/** A category's peer evidence: how many launched peers price it, their spread, and the multiple in force. */
export interface PeerStat {
  category: string;
  peers: number;
  raw_median: number;
  p25: number;
  p75: number;
  multiple: number;
  top_peers: PeerName[];
}

/** Where a row's multiple came from: its size-matched band, its whole category, or the global median. */
export type MultipleBasis = 'size-matched' | 'category' | 'global';

/** The pricing working behind one board row, printed so a reader can audit every figure. */
export interface RowModel {
  category_multiple: number;
  multiple_basis: MultipleBasis;
  peer_count: number;
  global_multiple: number;
  momentum_pct: number;
  momentum_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  age_days: number | null;
}

/** The launch signal's four parts, each already scaled to its weight. */
export interface SignalParts {
  age: number;
  size: number;
  momentum: number;
  breadth: number;
}

/** One ranked board row as board.json carries it: the snapshot's fields, the price, the signal, the plan. */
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
  token_status: string;
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  signal_score: number;
  signal_tier: string;
  signal_parts: SignalParts;
  model: RowModel;
  plan_capital_usd: number;
  plan_hold_days: number;
  farm_steps: string[];
}

/** One board row as the dashboard's data.js carries it: the model working flattened beside the price. */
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
  implied_low_usd: number;
  implied_high_usd: number;
  category_multiple: number;
  multiple_basis: MultipleBasis;
  peer_count: number;
  momentum_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  signal_score: number;
  signal_tier: string;
  signal_parts: SignalParts;
  plan_capital_usd: number;
  plan_hold_days: number;
  farm_steps: string[];
}

/** One already-trading protocol in the live reference strip. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
}

/** A board category rolled up: how many rows it holds, what they price at in all, and who leads it. */
export interface CategorySummary {
  category: string;
  rows: number;
  total_implied_usd: number;
  top_name: string;
}

/** Everything the dashboard reads: the snapshot's provenance, the model, the evidence and the board. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_multiple: number;
  global_p25: number;
  global_p75: number;
  peer_protocols: number;
  universe_size: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  peers: PeerStat[];
  categories: CategorySummary[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** The peer evidence the pricing reads: global figures, per-category stats and the peers themselves. */
export interface PeerEvidence {
  globalMultiple: number;
  globalP25: number;
  globalP75: number;
  peerProtocols: number;
  stats: PeerStat[];
  byCategory: Map<string, SnapshotProtocol[]>;
  statByCategory: Map<string, PeerStat>;
}

/** The board's headline figures for the run log: its size, its total and who leads it. */
export interface BoardSummary {
  rows: number;
  total_implied_usd: number;
  leader_name: string | null;
  leader_value_usd: number;
}

/** Raised when the snapshot text is not the shape the model reads. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** Round to four decimals the way every printed multiple is rounded: half away from zero at the digit. */
function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000;
}

/** Round to one decimal, for the signal parts the dashboard prints. */
function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** A percentile of an ascending-sorted list, linearly interpolated between the two nearest ranks. */
function percentile(sorted: number[], q: number): number {
  const n = sorted.length;
  if (n === 1) return sorted[0]!;
  const pos = q * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

/** Shrink a sample statistic toward a target as if the target were shrink_pseudo_count extra observations. */
function shrink(n: number, value: number, target: number): number {
  return (n * value + MODEL.shrink_pseudo_count * target) / (n + MODEL.shrink_pseudo_count);
}

/** Keep a multiple inside the model's believable band. */
function clampMultiple(x: number): number {
  return clamp(x, MODEL.multiple_lo, MODEL.multiple_hi);
}

/** Whole days between two YYYY-MM-DD dates, or null when either is not a date the snapshot would carry. */
function daysBetween(from: string, to: string): number | null {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / DAY_MS);
}

/**
 * How long a protocol has run with no token recorded: the days from DefiLlama first tracking it to the
 * snapshot's date. A protocol with no listing date has no known age.
 */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  return daysBetween(listedAt, asOf);
}

/** A protocol records no token when DefiLlama carries no market cap, no CoinGecko id and no symbol for it. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const EXCHANGE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * A pre-token protocol is a credible launch candidate when it is not a wrapped, staked or bridged product
 * of a token that already trades: its category is not a bridge, staking or exchange category, its name
 * carries no version marker and no whole word wrapped, staked or staking, and it does not begin with an
 * exchange's name.
 */
export function isCredible(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  const name = p.name;
  if (/\s(?:[Vv]\d+|\d+\.\d+)$/.test(name)) return false;
  if (/\b(?:wrapped|staked|staking)\b/i.test(name)) return false;
  if (EXCHANGE_NAMES.some((exchange) => name.startsWith(exchange))) return false;
  return true;
}

/** Parse and validate the snapshot text; anything off-shape is a SnapshotError naming the field. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot is not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null) throw new SnapshotError('snapshot is not an object');
  const s = raw as Record<string, unknown>;
  if (typeof s.as_of !== 'string') throw new SnapshotError('snapshot.as_of is not a string');
  if (typeof s.source !== 'string') throw new SnapshotError('snapshot.source is not a string');
  if (typeof s.floor_usd !== 'number') throw new SnapshotError('snapshot.floor_usd is not a number');
  if (!Array.isArray(s.protocols)) throw new SnapshotError('snapshot.protocols is not an array');
  if (!Array.isArray(s.watchlist) || s.watchlist.some((w) => typeof w !== 'string')) {
    throw new SnapshotError('snapshot.watchlist is not an array of slugs');
  }
  const protocols = s.protocols.map((entry, i) => parseProtocol(entry, i));
  return {
    as_of: s.as_of,
    source: s.source,
    floor_usd: s.floor_usd,
    protocols,
    watchlist: s.watchlist as string[],
  };
}

function parseProtocol(entry: unknown, index: number): SnapshotProtocol {
  if (typeof entry !== 'object' || entry === null) throw new SnapshotError(`protocols[${index}] is not an object`);
  const p = entry as Record<string, unknown>;
  const where = `protocols[${index}]`;
  if (typeof p.slug !== 'string' || p.slug === '') throw new SnapshotError(`${where}.slug is not a string`);
  if (typeof p.name !== 'string' || p.name === '') throw new SnapshotError(`${where}.name is not a string`);
  if (p.category !== null && typeof p.category !== 'string') throw new SnapshotError(`${where}.category is not a string or null`);
  if (!Array.isArray(p.chains) || p.chains.some((c) => typeof c !== 'string')) throw new SnapshotError(`${where}.chains is not an array of strings`);
  if (typeof p.tvl_usd !== 'number') throw new SnapshotError(`${where}.tvl_usd is not a number`);
  if (p.change_7d !== null && typeof p.change_7d !== 'number') throw new SnapshotError(`${where}.change_7d is not a number or null`);
  if (p.mcap_usd !== null && typeof p.mcap_usd !== 'number') throw new SnapshotError(`${where}.mcap_usd is not a number or null`);
  if (p.listed_at !== null && typeof p.listed_at !== 'string') throw new SnapshotError(`${where}.listed_at is not a string or null`);
  if (p.gecko_id !== null && typeof p.gecko_id !== 'string') throw new SnapshotError(`${where}.gecko_id is not a string or null`);
  if (p.symbol !== null && typeof p.symbol !== 'string') throw new SnapshotError(`${where}.symbol is not a string or null`);
  return {
    slug: p.slug,
    name: p.name,
    category: p.category as string | null,
    chains: p.chains as string[],
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d as number | null,
    mcap_usd: p.mcap_usd as number | null,
    listed_at: p.listed_at as string | null,
    gecko_id: p.gecko_id as string | null,
    symbol: p.symbol as string | null,
  };
}

/** A launched peer's market-cap-to-TVL multiple, winsorised so one outlier cannot price a category. */
function peerMultiple(p: SnapshotProtocol): number {
  return clamp(p.mcap_usd! / p.tvl_usd, MODEL.winsor_lo, MODEL.winsor_hi);
}

/** The protocols that can price others: a token trading at or above the peer floor, on real TVL. */
function launchedPeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd >= MODEL.peer_min_mcap_usd && p.tvl_usd > 0,
  );
}

/**
 * Build the peer evidence: the global multiple and spread over every launched peer, and per category the
 * raw median, the quartiles, the multiple in force (the median shrunk toward the global median and
 * clamped), and the five largest peers by market cap. Categories sort by peer count, then by name.
 */
export function peerStats(snapshot: Snapshot): PeerEvidence {
  const peers = launchedPeers(snapshot);
  const all = peers.map(peerMultiple).sort((a, b) => a - b);
  const globalRaw = percentile(all, 0.5);
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of peers) {
    const key = p.category ?? '';
    const list = byCategory.get(key);
    if (list) list.push(p);
    else byCategory.set(key, [p]);
  }
  const stats: PeerStat[] = [];
  for (const [category, list] of byCategory) {
    const values = list.map(peerMultiple).sort((a, b) => a - b);
    const median = percentile(values, 0.5);
    const top = [...list]
      .sort((a, b) => b.mcap_usd! - a.mcap_usd!)
      .slice(0, 5)
      .map((p) => ({ name: p.name, mcap_usd: p.mcap_usd!, multiple: round4(peerMultiple(p)) }));
    stats.push({
      category,
      peers: list.length,
      raw_median: round4(median),
      p25: round4(percentile(values, 0.25)),
      p75: round4(percentile(values, 0.75)),
      multiple: round4(clampMultiple(shrink(list.length, median, globalRaw))),
      top_peers: top,
    });
  }
  stats.sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  return {
    globalMultiple: round4(globalRaw),
    globalP25: round4(percentile(all, 0.25)),
    globalP75: round4(percentile(all, 0.75)),
    peerProtocols: peers.length,
    stats,
    byCategory,
    statByCategory: new Map(stats.map((s) => [s.category, s])),
  };
}

/** The seven-day momentum the model prices: the reported change, clamped, with silence read as flat. */
function momentumPct(change7d: number | null): number {
  return clamp(change7d ?? 0, MODEL.momentum_floor, MODEL.momentum_cap);
}

/** The momentum adjustment: a fifth of the clamped weekly move, up or down. */
function momentumMultiplier(change7d: number | null): number {
  return 1 + MODEL.momentum_weight * momentumPct(change7d) / 100;
}

/** The maturity adjustment: a young protocol prices at the floor, a three-year record at full weight. */
function maturityMultiplier(age: number | null): number {
  const days = age ?? MODEL.unknown_age_days;
  return MODEL.maturity_floor + MODEL.maturity_range * Math.min(days, MODEL.maturity_days) / MODEL.maturity_days;
}

/** The breadth adjustment: a few points for every extra chain, up to the cap. */
function breadthMultiplier(chainCount: number): number {
  return 1 + MODEL.breadth_per_chain * Math.min(Math.max(chainCount - 1, 0), MODEL.breadth_max_extra_chains);
}

interface PricedMultiple {
  multiple: number;
  low: number;
  high: number;
  basis: MultipleBasis;
  peerCount: number;
}

/**
 * Price one protocol's multiple from the peer evidence. Where at least five of its category's peers sit
 * within a 10x TVL band, their median — shrunk toward the category multiple — prices it, and the band's
 * quartiles, shrunk the same way, give the range. Otherwise the category multiple and its shrunk
 * quartiles price it, with the range never crossing the price itself. A category with no peers falls
 * back to the global median and its quartiles.
 */
function pricedMultiple(p: SnapshotProtocol, evidence: PeerEvidence): PricedMultiple {
  const category = p.category ?? '';
  const stat = evidence.statByCategory.get(category);
  if (stat === undefined) {
    return {
      multiple: evidence.globalMultiple,
      low: evidence.globalP25,
      high: evidence.globalP75,
      basis: 'global',
      peerCount: 0,
    };
  }
  const band = (evidence.byCategory.get(category) ?? []).filter(
    (peer) => peer.tvl_usd >= p.tvl_usd / MODEL.size_match_band && peer.tvl_usd <= p.tvl_usd * MODEL.size_match_band,
  );
  if (band.length >= MODEL.size_match_min_peers) {
    const values = band.map(peerMultiple).sort((a, b) => a - b);
    const multiple = round4(clampMultiple(shrink(band.length, percentile(values, 0.5), stat.multiple)));
    return {
      multiple,
      low: clampMultiple(shrink(band.length, percentile(values, 0.25), stat.multiple)),
      high: clampMultiple(shrink(band.length, percentile(values, 0.75), stat.multiple)),
      basis: 'size-matched',
      peerCount: band.length,
    };
  }
  const low = Math.min(clampMultiple(shrink(stat.peers, stat.p25, evidence.globalMultiple)), stat.multiple);
  const high = Math.max(clampMultiple(shrink(stat.peers, stat.p75, evidence.globalMultiple)), stat.multiple);
  return { multiple: stat.multiple, low, high, basis: 'category', peerCount: stat.peers };
}

/** The implied launch value: TVL times the multiple, adjusted for momentum, maturity and breadth. */
export function impliedValue(
  p: SnapshotProtocol,
  evidence: PeerEvidence,
  age: number | null,
): { value: number; low: number; high: number; model: RowModel } {
  const priced = pricedMultiple(p, evidence);
  const momentum = momentumMultiplier(p.change_7d);
  const maturity = maturityMultiplier(age);
  const breadth = breadthMultiplier(p.chains.length);
  const base = p.tvl_usd * momentum * maturity * breadth;
  return {
    value: Math.round(base * priced.multiple),
    low: Math.round(base * priced.low),
    high: Math.round(base * priced.high),
    model: {
      category_multiple: priced.multiple,
      multiple_basis: priced.basis,
      peer_count: priced.peerCount,
      global_multiple: evidence.globalMultiple,
      momentum_pct: momentumPct(p.change_7d),
      momentum_multiplier: round4(momentum),
      maturity_multiplier: round4(maturity),
      breadth_multiplier: round4(breadth),
      age_days: age,
    },
  };
}

/**
 * The launch signal: how ready a protocol looks to launch, from how long it has run pre-token, how big
 * it is on a log scale, its weekly momentum and how many chains it spans. Display only — it never
 * moves the price.
 */
export function launchSignal(
  p: SnapshotProtocol,
  age: number | null,
): { score: number; tier: string; parts: SignalParts } {
  const days = age ?? MODEL.unknown_age_days;
  const agePart = MODEL.signal_age_weight * Math.min(days, MODEL.maturity_days) / MODEL.maturity_days;
  const sizePart = MODEL.signal_size_weight * clamp((Math.log10(p.tvl_usd) - 6.7) / 2.5, 0, 1);
  const momentumPart = clamp(10 + 0.2 * momentumPct(p.change_7d), 0, MODEL.signal_momentum_weight);
  const countedChains = Math.min(p.chains.length, 1 + MODEL.breadth_max_extra_chains);
  const breadthPart = MODEL.signal_breadth_weight * countedChains / (1 + MODEL.breadth_max_extra_chains);
  const score = Math.round(agePart + sizePart + momentumPart + breadthPart);
  const tier = score >= MODEL.signal_strong_at ? 'Strong signal' : score >= MODEL.signal_building_at ? 'Building' : 'Early watch';
  return {
    score,
    tier,
    parts: {
      age: round1(agePart),
      size: round1(sizePart),
      momentum: round1(momentumPart),
      breadth: round1(breadthPart),
    },
  };
}

/** The capital a farm plan asks for, stepped by the protocol's size. */
export function capitalFor(tvlUsd: number): number {
  if (tvlUsd >= 1_000_000_000) return 250;
  if (tvlUsd >= 250_000_000) return 150;
  if (tvlUsd >= 50_000_000) return 100;
  return 50;
}

/** How long a farm plan holds: a proven record needs a month, a young one needs longer to register. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age >= 365) return 30;
  if (age >= 180) return 45;
  return 60;
}

type PlanKind =
  | 'vault'
  | 'supply'
  | 'onboard'
  | 'bridge'
  | 'stake'
  | 'margin'
  | 'liquidity'
  | 'mintStable'
  | 'depositApp'
  | 'prediction'
  | 'rwaMint';

const PLAN_BY_CATEGORY: Record<string, PlanKind> = {
  'Basis Trading': 'vault',
  Farm: 'vault',
  'Leveraged Farming': 'vault',
  'Onchain Capital Allocator': 'vault',
  'Risk Curators': 'vault',
  Yield: 'vault',
  'Yield Aggregator': 'vault',
  CDP: 'supply',
  'Collateral Markets': 'supply',
  Lending: 'supply',
  'Uncollateralized Lending': 'supply',
  CeDeFi: 'onboard',
  'Crypto Card Issuer': 'onboard',
  Payments: 'onboard',
  Chain: 'bridge',
  'Anchor BTC': 'stake',
  'Decentralized BTC': 'stake',
  Restaking: 'stake',
  'Staking Pool': 'stake',
  Derivatives: 'margin',
  'Interest Rate Derivatives': 'margin',
  Dexs: 'liquidity',
  Indexes: 'liquidity',
  'Liquidity Manager': 'liquidity',
  'Dual-Token Stablecoin': 'mintStable',
  'Stablecoin Wrapper': 'mintStable',
  'Governance Incentives': 'depositApp',
  Insurance: 'depositApp',
  'Prediction Market': 'prediction',
  RWA: 'rwaMint',
};

function planKind(category: string | null): PlanKind {
  return (category !== null && PLAN_BY_CATEGORY[category]) || 'vault';
}

/** The opening move of a farm plan, phrased for what the protocol actually does. */
function openingStep(kind: PlanKind, name: string, chain: string, capital: number): string {
  const cost = ` Cost: $${capital} of capital plus a few dollars of gas. Time: 15 minutes to set up.`;
  switch (kind) {
    case 'supply':
      return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a modest amount against it and re-supply the borrow once, so both sides of the market see the wallet.${cost}`;
    case 'onboard':
      return `Onboard $${capital} through ${name} on ${chain} and run ordinary payment-sized transactions rather than one large transfer.${cost}`;
    case 'bridge':
      return `Bridge $${capital} of USDC onto ${chain} and make it the wallet's home chain for a month: pay gas, swap and save there weekly.${cost}`;
    case 'stake':
      return `Stake $${capital} of the underlying asset through ${name} on ${chain} and hold the receipt position without wrapping or moving it on.${cost}`;
    case 'margin':
      return `Deposit $${capital} of USDC as margin on ${name} and open one small, hedged position; size it to survive a bad week, not to win one.${cost}`;
    case 'liquidity':
      return `Provide $${capital} of liquidity to ${name}'s busiest pool on ${chain}, split across the pair's two assets, and keep the LP position open.${cost}`;
    case 'mintStable':
      return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold the position rather than swapping straight back out.${cost}`;
    case 'depositApp':
      return `Deposit $${capital} of USDC into ${name} on ${chain} through its own app and keep the position open past the first week.${cost}`;
    case 'prediction':
      return `Fund $${capital} on ${name} and place small positions in several markets instead of one large bet, favouring markets that settle within the month.${cost}`;
    case 'rwaMint':
      return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} through its own app and hold it past at least one distribution cycle.${cost}`;
    case 'vault':
      return `Deposit $${capital} into a flagship ${name} vault on ${chain} and keep the vault shares in the same wallet that deposited.${cost}`;
  }
}

/** The weekly habit that keeps a farm plan alive, phrased for the protocol's kind. */
function weeklyStep(kind: PlanKind, name: string, chain: string): string {
  switch (kind) {
    case 'supply':
      return 'Repay and re-borrow a small tranche every couple of weeks to keep the loop live, and never let the health factor drift near liquidation.';
    case 'onboard':
      return `Keep a balance parked with ${name} between transactions and use its card or payment rail for a few real purchases if it offers one.`;
    case 'bridge':
      return `Use three different native apps on ${chain} (a DEX, a lending market and one local app) so the wallet's activity is broad, not scripted.`;
    case 'stake':
      return `Claim and re-stake any staking rewards inside ${name} itself, so the compounding happens on the protocol's own books.`;
    case 'margin':
      return 'Trade a small contract each week and use one advanced feature (a limit order, a vault or a sub-account) so the activity is not one-dimensional.';
    case 'liquidity':
      return `Route a few swaps a week through ${name} itself rather than an aggregator, so the wallet builds both LP and trader history.`;
    case 'mintStable':
      return `Use the stable asset in one partner app ${name} lists (a lending market or a DEX pool), so the wallet shows both mint and circulation activity.`;
    case 'depositApp':
      return `Use a second feature of ${name} (a different market, pool or module) with a smaller amount, so the wallet is not a single-transaction visitor.`;
    case 'prediction':
      return 'Come back to settle finished positions promptly and roll the proceeds into new markets, building a steady participation record.';
    case 'rwaMint':
      return "Complete the protocol's investor or KYC steps early if it asks for them, and keep a small second mint on the calendar each month.";
    case 'vault':
      return `Split a second, smaller deposit across another ${name} vault or strategy, and rebalance once a month rather than chasing weekly yield changes.`;
  }
}

/**
 * The six-step farm plan for one protocol: set up a dedicated wallet, take the opening position, keep a
 * weekly habit (repeating the core position on a second chain when the protocol runs on three or more),
 * hold through several weekly snapshots, check for a claim before withdrawing, and keep a log.
 */
export function farmSteps(p: SnapshotProtocol, capital: number, holdDays: number, age: number | null): string[] {
  const name = p.name;
  const chain = p.chains[0]!;
  const kind = planKind(p.category);
  const secondChain =
    p.chains.length >= 3
      ? ` ${name} also runs on ${p.chains[1]} and ${p.chains[2]}, so repeat the core position on one of them later.`
      : '';
  const ageNote =
    age === null
      ? ''
      : age >= 365
        ? ` ${name} has been tracked for ${age} days with no token recorded, so the record itself is the asset: protect it with steady, ordinary activity.`
        : ` ${name} has been tracked for ${age} days, so the qualifying window is still young and early wallets are few.`;
  return [
    `Set up a fresh wallet for ${name} that holds only the funds you plan to farm, keep its seed phrase offline, and send a small test transaction on ${chain} first. Cost: under $3 of gas for the test. Time: 10 minutes.`,
    openingStep(kind, name, chain, capital),
    `${weeklyStep(kind, name, chain)}${secondChain} Cost: a few dollars of gas. Time: 10 minutes a week.`,
    `Hold the position for at least ${holdDays} days and make one qualifying action each week, so the wallet appears in several weekly snapshots instead of a single spike.${ageNote} Cost: the $${capital} stays in the position. Time: ${holdDays} days.`,
    `Check ${name}'s own points, rewards or governance page before withdrawing, and claim only from links the protocol itself publishes; a launch is a possibility to position for, never a promise, and no genuine claim ever asks for a fee or a seed phrase. Cost: nothing to check, and never pay to claim. Time: 10 minutes.`,
    `Log the wallet, the dates and every transaction hash in a farm log, and take one governance or community action (a vote, a forum post or a feedback form) if ${name} runs one. Cost: nothing but the log. Time: 15 minutes.`,
  ];
}

/** Build one board row (rank still to be assigned by the sort). */
function boardRow(p: SnapshotProtocol, snapshot: Snapshot, evidence: PeerEvidence, watchlist: Set<string>): BoardRow {
  const age = ageDays(snapshot.as_of, p.listed_at);
  const priced = impliedValue(p, evidence, age);
  const signal = launchSignal(p, age);
  const capital = capitalFor(p.tvl_usd);
  const holdDays = holdDaysFor(age);
  return {
    rank: 0,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    watchlist: watchlist.has(p.slug),
    age_days: age,
    implied_value_usd: priced.value,
    implied_low_usd: priced.low,
    implied_high_usd: priced.high,
    signal_score: signal.score,
    signal_tier: signal.tier,
    signal_parts: signal.parts,
    model: priced.model,
    plan_capital_usd: capital,
    plan_hold_days: holdDays,
    farm_steps: farmSteps(p, capital, holdDays, age),
  };
}

/**
 * The ranked board: every watchlist protocol, plus every credible pre-token protocol below the floor as
 * an early find, priced and sorted by implied value with ranks 1..N.
 */
export function buildBoard(snapshot: Snapshot, evidence: PeerEvidence): BoardRow[] {
  const watchlist = new Set(snapshot.watchlist);
  const candidates = snapshot.protocols.filter(
    (p) => watchlist.has(p.slug) || (isPreToken(p) && isCredible(p) && p.tvl_usd < snapshot.floor_usd),
  );
  const rows = candidates.map((p) => boardRow(p, snapshot, evidence, watchlist));
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  rows.forEach((row, i) => {
    row.rank = i + 1;
  });
  return rows;
}

/** The live reference strip: the largest launched peers by market cap, exchanges set aside. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return launchedPeers(snapshot)
    .filter((p) => p.category !== 'CEX')
    .sort((a, b) => b.mcap_usd! - a.mcap_usd!)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      change_7d: p.change_7d,
    }));
}

/** Roll the board up by category, largest total first. */
export function categorySummary(board: BoardRow[]): CategorySummary[] {
  const byCategory = new Map<string, BoardRow[]>();
  for (const row of board) {
    const key = row.category ?? '';
    const list = byCategory.get(key);
    if (list) list.push(row);
    else byCategory.set(key, [row]);
  }
  const summary: CategorySummary[] = [];
  for (const [category, rows] of byCategory) {
    let total = 0;
    let top = rows[0]!;
    for (const row of rows) {
      total += row.implied_value_usd;
      if (row.implied_value_usd > top.implied_value_usd) top = row;
    }
    summary.push({ category, rows: rows.length, total_implied_usd: total, top_name: top.name });
  }
  summary.sort((a, b) => b.total_implied_usd - a.total_implied_usd);
  return summary;
}

/** Flatten a board row into the shape the dashboard reads. */
export function radarRow(row: BoardRow): RadarRow {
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
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    category_multiple: row.model.category_multiple,
    multiple_basis: row.model.multiple_basis,
    peer_count: row.model.peer_count,
    momentum_multiplier: row.model.momentum_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    signal_score: row.signal_score,
    signal_tier: row.signal_tier,
    signal_parts: row.signal_parts,
    plan_capital_usd: row.plan_capital_usd,
    plan_hold_days: row.plan_hold_days,
    farm_steps: row.farm_steps,
  };
}

/** The board's headline figures: its size, its total implied value and its leader. */
export function boardSummary(board: BoardRow[]): BoardSummary {
  const leader = board[0];
  return {
    rows: board.length,
    total_implied_usd: board.reduce((n, r) => n + r.implied_value_usd, 0),
    leader_name: leader === undefined ? null : leader.name,
    leader_value_usd: leader === undefined ? 0 : leader.implied_value_usd,
  };
}

/** Build the whole radar: the ranked board for board.json and the dashboard's data beside it. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const evidence = peerStats(snapshot);
  const board = buildBoard(snapshot, evidence);
  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: MODEL,
    model_version: MODEL_VERSION,
    global_multiple: evidence.globalMultiple,
    global_p25: evidence.globalP25,
    global_p75: evidence.globalP75,
    peer_protocols: evidence.peerProtocols,
    universe_size: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !r.watchlist).length,
    live_size: live.length,
    peers: evidence.stats,
    categories: categorySummary(board),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/**
 * The gate's board rules, checked before anything is written: 100 to 4,000 rows of snapshot protocols,
 * every watchlist slug covered, ranks exactly 1..N with implied value never rising as rank ascends and
 * never flat across the whole board, and every farm plan 3 to 12 concrete steps. Returns the first
 * issue found, or null when the board is one the gate accepts.
 */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, outside 100 to 4000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const row of board) {
    if (!known.has(row.slug)) return `row ${row.slug} is not a snapshot protocol`;
    if (seen.has(row.slug)) return `row ${row.slug} appears twice`;
    seen.add(row.slug);
    if (row.name === '') return `row ${row.slug} has no name`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 100_000_000_000_000) {
      return `row ${row.slug} has an implied value outside the gate's band`;
    }
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `row ${row.slug} has ${row.farm_steps.length} farm steps`;
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `row ${row.slug} has a farm step of ${len} characters`;
    }
  }
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist protocol ${slug} is missing from the board`;
  }
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < byRank.length; i++) {
    if (byRank[i]!.rank !== i + 1) return `ranks are not exactly 1 to ${byRank.length}`;
    if (i > 0 && byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) {
      return 'implied value rises as rank ascends';
    }
  }
  if (board.length >= 2 && board.every((r) => r.implied_value_usd === board[0]!.implied_value_usd)) {
    return 'every implied value is the same: the board ranks nothing by value';
  }
  return null;
}

/** The dashboard's data file: the whole radar as one script assignment the static page reads. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
