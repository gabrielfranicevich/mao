import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { drawCardForPlayer, playCard } from "../../src/services/game/actions.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import { proposePenalty } from "../../src/services/penalties/penalties.ts";
import { proposeCardReturn } from "../../src/services/mercy/mercy.ts";

function makeGame() {
  return createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "non-repeating", initialHandSize: 2 },
    random: () => 0
  });
}

test("draws one card into the requesting player hand", () => {
  const game = makeGame();
  const initialDeckSize = availableCardCount(game.deck);
  const card = drawCardForPlayer(game, "p1");

  assert.ok(game.players[0]!.hand.some((held) => held.suit === card.suit && held.value === card.value));
  assert.equal(game.players[0]!.hand.length, 3);
  assert.equal(availableCardCount(game.deck), initialDeckSize - 1);
});

test("draws the configured hand count when requested", () => {
  const game = makeGame();
  game.players[0]!.hand.length = 0;
  const initialDeckSize = availableCardCount(game.deck);

  const cards = drawCardForPlayer(game, "p1", game.config.initialHandSize);

  assert.equal(cards.length, 2);
  assert.equal(game.players[0]!.hand.length, 2);
  assert.equal(availableCardCount(game.deck), initialDeckSize - 2);
});

test("rejects drawing for unknown players and after the game has ended", () => {
  const game = makeGame();
  assert.throws(() => drawCardForPlayer(game, "missing"), /does not belong/);
  game.status = "finished";
  assert.throws(() => drawCardForPlayer(game, "p1"), /not active/);
});

test("allows any player to play a card from their hand", () => {
  const game = makeGame();
  const card = game.players[0]!.hand[0]!;

  assert.deepEqual(playCard(game, "p1", card), card);
  assert.equal(game.players[0]!.hand.length, 1);
  assert.equal(availableCardCount(game.deck), 45);
  assert.deepEqual(game.tableCard, card);
  assert.deepEqual(game.lastPlayedCards.p1, card);
});

test("does not impose turn, suit, or value restrictions", () => {
  const game = makeGame();
  const firstCard = game.players[0]!.hand[0]!;
  const secondCard = game.players[1]!.hand[0]!;

  playCard(game, "p2", secondCard);
  playCard(game, "p1", firstCard);

  assert.equal(game.players[0]!.hand.length, 1);
  assert.equal(game.players[1]!.hand.length, 1);
});

test("rejects cards not held by the player", () => {
  const game = makeGame();

  assert.throws(() => playCard(game, "p1", { suit: "copas", value: 12 }), /does not hold/);
});

test("rejects unknown players and finished games", () => {
  const game = makeGame();

  assert.throws(() => playCard(game, "missing", game.players[0]!.hand[0]!), /does not belong/);
  game.status = "finished";
  assert.throws(() => playCard(game, "p1", game.players[0]!.hand[0]!), /not active/);
});

test("allows normal play and drawing while a non-recovery penalty is pending", () => {
  const game = makeGame();
  proposePenalty(game, "p1", "p2", 1, false);

  const card = game.players[0]!.hand[0]!;
  assert.deepEqual(playCard(game, "p1", card), card);
  assert.equal(drawCardForPlayer(game, "p2") !== undefined, true);
});

test("does not block drawing or playing while a card-return proposal is pending", () => {
  const game = createGame({
    id: "mercy-game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "non-repeating", initialHandSize: 5 },
    random: () => 0
  });
  drawCardForPlayer(game, "p2", 6);
  proposeCardReturn(game, "p1", "p2", 25);

  assert.ok(playCard(game, "p1", game.players[0]!.hand[0]!));
  assert.ok(drawCardForPlayer(game, "p2"));
});

test("preserves the central pile history when players play successive cards", () => {
  const game = makeGame();
  const neutralCard = game.tableCard;
  const firstCard = game.players[0]!.hand[0]!;
  const secondCard = game.players[1]!.hand[0]!;

  playCard(game, "p1", firstCard);
  playCard(game, "p2", secondCard);

  assert.equal(game.tableHistory.length, 3);
  assert.deepEqual(game.tableHistory.map((entry) => entry.card), [neutralCard, firstCard, secondCard]);
  assert.deepEqual(game.tableHistory.map((entry) => entry.playerId), [null, "p1", "p2"]);
  assert.deepEqual(game.tableCard, secondCard);
  assert.equal(game.tableCardPlayerId, "p2");
});
