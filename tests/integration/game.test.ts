import assert from "node:assert/strict";
import test from "node:test";
import { DECK_SIZE } from "../../src/services/cards/cards.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import { createGame, DEFAULT_INITIAL_HAND_SIZE, playerHand } from "../../src/services/game/game.ts";

const players = [
  { id: "p1", name: "Alice" },
  { id: "p2", name: "Bob" }
];

test("creates a game and deals five cards to each player by default", () => {
  const game = createGame({
    id: "game-1",
    players,
    config: { deckMode: "non-repeating" },
    random: () => 0
  });

  assert.equal(game.id, "game-1");
  assert.equal(game.status, "active");
  assert.equal(game.players.length, 2);
  assert.equal(game.config.initialHandSize, DEFAULT_INITIAL_HAND_SIZE);
  assert.deepEqual(game.players.map((player) => player.hand.length), [5, 5]);
  assert.equal(availableCardCount(game.deck), DECK_SIZE - 10);
  assert.ok(game.tableCard);
});

test("supports a configured initial hand size", () => {
  const game = createGame({
    id: "game-2",
    players,
    config: { deckMode: "random", initialHandSize: 3 },
    random: () => 0
  });

  assert.deepEqual(game.players.map((player) => player.hand.length), [3, 3]);
  assert.equal(game.config.initialHandSize, 3);
});

test("allows an unlimited player count and replenishes packs when necessary", () => {
  const game = createGame({
    id: "game-3",
    players: Array.from({ length: 10 }, (_, index) => ({
      id: `p${index}`,
      name: `Player ${index}`
    })),
    config: { deckMode: "non-repeating", initialHandSize: 5 },
    random: () => 0
  });

  assert.equal(game.players.reduce((total, player) => total + player.hand.length, 0), 50);
  assert.equal(game.deck.mode === "non-repeating" ? game.deck.packsCreated : 0, 2);
});

test("rejects fewer than two players", () => {
  assert.throws(() => createGame({
    id: "game-4",
    players: [players[0]!],
    config: { deckMode: "random" }
  }), RangeError);
});

test("rejects duplicate player ids", () => {
  assert.throws(() => createGame({
    id: "game-5",
    players: [
      { id: "same", name: "Alice" },
      { id: "same", name: "Bob" }
    ],
    config: { deckMode: "random" }
  }), TypeError);
});

test("rejects invalid game ids and initial hand sizes", () => {
  assert.throws(() => createGame({
    id: " ",
    players,
    config: { deckMode: "random" }
  }), TypeError);

  assert.throws(() => createGame({
    id: "game-6",
    players,
    config: { deckMode: "random", initialHandSize: -1 }
  }), RangeError);
});

test("returns a player's hand and rejects unknown players", () => {
  const game = createGame({
    id: "game-7",
    players,
    config: { deckMode: "random" },
    random: () => 0
  });

  assert.equal(playerHand(game, "p1"), game.players[0]!.hand);
  assert.throws(() => playerHand(game, "missing"), RangeError);
});
