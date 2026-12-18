import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { playCard } from "../../src/services/game/actions.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import { proposePenalty } from "../../src/services/penalties/penalties.ts";
import { finishGame } from "../../src/services/game/lifecycle.ts";

function makeGame() {
  return createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "non-repeating", initialHandSize: 2 },
    random: () => 0
  });
}

test("allows any player to manually finish the game", () => {
  const game = makeGame();

  finishGame(game, "p2");

  assert.equal(game.status, "finished");
});

test("rejects attempts by unknown players or after the game has ended", () => {
  const game = makeGame();

  assert.throws(() => finishGame(game, "missing"), /does not belong/);
  finishGame(game, "p1");
  assert.throws(() => finishGame(game, "p1"), /not active/);
});

test("cancels pending proposals and releases reserved played cards", () => {
  const game = makeGame();
  const card = game.players[1]!.hand[0]!;
  playCard(game, "p2", card);
  const proposal = proposePenalty(game, "p1", "p2", 2, true);
  const availableBeforeFinish = availableCardCount(game.deck);

  finishGame(game, "p1");

  assert.equal(proposal.status, "rejected");
  assert.equal(availableCardCount(game.deck), availableBeforeFinish + 1);
  assert.equal(game.status, "finished");
});
