import assert from "node:assert/strict";
import test from "node:test";
import { DECK_SIZE } from "../../src/services/cards/cards.ts";
import { availableCardCount, createDeck, drawCard, returnCard } from "../../src/services/cards/deck.ts";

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
  assert.equal(availableCardCount(deck), DECK_SIZE);
  assert.equal(deck.packsCreated, 1);
});

test("non-repeating mode removes each drawn card from availability", () => {
  const deck = createDeck("non-repeating", () => 0);
  const first = drawCard(deck);
  const second = drawCard(deck);

  assert.notDeepEqual(first, second);
  assert.equal(availableCardCount(deck), DECK_SIZE - 2);
});

test("non-repeating mode draws 48 distinct card identities", () => {
  const deck = createDeck("non-repeating", () => 0);
  const cards = Array.from({ length: DECK_SIZE }, () => drawCard(deck));
  const identities = new Set(cards.map((card) => `${card.suit}:${card.value}`));

  assert.equal(identities.size, DECK_SIZE);
  assert.equal(availableCardCount(deck), 0);
});

test("replenishes a complete pack when no cards remain available", () => {
  const deck = createDeck("non-repeating", () => 0);
  for (let index = 0; index < DECK_SIZE; index += 1) drawCard(deck);

  assert.deepEqual(drawCard(deck), { suit: "oros", value: 1 });
  assert.equal(deck.packsCreated, 2);
  assert.equal(availableCardCount(deck), DECK_SIZE - 1);
});

test("returns played cards to the available pool in non-repeating mode", () => {
  const deck = createDeck("non-repeating", () => 0);
  const card = drawCard(deck);

  returnCard(deck, card);

  assert.equal(availableCardCount(deck), DECK_SIZE);
  assert.equal(deck.mode === "non-repeating" && deck.available.some(
    (available) => available.suit === card.suit && available.value === card.value
  ), true);
});

test("returning cards is a no-op in random mode", () => {
  const deck = createDeck("random", () => 0);
  returnCard(deck, { suit: "oros", value: 1 });

  assert.equal(availableCardCount(deck), Number.POSITIVE_INFINITY);
});

test("random mode independently samples every card identity across evenly spaced inputs", () => {
  let index = 0;
  const deck = createDeck("random", () => index++ / DECK_SIZE);
  const cards = Array.from({ length: DECK_SIZE }, () => drawCard(deck));
  const identities = new Set(cards.map((card) => `${card.suit}:${card.value}`));

  assert.equal(identities.size, DECK_SIZE);
});
