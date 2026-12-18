export const SUITS = [
  "oros",
  "copas",
  "espadas",
  "bastos"
] as const;

export type Suit = typeof SUITS[number];

export interface Card {
  readonly suit: Suit;
  readonly value: number;
}

export const MIN_CARD_VALUE = 1;
export const MAX_CARD_VALUE = 12;
export const DECK_SIZE = SUITS.length * MAX_CARD_VALUE;

export function createCard(suit: Suit, value: number): Card {
  if (!Number.isInteger(value) || value < MIN_CARD_VALUE || value > MAX_CARD_VALUE) {
    throw new RangeError("Card value must be an integer between 1 and 12");
  }

  return Object.freeze({ suit, value });
}

export function createSpanishDeck(): Card[] {
  return SUITS.flatMap((suit) =>
    Array.from(
      { length: MAX_CARD_VALUE },
      (_, index) => createCard(suit, index + MIN_CARD_VALUE)
    )
  );
}
