import assert from "node:assert/strict";
import test from "node:test";
import {
  createCard,
  createSpanishDeck,
  DECK_SIZE,
  MAX_CARD_VALUE,
  MIN_CARD_VALUE,
  SUITS
} from "../../src/services/cards/cards.ts";

test("accepts values from 1 through 12", () => {
  assert.deepEqual(createCard("oros", MIN_CARD_VALUE), { suit: "oros", value: 1 });
  assert.deepEqual(createCard("bastos", MAX_CARD_VALUE), { suit: "bastos", value: 12 });
});

test("rejects values outside the Spanish deck", () => {
  assert.throws(() => createCard("oros", 0), RangeError);
  assert.throws(() => createCard("oros", 13), RangeError);
  assert.throws(() => createCard("oros", 1.5), RangeError);
});

test("creates exactly 48 distinct cards", () => {
  const cards = createSpanishDeck();
  const identities = new Set(cards.map((card) => `${card.suit}:${card.value}`));
  assert.equal(cards.length, DECK_SIZE);
  assert.equal(identities.size, DECK_SIZE);
});

test("creates twelve cards for each suit", () => {
  const cards = createSpanishDeck();
  for (const suit of SUITS) {
    assert.equal(cards.filter((card) => card.suit === suit).length, 12);
  }
});

test("creates values 1 through 12 for every suit", () => {
  const cards = createSpanishDeck();
  for (const suit of SUITS) {
    const values = cards.filter((card) => card.suit === suit).map((card) => card.value).sort((left, right) => left - right);
    assert.deepEqual(values, Array.from({ length: 12 }, (_, index) => index + 1));
  }
});

test("returns immutable card values", () => {
  assert.equal(Object.isFrozen(createCard("copas", 7)), true);
});
