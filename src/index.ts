/**
 * Poker Equity Calculator (Texas Hold'em)
 * - Monte Carlo simulation
 * - Supports 2+ players
 * - Optional partial board (0 to 5 cards)
 *
 * Example:
 *   npm run dev -- AsKs QhQd --board 2c3d4h --sims 200000
 */

type Suit = "c" | "d" | "h" | "s";
type RankChar = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "T" | "J" | "Q" | "K" | "A";

type Card = {
  rank: number; // 2..14
  suit: Suit;
};

const RANK_TO_VALUE: Record<string, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "T": 10,
  "J": 11,
  "Q": 12,
  "K": 13,
  "A": 14,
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

const SUITS: Suit[] = ["c", "d", "h", "s"];

function parseCard(token: string): Card {
  // Accept "As", "Td", "10h"
  token = token.trim();
  if (token.length < 2 || token.length > 3) {
    throw new Error(`Invalid card token: "${token}"`);
  }

  let rankPart = "";
  let suitPart: string;

  if (token.length === 2) {
    rankPart = token[0].toUpperCase();
    suitPart = token[1].toLowerCase();
  } else {
    // "10h"
    rankPart = token.slice(0, 2);
    suitPart = token[2].toLowerCase();
  }

  if (rankPart === "10") rankPart = "T";

  if (!(rankPart in RANK_TO_VALUE)) {
    throw new Error(`Invalid rank in card: "${token}"`);
  }
  if (!SUITS.includes(suitPart as Suit)) {
    throw new Error(`Invalid suit in card: "${token}"`);
  }

  return {
    rank: RANK_TO_VALUE[rankPart],
    suit: suitPart as Suit,
  };
}

function parseHand(handStr: string): Card[] {
  // Format like "AsKs" or "As Ks"
  const cleaned = handStr.replace(/\s+/g, "");
  if (cleaned.length !== 4 && cleaned.length !== 6) {
    throw new Error(`Hand must be exactly 2 cards like "AsKs". Got: "${handStr}"`);
  }

  if (cleaned.length === 4) {
    return [parseCard(cleaned.slice(0, 2)), parseCard(cleaned.slice(2, 4))];
  }

  // If someone typed "10h10d" (6 chars)
  return [parseCard(cleaned.slice(0, 3)), parseCard(cleaned.slice(3, 6))];
}

function parseBoard(boardStr: string): Card[] {
  // "2c3d4h" or "2c 3d 4h"
  const cleaned = boardStr.replace(/\s+/g, "");
  if (cleaned.length % 2 !== 0 && cleaned.length % 3 !== 0) {
    // We accept 2-char cards normally, but "10x" is 3 chars
    // We'll just parse with regex instead for safety:
  }

  const matches = boardStr.match(/(10[cdhs]|[2-9TJQKA][cdhs])/gi);
  if (!matches) return [];

  return matches.map(parseCard);
}

function cardToString(card: Card): string {
  return `${VALUE_TO_RANK[card.rank]}${card.suit}`;
}

function makeDeck(exclude: Card[]): Card[] {
  const excludeSet = new Set(exclude.map((c) => `${c.rank}${c.suit}`));
  const deck: Card[] = [];

  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) {
      const key = `${rank}${suit}`;
      if (!excludeSet.has(key)) {
        deck.push({ rank, suit });
      }
    }
  }
  return deck;
}

function assertNoDuplicates(cards: Card[]) {
  const seen = new Set<string>();
  for (const c of cards) {
    const key = `${c.rank}${c.suit}`;
    if (seen.has(key)) {
      throw new Error(`Duplicate card detected: ${cardToString(c)}`);
    }
    seen.add(key);
  }
}

/**
 * Draw N random cards from deck WITHOUT replacement.
 * Uses "swap with last and pop" for speed.
 */
function drawRandom(deck: Card[], count: number): Card[] {
  const result: Card[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * deck.length);
    const picked = deck[idx];
    // swap picked with last
    deck[idx] = deck[deck.length - 1];
    deck.pop();
    result.push(picked);
  }
  return result;
}

/**
 * Hand ranking categories (higher is better)
 * 8 = Straight Flush
 * 7 = Four of a Kind
 * 6 = Full House
 * 5 = Flush
 * 4 = Straight
 * 3 = Three of a Kind
 * 2 = Two Pair
 * 1 = One Pair
 * 0 = High Card
 */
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

  // Build counts list: [{rank, count}], sort by:
  // - count desc
  // - rank desc
  const groups = uniqueRanks
    .map((r) => ({ rank: r, count: countMap.get(r)! }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  // Category checks
  if (isFlush && straightHigh > 0) {
    // Straight Flush
    return packScore(8, [straightHigh]);
  }

  if (groups[0].count === 4) {
    // Four of a kind: [quadRank, kicker]
    const quad = groups[0].rank;
    const kicker = groups[1].rank;
    return packScore(7, [quad, kicker]);
  }

  if (groups[0].count === 3 && groups[1].count === 2) {
    // Full house: [tripRank, pairRank]
    return packScore(6, [groups[0].rank, groups[1].rank]);
  }

  if (isFlush) {
    // Flush: ranks sorted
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

function getStraightHigh(uniqueRanksDesc: number[]): number {
  // uniqueRanksDesc sorted high->low
  if (uniqueRanksDesc.length !== 5) return 0;

  // Normal straight
  const high = uniqueRanksDesc[0];
  const expected = [high, high - 1, high - 2, high - 3, high - 4];
  const isNormal = expected.every((v, i) => uniqueRanksDesc[i] === v);
  if (isNormal) return high;

  // Wheel straight A-2-3-4-5 => ranks [14,5,4,3,2]
  const wheel = [14, 5, 4, 3, 2];
  const isWheel = wheel.every((v, i) => uniqueRanksDesc[i] === v);
  if (isWheel) return 5;

  return 0;
}

/**
 * Pack score into bigint so comparisons are easy.
 * Format (bit packing):
 *   [category (4 bits)] [k1 (4 bits)] [k2 (4 bits)] [k3 (4 bits)] [k4 (4 bits)] [k5 (4 bits)]
 * That’s enough because ranks are 2..14 (fits in 4 bits).
 */
function packScore(category: number, kickers: number[]): bigint {
  let score = BigInt(category) << 20n; // category sits high
  const padded = kickers.slice(0, 5);
  while (padded.length < 5) padded.push(0);

  // Each kicker 4 bits: shift 16,12,8,4,0
  const shifts = [16n, 12n, 8n, 4n, 0n];
  for (let i = 0; i < 5; i++) {
    score |= BigInt(padded[i]) << shifts[i];
  }
  return score;
}

/**
 * Best of 7 cards = max score from all 21 combos of 5 cards
 */
function score7(cards: Card[]): bigint {
  if (cards.length !== 7) throw new Error("score7 needs exactly 7 cards");

  // 21 fixed combinations for indices 0..6 choosing 5
  const combos = CHOOSE_7_5;
  let best = 0n;

  for (const combo of combos) {
    const hand5 = combo.map((idx) => cards[idx]);
    const s = score5(hand5);
    if (s > best) best = s;
  }

  return best;
}

const CHOOSE_7_5: number[][] = (function buildCombos(): number[][] {
  const res: number[][] = [];
  const idxs = [0, 1, 2, 3, 4, 5, 6];
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      // remove 2 cards => remaining 5
      const chosen = idxs.filter((x) => x !== a && x !== b);
      res.push(chosen);
    }
  }
  return res; // 21 combos
})();

type SimResult = {
  wins: number[];
  ties: number[];
  equity: number[];
};

function runSimulation(players: Card[][], board: Card[], sims: number): SimResult {
  const n = players.length;
  const wins = Array(n).fill(0);
  const ties = Array(n).fill(0);

  const knownCards = [...board, ...players.flat()];
  assertNoDuplicates(knownCards);

  for (let i = 0; i < sims; i++) {
    const deck = makeDeck(knownCards);

    // complete board to 5 cards
    const missingBoard = 5 - board.length;
    const extraBoard = missingBoard > 0 ? drawRandom(deck, missingBoard) : [];
    const fullBoard = [...board, ...extraBoard];

    // score each player (2 hole + 5 board = 7)
    const scores: bigint[] = [];
    for (const hand of players) {
      const seven = [...hand, ...fullBoard]; // 7 cards
      const s = score7(seven);
      scores.push(s);
    }

    // find max score
    let best = scores[0];
    for (let p = 1; p < n; p++) if (scores[p] > best) best = scores[p];

    // winners
    const winners: number[] = [];
    for (let p = 0; p < n; p++) {
      if (scores[p] === best) winners.push(p);
    }

    if (winners.length === 1) {
      wins[winners[0]]++;
    } else {
      // tie split
      for (const w of winners) ties[w]++;
    }
  }

  const equity = Array(n).fill(0);
  for (let p = 0; p < n; p++) {
    // If tied, equity split among tied winners
    // Approximation: ties count as 1 / number_of_winners
    // We tracked ties as "times player was in a tie", so we still need average split.
    // Simple approximation: count each tie as 1 / tie_size at the moment
    // For correctness we'd store tie sizes per event; instead we compute equity by:
    // equity = wins/sims + (ties/sims)*0.5 (rough)
    // BUT we can do proper split by tracking tiePoints directly.

    // We'll compute proper split by rerunning using tiePoints:
  }

  // Better: do it properly (tiePoints)
  const tiePoints = Array(n).fill(0);

  // Re-run properly but cheap enough, or compute in main loop:
  // We'll do it inside the main loop instead. Let's keep it proper:
  // (So we refactor to compute tiePoints in the loop.)

  // This function already ran; we return rough equity here,
  // BUT we'll actually replace it with the proper version below.
  return { wins, ties, equity };
}

function runSimulationProper(players: Card[][], board: Card[], sims: number): SimResult {
  const n = players.length;
  const wins = Array(n).fill(0);
  const ties = Array(n).fill(0);
  const tiePoints = Array(n).fill(0);

  const knownCards = [...board, ...players.flat()];
  assertNoDuplicates(knownCards);

  for (let i = 0; i < sims; i++) {
    const deck = makeDeck(knownCards);

    const missingBoard = 5 - board.length;
    const extraBoard = missingBoard > 0 ? drawRandom(deck, missingBoard) : [];
    const fullBoard = [...board, ...extraBoard];

    const scores: bigint[] = [];
    for (const hand of players) {
      const s = score7([...hand, ...fullBoard]);
      scores.push(s);
    }

    let best = scores[0];
    for (let p = 1; p < n; p++) if (scores[p] > best) best = scores[p];

    const winners: number[] = [];
    for (let p = 0; p < n; p++) if (scores[p] === best) winners.push(p);

    if (winners.length === 1) {
      wins[winners[0]]++;
    } else {
      // split point among winners
      for (const w of winners) {
        ties[w]++;
        tiePoints[w] += 1 / winners.length;
      }
    }
  }

  const equity = Array(n).fill(0);
  for (let p = 0; p < n; p++) {
    equity[p] = (wins[p] + tiePoints[p]) / sims;
  }

  return { wins, ties, equity };
}

/**
 * CLI parsing
 * Players are positional args until flags
 * Flags:
 *   --board "2c3d4h"
 *   --sims 200000
 */
function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.log(`
Usage:
  npm run dev -- <P1> <P2> [P3 ...] --board "<board>" --sims <num>

Examples:
  npm run dev -- AsKs QhQd
  npm run dev -- AsKs QhQd --board "2c3d4h"
  npm run dev -- AsKs QhQd 9c9d --board "Ah Kh Qh" --sims 300000

Card format:
  As Ks Qh Td 9c  (A,K,Q,J,T,9..2 + s/h/d/c)
`);
    process.exit(0);
  }

  let boardStr = "";
  let sims = 100_000;

  // Split positional players from flags
  const playerTokens: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--board") {
      boardStr = args[i + 1] ?? "";
      i++;
      continue;
    }
    if (args[i] === "--sims") {
      sims = parseInt(args[i + 1] ?? "100000", 10);
      i++;
      continue;
    }
    // Otherwise positional = player hand
    playerTokens.push(args[i]);
  }

  if (playerTokens.length < 2) {
    throw new Error("Need at least 2 player hands.");
  }

  const players = playerTokens.map(parseHand);
  const board = boardStr ? parseBoard(boardStr) : [];

  if (board.length > 5) throw new Error("Board cannot have more than 5 cards.");

  const allCards = [...board, ...players.flat()];
  assertNoDuplicates(allCards);

  console.log("Players:");
  players.forEach((p, i) => {
    console.log(`  P${i + 1}: ${p.map(cardToString).join(" ")}`);
  });

  console.log(`Board: ${board.map(cardToString).join(" ") || "(empty)"}`);
  console.log(`Sims: ${sims.toLocaleString()}`);
  console.log("");

  const result = runSimulationProper(players, board, sims);

  console.log("Results:");
  for (let i = 0; i < players.length; i++) {
    const eq = (result.equity[i] * 100).toFixed(2);
    console.log(
      `  P${i + 1}: ${eq}%   (wins=${result.wins[i].toLocaleString()}, ties=${result.ties[i].toLocaleString()})`
    );
  }
}

main();
