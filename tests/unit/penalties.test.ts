import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { playCard } from "../../src/services/game/actions.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import { proposePenalty } from "../../src/services/penalties/penalties.ts";

function makeGame() {
  return createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "non-repeating", initialHandSize: 2 },
    random: () => 0
  });
}

test("creates a penalty proposal between two different players", () => {
  const game = makeGame();
  const proposal = proposePenalty(game, "p1", "p2", 3);

  assert.equal(proposal.kind, "penalty");
  assert.equal(proposal.proposerId, "p1");
  assert.equal(proposal.targetPlayerId, "p2");
  assert.equal(proposal.count, 3);
  assert.equal(proposal.status, "pending");
});

test("rejects self-targeting, invalid counts, and unknown players", () => {
  const game = makeGame();

  assert.throws(() => proposePenalty(game, "p1", "p1", 1), /themselves/);
  assert.throws(() => proposePenalty(game, "p1", "p2", 0), /positive integer/);
  assert.throws(() => proposePenalty(game, "missing", "p2", 1), /does not belong/);
  assert.throws(() => proposePenalty(game, "p1", "missing", 1), /does not belong/);
});

test("can reserve the target player's most recently played card", () => {
  const game = makeGame();
  const targetCard = game.players[1]!.hand[0]!;
  playCard(game, "p2", targetCard);
  const availableBefore = availableCardCount(game.deck);

  const proposal = proposePenalty(game, "p1", "p2", 2, true);

  assert.deepEqual(proposal.reservedCard, targetCard);
  assert.equal(availableCardCount(game.deck), availableBefore - 1);
});

test("requires a recent played card when recovery is requested", () => {
  const game = makeGame();

  assert.throws(() => proposePenalty(game, "p1", "p2", 1, true), /no recently played card/);
});

test("allows only one pending proposal at a time", () => {
  const game = makeGame();

  proposePenalty(game, "p1", "p2", 1);

  assert.throws(() => proposePenalty(game, "p2", "p1", 1), /already pending/);
});
