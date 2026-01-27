import { SUITS, assertNoDuplicates, type Card } from "./cards";
import { score7 } from "./evaluator";

function makeDeck(exclude: Card[]): Card[] {
  const excludeSet = new Set(exclude.map((c) => `${c.rank}${c.suit}`));
  const deck: Card[] = [];

  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) {
      const key = `${rank}${suit}`;
      if (!excludeSet.has(key)) deck.push({ rank, suit });
    }
  }
  return deck;
}

function drawFromDeck(deck: Card[], count: number): Card[] {
  const result: Card[] = [];
  for (let i = 0; i < count; i++) {
    const idx = (Math.random() * deck.length) | 0;
    const picked = deck[idx];
    deck[idx] = deck[deck.length - 1];
    deck.pop();
    result.push(picked);
  }
  return result;
}

export type SimResult = { equity: number[]; wins: number[]; ties: number[] };

export function runSimulationProper(
  players: Card[][],
  board: Card[],
  sims: number,
  onProgress?: (pct: number) => void
): SimResult {
  const n = players.length;
  const wins = Array(n).fill(0);
  const ties = Array(n).fill(0);
  const tiePoints = Array(n).fill(0);

  const known = [...board, ...players.flat()];
  assertNoDuplicates(known);

  const baseDeck = makeDeck(known);

  const progressStep = Math.max(1, Math.floor(sims / 100));

  for (let i = 0; i < sims; i++) {
    // copy deck (still cheaper than rebuilding)
    const deck = baseDeck.slice();

    const need = 5 - board.length;
    const runout = need > 0 ? drawFromDeck(deck, need) : [];
    const fullBoard = [...board, ...runout];

    const scores: bigint[] = new Array(n);
    for (let p = 0; p < n; p++) {
      scores[p] = score7([...players[p], ...fullBoard]);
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

    if (onProgress && i % progressStep === 0) {
      onProgress(Math.floor((i / sims) * 100));
    }
  }

  onProgress?.(100);

  const equity = Array(n).fill(0);
  for (let p = 0; p < n; p++) {
    equity[p] = (wins[p] + tiePoints[p]) / sims;
  }

  return { equity, wins, ties };
}
