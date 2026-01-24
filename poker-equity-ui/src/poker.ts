// src/poker.ts
// Texas Hold'em equity calculator (Monte Carlo)
// Supports 2+ players, optional board (0..5 cards)

export type Suit = "c" | "d" | "h" | "s";
export type Card = { rank: number; suit: Suit };

const SUITS: Suit[] = ["c", "d", "h", "s"];

const RANK_TO_VALUE: Record<string, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const VALUE_TO_RANK: Record<number, string> = {
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "T",
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};

function cardKey(c: Card) {
  return `${c.rank}${c.suit}`;
}

export function cardToString(card: Card): string {
  return `${VALUE_TO_RANK[card.rank]}${card.suit}`;
}

export function parseCard(token: string): Card {
  token = token.trim();
  if (token.length < 2 || token.length > 3) {
    throw new Error(`Invalid card: "${token}"`);
  }

  let rankPart = "";
  let suitPart = "";

  if (token.length === 2) {
    rankPart = token[0].toUpperCase();
    suitPart = token[1].toLowerCase();
  } else {
    // "10h"
    rankPart = token.slice(0, 2);
    suitPart = token[2].toLowerCase();
  }

  if (rankPart === "10") rankPart = "T";

  if (!(rankPart in RANK_TO_VALUE)) throw new Error(`Bad rank in "${token}"`);
  if (!SUITS.includes(suitPart as Suit)) throw new Error(`Bad suit in "${token}"`);

  return { rank: RANK_TO_VALUE[rankPart], suit: suitPart as Suit };
}

export function parseHand(handStr: string): Card[] {
  // "AsKs" or "As Ks"
  const cleaned = handStr.replace(/\s+/g, "");
  if (cleaned.length !== 4 && cleaned.length !== 6) {
    throw new Error(`Hand must be 2 cards like "AsKs". Got: "${handStr}"`);
  }
  if (cleaned.length === 4) {
    return [parseCard(cleaned.slice(0, 2)), parseCard(cleaned.slice(2, 4))];
  }
  // "10h10d"
  return [parseCard(cleaned.slice(0, 3)), parseCard(cleaned.slice(3, 6))];
}

export function parseBoard(boardStr: string): Card[] {
  // "2c3d4h" or "2c 3d 4h"
  const matches = boardStr.match(/(10[cdhs]|[2-9TJQKA][cdhs])/gi);
  if (!matches) return [];
  return matches.map(parseCard);
}

export function assertNoDuplicates(cards: Card[]) {
  const seen = new Set<string>();
  for (const c of cards) {
    const k = cardKey(c);
    if (seen.has(k)) throw new Error(`Duplicate card detected: ${cardToString(c)}`);
    seen.add(k);
  }
}

function makeDeck(exclude: Card[]): Card[] {
  const excludeSet = new Set(exclude.map(cardKey));
  const deck: Card[] = [];
  for (const s of SUITS) {
    for (let r = 2; r <= 14; r++) {
      const c = { rank: r, suit: s };
      if (!excludeSet.has(cardKey(c))) deck.push(c);
    }
  }
  return deck;
}

function drawRandom(deck: Card[], count: number): Card[] {
  const result: Card[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * deck.length);
    const picked = deck[idx];
    deck[idx] = deck[deck.length - 1];
    deck.pop();
    result.push(picked);
  }
  return result;
}

// 21 combos of choose(7,5) by removing 2 indices
const CHOOSE_7_5: number[][] = (() => {
  const res: number[][] = [];
  const idxs = [0, 1, 2, 3, 4, 5, 6];
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      res.push(idxs.filter((x) => x !== a && x !== b));
    }
  }
  return res;
})();

function getStraightHigh(uniqueRanksDesc: number[]): number {
  if (uniqueRanksDesc.length !== 5) return 0;

  const high = uniqueRanksDesc[0];
  const expected = [high, high - 1, high - 2, high - 3, high - 4];
  const isNormal = expected.every((v, i) => uniqueRanksDesc[i] === v);
  if (isNormal) return high;

  const wheel = [14, 5, 4, 3, 2];
  const isWheel = wheel.every((v, i) => uniqueRanksDesc[i] === v);
  if (isWheel) return 5;

  return 0;
}

/**
 * Category ranking (higher is better)
 * 8 Straight Flush
 * 7 Quads
 * 6 Full House
 * 5 Flush
 * 4 Straight
 * 3 Trips
 * 2 Two Pair
 * 1 One Pair
 * 0 High Card
 */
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
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);

  const isFlush = suits.every((s) => s === suits[0]);

  const countMap = new Map<number, number>();
  for (const r of ranks) countMap.set(r, (countMap.get(r) ?? 0) + 1);

  const uniqueRanks = Array.from(countMap.keys()).sort((a, b) => b - a);
  const straightHigh = getStraightHigh(uniqueRanks);

  const groups = uniqueRanks
    .map((r) => ({ rank: r, count: countMap.get(r)! }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  if (isFlush && straightHigh > 0) return packScore(8, [straightHigh]);

  if (groups[0].count === 4) {
    const quad = groups[0].rank;
    const kicker = groups[1].rank;
    return packScore(7, [quad, kicker]);
  }

  if (groups[0].count === 3 && groups[1].count === 2) {
    return packScore(6, [groups[0].rank, groups[1].rank]);
  }

  if (isFlush) return packScore(5, ranks);

  if (straightHigh > 0) return packScore(4, [straightHigh]);

  if (groups[0].count === 3) {
    const trip = groups[0].rank;
    const kickers = groups
      .slice(1)
      .map((g) => g.rank)
      .sort((a, b) => b - a);
    return packScore(3, [trip, ...kickers]);
  }

  if (groups[0].count === 2 && groups[1].count === 2) {
    const highPair = Math.max(groups[0].rank, groups[1].rank);
    const lowPair = Math.min(groups[0].rank, groups[1].rank);
    const kicker = groups[2].rank;
    return packScore(2, [highPair, lowPair, kicker]);
  }

  if (groups[0].count === 2) {
    const pair = groups[0].rank;
    const kickers = groups
      .slice(1)
      .map((g) => g.rank)
      .sort((a, b) => b - a);
    return packScore(1, [pair, ...kickers]);
  }

  return packScore(0, ranks);
}

function score7(cards: Card[]): bigint {
  let best = 0n;
  for (const combo of CHOOSE_7_5) {
    const hand5 = combo.map((i) => cards[i]);
    const s = score5(hand5);
    if (s > best) best = s;
  }
  return best;
}

export type EquityResult = {
  equity: number[];
  wins: number[];
  ties: number[];
};

export function runEquityMonteCarlo(
  players: Card[][],
  board: Card[],
  sims: number,
  onProgress?: (pct: number) => void
): EquityResult {
  const n = players.length;
  const wins = Array(n).fill(0);
  const ties = Array(n).fill(0);
  const tiePoints = Array(n).fill(0);

  const known = [...board, ...players.flat()];
  assertNoDuplicates(known);

  // progress updates every ~1%
  const step = Math.max(1, Math.floor(sims / 100));

  for (let i = 0; i < sims; i++) {
    const deck = makeDeck(known);

    const missing = 5 - board.length;
    const extraBoard = missing > 0 ? drawRandom(deck, missing) : [];
    const fullBoard = [...board, ...extraBoard];

    const scores: bigint[] = [];
    for (const hand of players) {
      scores.push(score7([...hand, ...fullBoard]));
    }

    let best = scores[0];
    for (let p = 1; p < n; p++) if (scores[p] > best) best = scores[p];

    const winners: number[] = [];
    for (let p = 0; p < n; p++) if (scores[p] === best) winners.push(p);

    if (winners.length === 1) {
      wins[winners[0]]++;
    } else {
      for (const w of winners) {
        ties[w]++;
        tiePoints[w] += 1 / winners.length;
      }
    }

    if (onProgress && i % step === 0) {
      onProgress(Math.floor((i / sims) * 100));
    }
  }

  if (onProgress) onProgress(100);

  const equity = Array(n).fill(0);
  for (let p = 0; p < n; p++) {
    equity[p] = (wins[p] + tiePoints[p]) / sims;
  }

  return { equity, wins, ties };
}
