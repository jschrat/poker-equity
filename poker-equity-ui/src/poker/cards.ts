export type Suit = "c" | "d" | "h" | "s";
export type Card = { rank: number; suit: Suit };

export const SUITS: Suit[] = ["c", "d", "h", "s"];

export const RANK_TO_VALUE: Record<string, number> = {
  "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9,
  T: 10, J: 11, Q: 12, K: 13, A: 14,
};

export const VALUE_TO_RANK: Record<number, string> = {
  2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8", 9: "9",
  10: "T", 11: "J", 12: "Q", 13: "K", 14: "A",
};

export function parseCard(token: string): Card {
  token = token.trim();
  if (token.length < 2 || token.length > 3) throw new Error(`Invalid card: "${token}"`);

  let rankPart = "";
  let suitPart = "";

  if (token.length === 2) {
    rankPart = token[0].toUpperCase();
    suitPart = token[1].toLowerCase();
  } else {
    rankPart = token.slice(0, 2);
    suitPart = token[2].toLowerCase();
  }

  if (rankPart === "10") rankPart = "T";
  if (!(rankPart in RANK_TO_VALUE)) throw new Error(`Invalid rank: "${token}"`);

  if (!SUITS.includes(suitPart as Suit)) throw new Error(`Invalid suit: "${token}"`);

  return { rank: RANK_TO_VALUE[rankPart], suit: suitPart as Suit };
}

export function parseHand(handStr: string): Card[] {
  const cleaned = handStr.replace(/\s+/g, "");
  if (cleaned.length !== 4 && cleaned.length !== 6) {
    throw new Error(`Hand must be like "AsKs". Got: "${handStr}"`);
  }
  if (cleaned.length === 4) {
    return [parseCard(cleaned.slice(0, 2)), parseCard(cleaned.slice(2, 4))];
  }
  return [parseCard(cleaned.slice(0, 3)), parseCard(cleaned.slice(3, 6))];
}

export function parseBoard(boardStr: string): Card[] {
  const matches = boardStr.match(/(10[cdhs]|[2-9TJQKA][cdhs])/gi);
  if (!matches) return [];
  return matches.map(parseCard);
}

export function cardToString(card: Card): string {
  return `${VALUE_TO_RANK[card.rank]}${card.suit}`;
}

export function assertNoDuplicates(cards: Card[]) {
  const seen = new Set<string>();
  for (const c of cards) {
    const key = `${c.rank}${c.suit}`;
    if (seen.has(key)) throw new Error(`Duplicate card detected: ${cardToString(c)}`);
    seen.add(key);
  }
}
