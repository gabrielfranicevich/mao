import { createSpanishDeck, type Card } from "./cards.ts";
import { defaultRandomSource, randomIndex, type RandomSource } from "./random.ts";
import type { DeckMode } from "./models.ts";

export interface RandomDeck {
  readonly mode: "random";
  readonly random: RandomSource;
}

export interface NonRepeatingDeck {
  readonly mode: "non-repeating";
  readonly random: RandomSource;
  readonly available: Card[];
  packsCreated: number;
}

export type Deck = RandomDeck | NonRepeatingDeck;

export function createDeck(mode: DeckMode, random: RandomSource = defaultRandomSource): Deck {
  if (mode === "random") return { mode, random };

  if (mode === "non-repeating") {
    return {
      mode,
      random,
      available: createSpanishDeck(),
      packsCreated: 1
    };
  }

  throw new RangeError(`Unsupported deck mode: ${mode}`);
}

export function drawCard(deck: Deck): Card {
  if (deck.mode === "random") {
    const cards = createSpanishDeck();
    return cards[randomIndex(cards.length, deck.random)]!;
  }

  if (deck.available.length === 0) {
    throw new RangeError("No cards are currently available");
  }

  const index = randomIndex(deck.available.length, deck.random);
  return deck.available.splice(index, 1)[0]!;
}
