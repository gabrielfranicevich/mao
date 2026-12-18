import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { drawIntoHand } from "../../src/services/cards/hands.ts";
import { proposeCardReturn } from "../../src/services/game/returns.ts";

function makeGame(initialHandSize = 5, targetHandSize = 11) {
  const game = createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "random", initialHandSize },
    random: () => 0
  });
  drawIntoHand(game.deck, game.players[1]!, targetHandSize - game.players[1]!.hand.length);
  return game;
}

test("allows apiadarse when a player has more than twice the initial hand size", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 25);

  assert.equal(proposal.kind, "card-return");
  assert.equal(proposal.proposerId, "p1");
  assert.equal(proposal.targetPlayerId, "p2");
  assert.equal(proposal.percentage, 25);
  assert.equal(proposal.status, "pending");
});

test("requires strictly more than twice the configured initial hand size", () => {
  const game = makeGame(5, 10);
  assert.throws(() => proposeCardReturn(game, "p1", "p2", 25), /more than 10 cards/);

  const largerInitialHand = makeGame(6, 12);
  assert.throws(() => proposeCardReturn(largerInitialHand, "p1", "p2", 25), /more than 12 cards/);

  const eligibleGame = makeGame(6, 13);
  assert.doesNotThrow(() => proposeCardReturn(eligibleGame, "p1", "p2", 25));
});

test("validates the percentage and player identities", () => {
  const game = makeGame();

  for (const percentage of [0, -1, 100.1, Number.NaN]) {
    assert.throws(() => proposeCardReturn(game, "p1", "p2", percentage), /percentage/);
  }

  assert.throws(() => proposeCardReturn(game, "missing", "p2", 25), /does not belong/);
  assert.throws(() => proposeCardReturn(game, "p1", "missing", 25), /does not belong/);
});

test("does not allow overlapping pending proposals", () => {
  const game = makeGame();

  proposeCardReturn(game, "p1", "p2", 20);

  assert.throws(() => proposeCardReturn(game, "p2", "p1", 20), /already pending/);
});
