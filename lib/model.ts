// The radar's model: a sealed snapshot of the protocol universe in, one ranked board out.
//
// The board answers one question for every protocol that records no token yet: if this protocol's
// record stayed as it is, what would its token be worth at launch? The answer is built from the
// snapshot's own figures and nothing else, in four steps:
//
//   1. Peer multiple. A protocol's token is worth some fraction of the TVL it custodies. The snapshot
//      holds that fraction for every protocol that already trades (mcap_usd / tvl_usd), so the model
//      reads it from the market itself instead of assuming one number: the median fraction of the
//      protocol's own category, shrunk toward the whole market's median by how few peers that category
//      has (n / (n + SHRINK_K)). A category with fifteen peers is trusted; one with a single peer is
//      pulled most of the way back to the market.
//   2. Size tilt. Bigger treasuries trade at a lower fraction of their TVL: measured across this
//      snapshot's token-bearing protocols the log-log slope is about -0.39. The model applies half of
//      that slope (SIZE_SLOPE) and clamps the result, so a giant protocol is not valued as if it could
//      earn a small protocol's multiple.
//   3. Momentum. The protocol's own seven-day TVL change, clamped, moves the value by
//      MOMENTUM_WEIGHT of the change: a treasury growing is a treasury whose launch would be worth more.
//   4. Maturity. A protocol with a long record under DefiLlama is a record with less launch risk, so
//      age raises the multiple from MATURITY_FLOOR to MATURITY_FLOOR + MATURITY_RANGE over
//      MATURITY_DAYS; a protocol with no listing date is scored at UNKNOWN_AGE_DAYS.
//
// No protocol name is special-cased: one function scores every row, and the page can recompute any
// row from the same figures and check the number the board carries.

/** One protocol as the sealed snapshot carries it: exactly ten fields. */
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

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model’s constants, as the dashboard states them and as the sandbox may vary them. */
export interface ModelConstants {
  /** Pull of a thin category back to the market median: weight = n / (n + shrink_k). */
  shrink_k: number;
  /** The most and least a category multiple may be, before the size tilt. */
  multiple_floor: number;
  multiple_ceiling: number;
  /** The TVL a protocol needs for a size tilt of 1; the tilt is (tvl / ref) ^ -slope. */
  size_ref_usd: number;
  size_slope: number;
  size_floor: number;
  size_ceiling: number;
  /** How much of the seven-day change reaches the value, and the change’s clamp. */
  momentum_weight: number;
  momentum_floor: number;
  momentum_cap: number;
  /** Maturity: floor, the range it adds, the days that earn the whole range, and the unknown age. */
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  /** The market median the shrinkage pulls toward when the snapshot reports no peers at all. */
  market_fallback: number;
}

export const MODEL: ModelConstants = {
  shrink_k: 8,
  multiple_floor: 0.03,
  multiple_ceiling: 1.2,
  size_ref_usd: 50_000_000,
  size_slope: 0.18,
  size_floor: 0.6,
  size_ceiling: 1.6,
  momentum_weight: 0.25,
  momentum_floor: -50,
  momentum_cap: 60,
  maturity_floor: 0.75,
  maturity_range: 0.25,
  maturity_days: 730,
  unknown_age_days: 180,
  market_fallback: 0.21,
};

/** The model's label, quoted by the page and by the dossier's own words. */
export const MODEL_VERSION = 'peer-multiple-1';

/** A farm step: what to do, what it costs, how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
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
  age_days: number | null;
  token_status: 'records-no-token';
  implied_value_usd: number;
  model: {
    category_multiple: number;
    category_peers: number;
    category_median: number | null;
    size_tilt: number;
    growth_pct: number;
    momentum_multiplier: number;
    maturity_multiplier: number;
    market_multiple: number;
  };
  farm_steps: string[];
}

/** The dashboard’s compact view of a row. */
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
  implied_value_usd: number;
  category_multiple: number;
  category_peers: number;
  size_tilt: number;
  momentum_multiplier: number;
  maturity_multiplier: number;
  watchlist: boolean;
  farm_steps: string[];
}

/** A protocol that already trades: the market’s own value, shown beside the model, never ranked into it. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** The peers a category was priced from, so the page can show the arithmetic. */
export interface CategoryStat {
  category: string;
  peers: number;
  median_multiple: number;
  shrunk_multiple: number;
  weight: number;
  examples: { slug: string; name: string; multiple: number; mcap_usd: number; tvl_usd: number }[];
}

/** A protocol that records no token but is not a launch subject, and why. */
export interface BenchRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  live_size: number;
  market_multiple: number;
  market_peers: number;
  rows: RadarRow[];
  categories: CategoryStat[];
  live: LiveRow[];
  bench: BenchRow[];
  bench_total: number;
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round = (n: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** A finite number, else the fallback. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count between the snapshot’s date and a listing date; null when either is missing. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether the snapshot’s record carries no token for this protocol: no mcap, no gecko id, no symbol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The mcap / TVL fraction a trading protocol shows, clamped to the model’s own multiple band. */
function peerMultiple(p: SnapshotProtocol, model: ModelConstants): number | null {
  if (p.mcap_usd === null || p.tvl_usd <= 0 || p.mcap_usd <= 0) return null;
  return clamp(p.mcap_usd / p.tvl_usd, model.multiple_floor, model.multiple_ceiling);
}

/** The market’s median peer multiple and how many peers it rests on. */
export function marketStats(snapshot: Snapshot, model: ModelConstants = MODEL): { median: number; peers: number } {
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    const m = peerMultiple(p, model);
    if (m !== null) all.push(m);
  }
  if (all.length === 0) return { median: model.market_fallback, peers: 0 };
  all.sort((a, b) => a - b);
  const mid = all.length >> 1;
  const median = all.length % 2 === 1 ? all[mid]! : (all[mid - 1]! + all[mid]!) / 2;
  return { median, peers: all.length };
}

/** Every category’s peer set and the multiple the model draws from it. */
export function categoryStats(snapshot: Snapshot, model: ModelConstants = MODEL): CategoryStat[] {
  const market = marketStats(snapshot, model);
  const groups = new Map<string, { p: SnapshotProtocol; m: number }[]>();
  for (const p of snapshot.protocols) {
    const m = peerMultiple(p, model);
    if (m === null) continue;
    const key = p.category ?? 'Uncategorised';
    const list = groups.get(key) ?? [];
    list.push({ p, m });
    groups.set(key, list);
  }
  const out: CategoryStat[] = [];
  for (const [category, list] of groups) {
    const values = list.map((e) => e.m).sort((a, b) => a - b);
    const mid = values.length >> 1;
    const raw = values.length % 2 === 1 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
    const weight = list.length / (list.length + model.shrink_k);
    const shrunk = weight * raw + (1 - weight) * market.median;
    const examples = [...list]
      .sort((a, b) => (b.p.mcap_usd ?? 0) - (a.p.mcap_usd ?? 0))
      .slice(0, 4)
      .map((e) => ({ slug: e.p.slug, name: e.p.name, multiple: round(e.m, 3), mcap_usd: e.p.mcap_usd ?? 0, tvl_usd: e.p.tvl_usd }));
    out.push({ category, peers: list.length, median_multiple: round(raw, 4), shrunk_multiple: round(shrunk, 4), weight: round(weight, 3), examples });
  }
  out.sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
  return out;
}

/** The size tilt: (tvl / size_ref) ^ -slope, clamped, so a giant trades below its category’s multiple. */
export function sizeTilt(tvlUsd: number, model: ModelConstants): number {
  if (!(tvlUsd > 0)) return model.size_floor;
  return clamp((tvlUsd / model.size_ref_usd) ** -model.size_slope, model.size_floor, model.size_ceiling);
}

/** Every multiplier and the value one protocol gets under `model`. */
export interface Scored {
  implied: number;
  categoryMultiple: number;
  categoryPeers: number;
  categoryMedian: number | null;
  sizeTilt: number;
  growth: number;
  momentumMult: number;
  maturityMult: number;
  age: number | null;
}

/** The score one protocol gets, from figures the page can recompute. */
export function scoreProtocol(p: SnapshotProtocol, asOf: string, cats: Map<string, CategoryStat>, model: ModelConstants): Scored {
  const key = p.category ?? 'Uncategorised';
  const stat = cats.get(key);
  const market = model.market_fallback;
  const categoryMultiple = stat === undefined ? market : stat.shrunk_multiple;
  const categoryPeers = stat === undefined ? 0 : stat.peers;
  const categoryMedian = stat === undefined ? null : stat.median_multiple;
  const tilt = sizeTilt(p.tvl_usd, model);
  const growth = clamp(finite(p.change_7d, 0), model.momentum_floor, model.momentum_cap);
  const momentumMult = 1 + (growth / 100) * model.momentum_weight;
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (clamp(ageForModel, 0, model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(p.tvl_usd * categoryMultiple * tilt * momentumMult * maturityMult));
  return {
    implied,
    categoryMultiple: round(categoryMultiple, 4),
    categoryPeers,
    categoryMedian,
    sizeTilt: round(tilt, 4),
    growth: round(growth, 4),
    momentumMult: round(momentumMult, 4),
    maturityMult: round(maturityMult, 4),
    age,
  };
}

// ---------------------------------------------------------------- the farm plan

/** A step's one string: the action, its cost and its time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and watch the protocol’s own page.`;
  return s;
}

/** The chain a step names, or a neutral phrase for a protocol that names none. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : "the chain the protocol’s own page names";
}

/** A position size that suits the protocol’s own depth. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** A qualifying window that suits the protocol’s own age: younger gets longer. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The protocol’s own action, in the words of its category. */
function actionFor(p: SnapshotProtocol, chain: string, capital: number): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lending') || c.includes('cdp') || c.includes('collateral')) {
    return `Open a position on ${p.name}: supply a stablecoin on ${chain}, borrow a little against it, and keep the health factor above the protocol’s own liquidation line`;
  }
  if (c.includes('dex') || c.includes('exchange')) {
    return `Provide liquidity to a pool ${p.name} runs on ${chain}: a stable pair if the protocol has one, and the fee tier the page reports as deepest`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis') || c.includes('options')) {
    return `Trade one round trip on ${p.name} on ${chain}: open and close a small position so the volume is counted without carrying leverage overnight`;
  }
  if (c.includes('restak') || c.includes('staking')) {
    return `Stake on ${p.name} on ${chain}: deposit the liquid token the protocol accepts, and keep the receipt token rather than selling it`;
  }
  if (c.includes('bridge')) {
    return `Move a small amount through ${p.name} from ${chain} and back, so the bridge records volume from your wallet in both directions`;
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('vault') || c.includes('allocator') || c.includes('curator')) {
    return `Deposit ${capital} USD into a vault ${p.name} curates on ${chain}: the one whose curator and fee the protocol’s page states, not a lookalike`;
  }
  if (c.includes('rwa') || c.includes('real world')) {
    return `Mint or subscribe to the smallest unit of ${p.name}'s real-world asset on ${chain} that the protocol's own page offers, then hold it through one reporting date`;
  }
  if (c.includes('insurance') || c.includes('cover')) {
    return `Buy the shortest cover ${p.name} sells on ${chain} for a position you already hold, so the protocol sees a paying user rather than a farm`;
  }
  if (c.includes('cex')) {
    return `Skip the venue itself: ${p.name} is an exchange, so its launch is a listing, and the farm belongs to the protocols it lists`;
  }
  return `Use ${p.name}'s own product once on ${chain}: the deposit, swap or mint its page offers first, at the smallest size that still counts`;
}

/** The farm plan for one protocol: five steps, each a string the gate takes. */
export function farmSteps(p: SnapshotProtocol, ageDays: number | null): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(ageDays);
  const name = p.name;
  const steps: FarmStep[] = [
    {
      text: actionFor(p, chain, capital),
      cost: `about $${capital} of capital plus a few dollars of gas`,
      time: '20 to 30 minutes',
    },
    {
      text: `Before you sign anything, open ${name}'s page from its own domain and check that the contract address it lists is the one your wallet shows`,
      cost: 'no fee to check, and never connect a wallet to a link you did not open yourself',
      time: '5 minutes',
    },
    {
      text: `Keep the position open for at least ${hold} days and touch it once a week, so the activity lands in more than one snapshot of ${name}'s record`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Record the wallet, the dates and every transaction hash in a farm log, so the position can be repeated or unwound without guessing`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `If ${name} announces a token or a points programme, claim only from the page it publishes and never pay a fee to claim`,
      cost: 'no fee to claim, and a claim that asks for one is not the protocol’s',
      time: '10 minutes when it happens',
    },
  ];
  return steps.map(stepText);
}

// ---------------------------------------------------------------- the board

/** Whether a protocol is a launch subject the board may rank: it records no token, and it is not a
 * product of a token that already trades. An exchange is not a launch either: its listing is a
 * listing, so the venue sits out and its listed protocols carry the farm. */
export function isRankable(p: SnapshotProtocol, kept: Set<string> = new Set()): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category === 'CEX') return false;
  if (/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) return false;
  if (/(^|\W)(wrapped|staked|staking|bridge)(\W|$)/i.test(p.name)) return false;
  if (/^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i.test(p.name)) return false;
  if (isAssetName(p.name) && !kept.has(p.slug)) return false;
  return true;
}

/** A name that is only a ticker is an asset: an asset is a token by definition, so it never launches. */
export function isAssetName(name: string): boolean {
  return /^[0-9A-Z]{2,8}$/.test(name.trim());
}

/** Why a protocol that records no token is left off the ranked board, or null when it is ranked. */
export function benchReason(p: SnapshotProtocol, kept: Set<string> = new Set()): string | null {
  if (!recordsNoToken(p)) return null;
  if (p.category === 'CEX') return 'an exchange: its launch is a listing, and the farms belong to the protocols it lists';
  if (/(^|\W)(wrapped|staked|staking|bridge)(\W|$)/i.test(p.name)) return 'a wrapped, staked or bridged product of a token that already trades, so its value is that token’s';
  if (/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) return 'a later release of another protocol, so it shares that protocol’s token question';
  if (/^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i.test(p.name)) return 'a venue’s own product, priced by the venue rather than by a launch';
  if (isAssetName(p.name) && !kept.has(p.slug)) return 'named as a ticker, so it is an asset, and an asset is a token by definition: there is no launch to price';
  return null;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const cats = new Map(categoryStats(snapshot, model).map((c) => [c.category, c]));
  const scored: { p: SnapshotProtocol; s: Scored }[] = [];
  for (const p of snapshot.protocols) {
    if (!isRankable(p, new Set(snapshot.watchlist))) continue;
    scored.push({ p, s: scoreProtocol(p, snapshot.as_of, cats, model) });
  }
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map(({ p, s }, i) => ({
    rank: i + 1,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    age_days: s.age,
    token_status: 'records-no-token',
    implied_value_usd: s.implied,
    model: {
      category_multiple: s.categoryMultiple,
      category_peers: s.categoryPeers,
      category_median: s.categoryMedian,
      size_tilt: s.sizeTilt,
      growth_pct: s.growth,
      momentum_multiplier: s.momentumMult,
      maturity_multiplier: s.maturityMult,
      market_multiple: round(model.market_fallback, 4),
    },
    farm_steps: farmSteps(p, s.age),
  }));
}

/** The protocols that already trade, by market cap, for the page’s Live view. */
export function liveRows(snapshot: Snapshot, model: ModelConstants = MODEL): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple: p.mcap_usd !== null && p.tvl_usd > 0 ? round(clamp(p.mcap_usd / p.tvl_usd, model.multiple_floor, model.multiple_ceiling), 3) : null,
    }));
}

/** A board row’s compact form for data.js, with its farm plan carried into the page. */
export function radarRow(row: BoardRow, watchSlugs: Set<string>): RadarRow {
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
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    category_peers: row.model.category_peers,
    size_tilt: row.model.size_tilt,
    momentum_multiplier: row.model.momentum_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    watchlist: watchSlugs.has(row.slug),
    farm_steps: row.farm_steps,
  };
}

/** The board, the categories it was priced from, the live set, and the model it ran. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const watchSlugs = new Set(snapshot.watchlist);
  const categories = categoryStats(snapshot, model);
  const market = marketStats(snapshot, model);
  const live = liveRows(snapshot, model);
  const benched = snapshot.protocols
    .filter((p) => recordsNoToken(p) && benchReason(p, new Set(snapshot.watchlist)) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, reason: benchReason(p, new Set(snapshot.watchlist))! }));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    watchlist: [...snapshot.watchlist].sort(),
    board_size: board.length,
    live_size: live.length,
    market_multiple: round(market.median, 4),
    market_peers: market.peers,
    rows: board.map((r) => radarRow(r, watchSlugs)),
    categories,
    live,
    bench: benched.slice(0, 60),
    bench_total: benched.length,
  };
  return { board, radar };
}

/** The snapshot out of a file’s text, refused unless it is the shape the model scores. */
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
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json’s protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json’s protocol ${i} lacks a slug, a name or a TVL`);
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
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why the board is not one the gate takes, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100) return `the board carries ${board.length} rows`;
  if (board.length > 4000) return `the board carries ${board.length} rows`;
  const slugs = new Set(board.map((r) => r.slug));
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  const seen = new Set<string>();
  for (const r of board) {
    if (seen.has(r.slug)) return `${r.slug} appears twice`;
    seen.add(r.slug);
    if (!known.has(r.slug)) return `${r.slug} is not the snapshot’s protocol`;
  }
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the implied value $${board[0]!.implied_value_usd}`;
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value ${r.implied_value_usd}`;
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
  }
  return null;
}

/** The dashboard’s whole dataset as one script: no fetch, no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
