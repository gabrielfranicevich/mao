import { createSpanishDeck, type Card } from "./cards.ts";
import { defaultRandomSource, randomIndex, type RandomSource } from "./random.ts";
import type { DeckMode } from "./models.ts";

export interface RandomDeck {
  readonly mode: "random";
  readonly random: RandomSource;
}

export type Deck = RandomDeck;

export function createDeck(mode: DeckMode, random: RandomSource = defaultRandomSource): Deck {
  if (mode === "random") return { mode, random };
  throw new RangeError(`Unsupported deck mode: ${mode}`);
}

export function drawCard(deck: Deck): Card {
  const cards = createSpanishDeck();
  return cards[randomIndex(cards.length, deck.random)]!;
}
