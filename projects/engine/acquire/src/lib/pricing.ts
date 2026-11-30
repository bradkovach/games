import { CHAIN_TIER } from './constants';
import {
  type AcquireGameMode,
  ChainId,
  PlayerId,
} from './schemas';

const TIER_OFFSET = { mid: 1, cheap: 0, expensive: 2 } as const;

/** Lower bound of each price bracket for a cheap-tier chain. */
const BRACKETS = [2, 3, 4, 5, 6, 11, 21, 31, 41] as const;

const TYCOON_SECONDARY = [
  1500, 2200, 3000, 3700, 4200, 5000, 5700, 6200, 7000, 7700,
  8200,
];
const TYCOON_TERTIARY = [
  1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500,
  6000,
];

/** One rung of a chain's bonus payout, for display. */
export interface BonusPlace {
  /** What each player in `players` receives. */
  each: number;
  /** First position covered (0 = majority). */
  from: number;
  players: string[];
  /** Shares each of `players` holds. */
  shares: number;
  /** Positions pooled by tied players (or a sole holder). */
  span: number;
}

export interface BonusTable {
  price: number;
  primary: number;
  secondary: number;
  tertiary?: number;
}

/**
 * Who takes each bonus position for one chain, and how much. Tied
 * players share one entry spanning the positions they pool; a sole
 * holder spans every position.
 */
export function bonusPlaces(
  holdings: Readonly<Record<ChainId, number>>,
  chain: ChainId,
  size: number,
  mode: AcquireGameMode,
): BonusPlace[] {
  const table = bonusTable(chain, size, mode);
  const holders = Object.entries(holdings)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a);
  if (holders.length === 0 || table.price === 0) {
    return [];
  }

  if (holders.length === 1) {
    const extra =
      mode === 'tycoon'
        ? (table.tertiary ?? 0)
        : table.secondary;
    return [
      {
        each: table.primary + extra,
        from: 0,
        players: [holders[0][0]],
        shares: holders[0][1],
        span: bonusPositions(mode),
      },
    ];
  }

  const positions = [table.primary, table.secondary];
  if (mode === 'tycoon' && holders.length > 2) {
    positions.push(table.tertiary ?? 0);
  }

  const places: BonusPlace[] = [];
  let position = 0;
  let i = 0;
  while (i < holders.length && position < positions.length) {
    const count = holders[i][1];
    const group = holders.filter(([, c]) => c === count);
    const pooled = positions.slice(
      position,
      position + group.length,
    );
    const pool = pooled.reduce((sum, value) => sum + value, 0);
    places.push({
      each: roundUpToHundred(pool / group.length),
      from: position,
      players: group.map(([player]) => player),
      shares: count,
      span: pooled.length,
    });
    position += group.length;
    i += group.length;
  }
  return places;
}

/** Bonus positions paid for a chain: 2, or 3 in tycoon mode. */
export function bonusPositions(mode: AcquireGameMode): number {
  return mode === 'tycoon' ? 3 : 2;
}

export function bonusTable(
  chain: ChainId,
  size: number,
  mode: AcquireGameMode,
): BonusTable {
  const price = sharePrice(chain, size);
  if (price === 0) {
    return { price, primary: 0, secondary: 0 };
  }
  if (mode === 'classic') {
    return { price, primary: price * 10, secondary: price * 5 };
  }
  const row = price / 100 - 2;
  return {
    price,
    primary: price * 10,
    secondary: TYCOON_SECONDARY[row],
    tertiary: TYCOON_TERTIARY[row],
  };
}

/**
 * Pays stockholder bonuses for one chain. Tied players pool the
 * bonuses for the positions they occupy and split them evenly,
 * each share rounded up to the nearest $100.
 */
export function computeBonuses(
  holdings: Readonly<Record<PlayerId, number>>,
  chain: ChainId,
  size: number,
  mode: AcquireGameMode,
): Record<PlayerId, number> {
  const payouts: Record<PlayerId, number> = {};
  for (const place of bonusPlaces(holdings, chain, size, mode)) {
    for (const player of place.players) {
      payouts[player] = place.each;
    }
  }
  return payouts;
}

export function roundUpToHundred(amount: number): number {
  return Math.ceil(amount / 100) * 100;
}

/** Share price of a chain with `size` tiles; 0 when inactive. */
export function sharePrice(
  chain: ChainId,
  size: number,
): number {
  if (size < 2) {
    return 0;
  }
  const step =
    bracketIndex(size) + TIER_OFFSET[CHAIN_TIER[chain]];
  return 200 + step * 100;
}

function bracketIndex(size: number): number {
  let index = -1;
  for (const [i, min] of BRACKETS.entries()) {
    if (size >= min) {
      index = i;
    }
  }
  return index;
}
