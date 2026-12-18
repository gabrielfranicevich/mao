import { describe, expect, it } from "vitest";
import {
  createCard,
  createSpanishDeck,
  DECK_SIZE,
  MAX_CARD_VALUE,
  MIN_CARD_VALUE,
  SUITS
} from "../../src/domain/cards";

describe("card", () => {
  it("accepts values from 1 through 12", () => {
    expect(createCard("oros", MIN_CARD_VALUE)).toEqual({
      suit: "oros",
      value: 1
    });
    expect(createCard("bastos", MAX_CARD_VALUE)).toEqual({
      suit: "bastos",
      value: 12
    });
  });

  it("rejects values outside the Spanish deck", () => {
    expect(() => createCard("oros", 0)).toThrow(RangeError);
    expect(() => createCard("oros", 13)).toThrow(RangeError);
    expect(() => createCard("oros", 1.5)).toThrow(RangeError);
  });

  it("creates exactly 48 distinct cards", () => {
    const cards = createSpanishDeck();
    const identities = new Set(
      cards.map((card) => `${card.suit}:${card.value}`)
    );

    expect(cards).toHaveLength(DECK_SIZE);
    expect(identities.size).toBe(DECK_SIZE);
  });

  it("creates twelve cards for each suit", () => {
    const cards = createSpanishDeck();

    for (const suit of SUITS) {
      expect(cards.filter((card) => card.suit === suit)).toHaveLength(12);
    }
  });

  it("creates values 1 through 12 for every suit", () => {
    const cards = createSpanishDeck();

    for (const suit of SUITS) {
      const values = cards
        .filter((card) => card.suit === suit)
        .map((card) => card.value)
        .sort((left, right) => left - right);

      expect(values).toEqual(
        Array.from({ length: 12 }, (_, index) => index + 1)
      );
    }
  });

  it("returns immutable card values", () => {
    const card = createCard("copas", 7);

    expect(Object.isFrozen(card)).toBe(true);
  });
});
