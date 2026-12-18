import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { playCard } from "../../src/services/game/actions.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import { proposePenalty, votePenaltyProposal } from "../../src/services/penalties/penalties.ts";

function makeGame() {
  return createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }, { id: "p3", name: "Cara" }],
    config: { deckMode: "non-repeating", initialHandSize: 2 },
    random: () => 0
  });
}

test("requires both proposer and target to approve a penalty", () => {
  const game = makeGame();
  const proposal = proposePenalty(game, "p1", "p2", 2);

  votePenaltyProposal(game, proposal.id, "p1", true);
  assert.equal(proposal.status, "pending");

  votePenaltyProposal(game, proposal.id, "p2", true);
  assert.equal(proposal.status, "applied");
});

test("rejects a penalty when either required voter declines", () => {
  const game = makeGame();
  const proposal = proposePenalty(game, "p1", "p2", 2);

  votePenaltyProposal(game, proposal.id, "p1", true);
  votePenaltyProposal(game, proposal.id, "p2", false);

  assert.equal(proposal.status, "rejected");
});

test("does not allow unrelated players to vote on a penalty", () => {
  const game = makeGame();
  const proposal = proposePenalty(game, "p1", "p2", 1);

  assert.throws(() => votePenaltyProposal(game, proposal.id, "p3", true), /Only the proposer and target/);
});

test("does not allow duplicate votes or votes on resolved proposals", () => {
  const game = makeGame();
  const proposal = proposePenalty(game, "p1", "p2", 1);

  votePenaltyProposal(game, proposal.id, "p1", true);
  assert.throws(() => votePenaltyProposal(game, proposal.id, "p1", true), /already voted/);

  votePenaltyProposal(game, proposal.id, "p2", true);
  assert.throws(() => votePenaltyProposal(game, proposal.id, "p2", true), /not found/);
});

test("returns a reserved played card to the deck when rejected", () => {
  const game = makeGame();
  const card = game.players[1]!.hand[0]!;
  playCard(game, "p2", card);
  const proposal = proposePenalty(game, "p1", "p2", 1, true);
  const before = availableCardCount(game.deck);

  votePenaltyProposal(game, proposal.id, "p1", false);

  assert.equal(proposal.status, "rejected");
  assert.equal(availableCardCount(game.deck), before + 1);
});
