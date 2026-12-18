import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/domain/game.ts";
import { playCard } from "../../src/domain/actions.ts";
import { availableCardCount } from "../../src/domain/deck.ts";
import {
  proposePenalty,
  votePenaltyProposal,
  resolvePenaltyProposal
} from "../../src/domain/penalties.ts";

function makeGame() {
  return createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "non-repeating", initialHandSize: 2 },
    random: () => 0
  });
}

test("resolves an accepted penalty by drawing the requested number of cards", () => {
  const game = makeGame();
  const target = game.players[1]!;
  const before = target.hand.length;
  const proposal = proposePenalty(game, "p1", "p2", 3);

  votePenaltyProposal(game, proposal.id, "p1", true);
  votePenaltyProposal(game, proposal.id, "p2", true);
  resolvePenaltyProposal(game, proposal.id);

  assert.equal(target.hand.length, before + 3);
  assert.equal(proposal.status, "applied");
});

test("recovers the reserved recently played card when accepted", () => {
  const game = makeGame();
  const target = game.players[1]!;
  const card = target.hand[0]!;
  playCard(game, "p2", card);
  const proposal = proposePenalty(game, "p1", "p2", 1, true);

  votePenaltyProposal(game, proposal.id, "p1", true);
  votePenaltyProposal(game, proposal.id, "p2", true);
  resolvePenaltyProposal(game, proposal.id);

  assert.equal(target.hand.some((held) => held.suit === card.suit && held.value === card.value), true);
  assert.equal(game.lastPlayedCards.p2, undefined);
  assert.equal(proposal.status, "applied");
});

test("does not resolve rejected or pending proposals", () => {
  const game = makeGame();
  const proposal = proposePenalty(game, "p1", "p2", 1);

  assert.throws(() => resolvePenaltyProposal(game, proposal.id), /Accepted penalty/);
  votePenaltyProposal(game, proposal.id, "p1", false);
  assert.throws(() => resolvePenaltyProposal(game, proposal.id), /Accepted penalty/);
});

test("restores a reserved card to the available deck when no recovery is applied", () => {
  const game = makeGame();
  const card = game.players[1]!.hand[0]!;
  playCard(game, "p2", card);
  const proposal = proposePenalty(game, "p1", "p2", 1, true);

  votePenaltyProposal(game, proposal.id, "p1", false);

  assert.equal(availableCardCount(game.deck), 45);
});
