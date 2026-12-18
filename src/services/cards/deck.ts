import { createSpanishDeck, type Card } from "./cards.ts";
import { defaultRandomSource, randomIndex, type RandomSource } from "./random.ts";
import type { DeckMode } from "../game/models.ts";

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
    deck.available.push(...createSpanishDeck());
    deck.packsCreated += 1;
  }

  const index = randomIndex(deck.available.length, deck.random);
  return deck.available.splice(index, 1)[0]!;
}

export function returnCard(deck: Deck, card: Card): void {
  if (deck.mode === "non-repeating") {
    deck.available.push(card);
  }
}

export function availableCardCount(deck: Deck): number {
  return deck.mode === "random" ? Number.POSITIVE_INFINITY : deck.available.length;
}

export function takeAvailableCard(deck: Deck, card: Card): Card | undefined {
  if (deck.mode === "random") return card;

  const index = deck.available.findIndex(
    (available) => available.suit === card.suit && available.value === card.value
  );

  if (index === -1) return undefined;

  return deck.available.splice(index, 1)[0];
}
