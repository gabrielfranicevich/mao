import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { drawIntoHand } from "../../src/services/cards/hands.ts";
import { proposeCardReturn, voteCardReturnProposal } from "../../src/services/game/returns.ts";

function makeGame() {
  const game = createGame({
    id: "game",
    players: [
      { id: "p1", name: "Alice" },
      { id: "p2", name: "Bob" },
      { id: "p3", name: "Cara" }
    ],
    config: { deckMode: "random", initialHandSize: 5 },
    random: () => 0
  });
  drawIntoHand(game.deck, game.players[1]!, 6);
  return game;
}

test("requires unanimous approval from every player, including the beneficiary", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 20);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  voteCardReturnProposal(game, proposal.id, "p3", true);
  assert.equal(proposal.status, "pending");

  voteCardReturnProposal(game, proposal.id, "p2", true);
  assert.equal(proposal.status, "applied");
});

test("a single rejection rejects the card return proposal", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 20);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  voteCardReturnProposal(game, proposal.id, "p2", false);

  assert.equal(proposal.status, "rejected");
});

test("rejects duplicate votes and unknown voters", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 20);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  assert.throws(() => voteCardReturnProposal(game, proposal.id, "p1", true), /already voted/);
  assert.throws(() => voteCardReturnProposal(game, proposal.id, "unknown", true), /does not belong/);
});

test("does not accept a proposal until every player votes yes", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 20);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  voteCardReturnProposal(game, proposal.id, "p2", true);

  assert.equal(proposal.status, "pending");
});
