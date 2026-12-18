import assert from "node:assert/strict";
import test from "node:test";
import { availableCardCount, createDeck } from "../../src/services/cards/deck.ts";
import { drawHand, drawIntoHand, removeFromHand, returnHandCard } from "../../src/services/cards/hands.ts";
import { createPlayer } from "../../src/services/game/models.ts";

test("deals a hand with the requested number of cards", () => {
  const deck = createDeck("non-repeating", () => 0);
  const hand = drawHand(deck, 5);

  assert.equal(hand.length, 5);
  assert.equal(availableCardCount(deck), 43);
});

test("rejects invalid hand sizes", () => {
  const deck = createDeck("random", () => 0);

  assert.throws(() => drawHand(deck, -1), RangeError);
  assert.throws(() => drawHand(deck, 1.5), RangeError);
});

test("draws cards into an existing player hand", () => {
  const player = createPlayer({ id: "p1", name: "Alice" });

  drawIntoHand(createDeck("random", () => 0), player, 3);

  assert.equal(player.hand.length, 3);
});

test("removes a matching card from a player's hand", () => {
  const player = createPlayer({ id: "p1", name: "Alice" });
  drawIntoHand(createDeck("random", () => 0), player, 2);

  const removed = removeFromHand(player, player.hand[0]!);

  assert.deepEqual(removed, { suit: "oros", value: 1 });
  assert.equal(player.hand.length, 1);
});

test("rejects removing a card the player does not hold", () => {
  const player = createPlayer({ id: "p1", name: "Alice" });

  assert.throws(() => removeFromHand(player, { suit: "oros", value: 1 }), RangeError);
});

test("returns a removed card to a non-repeating deck", () => {
  const deck = createDeck("non-repeating", () => 0);
  const player = createPlayer({ id: "p1", name: "Alice" });
  drawIntoHand(deck, player);
  const card = player.hand[0]!;

  returnHandCard(deck, player, card);

  assert.equal(player.hand.length, 0);
  assert.equal(availableCardCount(deck), 48);
  assert.equal(deck.mode === "non-repeating" && deck.available.some(
    (available) => available.suit === card.suit && available.value === card.value
  ), true);
});
