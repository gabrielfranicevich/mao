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
