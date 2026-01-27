import type { Card } from "./cards";
const CHOOSE_7_5: number[][] = (() => {
  const res: number[][] = [];
  const idxs = [0, 1, 2, 3, 4, 5, 6];
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      // remove 2 cards => remaining 5
      res.push(idxs.filter((x) => x !== a && x !== b));
    }
  }
  return res;
})();

function getStraightHigh(uniqueRanksDesc: number[]): number {
  // uniqueRanksDesc sorted high->low, must be 5 unique ranks
  if (uniqueRanksDesc.length !== 5) return 0;

  const high = uniqueRanksDesc[0];

  // Normal straight
  const expected = [high, high - 1, high - 2, high - 3, high - 4];
  const isNormal = expected.every((v, i) => uniqueRanksDesc[i] === v);
  if (isNormal) return high;

  // Wheel straight A-2-3-4-5 => ranks [14,5,4,3,2]
  const wheel = [14, 5, 4, 3, 2];
  const isWheel = wheel.every((v, i) => uniqueRanksDesc[i] === v);
  if (isWheel) return 5;

  return 0;
}
function packScore(category: number, kickers: number[]): bigint {
  let score = BigInt(category) << 20n;

  const padded = kickers.slice(0, 5);
  while (padded.length < 5) padded.push(0);

  const shifts = [16n, 12n, 8n, 4n, 0n];
  for (let i = 0; i < 5; i++) {
    score |= BigInt(padded[i]) << shifts[i];
  }

  return score;
}

function score5(cards: Card[]): bigint {
  // cards length must be 5
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);

  const isFlush = suits.every((s) => s === suits[0]);

  // Count ranks
  const countMap = new Map<number, number>();
  for (const r of ranks) countMap.set(r, (countMap.get(r) ?? 0) + 1);

  // Unique ranks sorted high->low
  const uniqueRanks = Array.from(countMap.keys()).sort((a, b) => b - a);

  // Straight check (A can be low)
  const straightHigh = getStraightHigh(uniqueRanks);
  const groups = uniqueRanks
    .map((r) => ({ rank: r, count: countMap.get(r)! }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  // Category checks
  if (isFlush && straightHigh > 0) {
    return packScore(8, [straightHigh]); // Straight Flush
  }

  if (groups[0].count === 4) {
    // Quads: [quadRank, kicker]
    return packScore(7, [groups[0].rank, groups[1].rank]);
  }

  if (groups[0].count === 3 && groups[1].count === 2) {
    // Full house: [tripRank, pairRank]
    return packScore(6, [groups[0].rank, groups[1].rank]);
  }

  if (isFlush) {
    // Flush: all ranks high-to-low
    return packScore(5, ranks);
  }

  if (straightHigh > 0) {
    // Straight: [high]
    return packScore(4, [straightHigh]);
  }

  if (groups[0].count === 3) {
    // Trips: [tripRank, kicker1, kicker2]
    const trip = groups[0].rank;
    const kickers = groups
      .slice(1)
      .map((g) => g.rank)
      .sort((a, b) => b - a);
    return packScore(3, [trip, ...kickers]);
  }

  if (groups[0].count === 2 && groups[1].count === 2) {
    // Two pair: [highPair, lowPair, kicker]
    const highPair = Math.max(groups[0].rank, groups[1].rank);
    const lowPair = Math.min(groups[0].rank, groups[1].rank);
    const kicker = groups[2].rank;
    return packScore(2, [highPair, lowPair, kicker]);
  }

  if (groups[0].count === 2) {
    // One pair: [pairRank, kicker1, kicker2, kicker3]
    const pair = groups[0].rank;
    const kickers = groups
      .slice(1)
      .map((g) => g.rank)
      .sort((a, b) => b - a);
    return packScore(1, [pair, ...kickers]);
  }

  // High card
  return packScore(0, ranks);
}
export function score7(cards: Card[]): bigint {
  if (cards.length !== 7) throw new Error("score7 needs exactly 7 cards");

  let best = 0n;
  for (const combo of CHOOSE_7_5) {
    const hand5 = combo.map((idx) => cards[idx]);
    const s = score5(hand5);
    if (s > best) best = s;
  }
  return best;
}
