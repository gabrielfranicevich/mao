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

test("finishes an active game", () => {
  const game = makeGame();

  finishGame(game);

  assert.equal(game.status, "finished");
});

test("finishing a game is idempotent", () => {
  const game = makeGame();

  finishGame(game);
  finishGame(game);

  assert.equal(game.status, "finished");
});

test("cancels pending proposals and releases reserved played cards", () => {
  const game = makeGame();
  const card = game.players[1]!.hand[0]!;
  playCard(game, "p2", card);
  const proposal = proposePenalty(game, "p1", "p2", 2, true);
  const availableBeforeFinish = availableCardCount(game.deck);

  finishGame(game);

  assert.equal(proposal.status, "rejected");
  assert.equal(availableCardCount(game.deck), availableBeforeFinish + 1);
  assert.equal(game.status, "finished");
});
