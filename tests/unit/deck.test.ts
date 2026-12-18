import assert from "node:assert/strict";
import test from "node:test";
import { DECK_SIZE } from "../../src/domain/cards.ts";
import { createDeck, drawCard } from "../../src/domain/deck.ts";

test("random mode draws a card from the Spanish deck", () => {
  assert.deepEqual(drawCard(createDeck("random", () => 0)), { suit: "oros", value: 1 });
});

test("random mode allows the same card to be drawn repeatedly", () => {
  const deck = createDeck("random", () => 0);
  assert.deepEqual(drawCard(deck), drawCard(deck));
});

test("random mode can select the last card identity", () => {
  const card = drawCard(createDeck("random", () => 0.999999));
  assert.equal(card.value, 12);
  assert.equal(DECK_SIZE, 48);
});

test("non-repeating mode starts with one complete deck", () => {
  const deck = createDeck("non-repeating", () => 0);
  assert.equal(deck.mode, "non-repeating");
  if (deck.mode === "non-repeating") {
    assert.equal(deck.available.length, DECK_SIZE);
    assert.equal(deck.packsCreated, 1);
  }
});

test("non-repeating mode removes each drawn card from availability", () => {
  const deck = createDeck("non-repeating", () => 0);
  const first = drawCard(deck);
  const second = drawCard(deck);

  assert.notDeepEqual(first, second);
  assert.equal(deck.mode === "non-repeating" ? deck.available.length : -1, DECK_SIZE - 2);
});

test("non-repeating mode draws 48 distinct card identities", () => {
  const deck = createDeck("non-repeating", () => 0);
  const cards = Array.from({ length: DECK_SIZE }, () => drawCard(deck));
  const identities = new Set(cards.map((card) => `${card.suit}:${card.value}`));

  assert.equal(identities.size, DECK_SIZE);
  assert.equal(deck.mode === "non-repeating" ? deck.available.length : -1, 0);
});
