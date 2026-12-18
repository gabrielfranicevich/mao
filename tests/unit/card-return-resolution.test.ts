import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { drawIntoHand } from "../../src/services/cards/hands.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import {
  proposeCardReturn,
  voteCardReturnProposal,
  resolveCardReturnProposal
} from "../../src/services/game/returns.ts";

function makeGame(random = () => 0) {
  const game = createGame({
    id: "game",
    players: [
      { id: "p1", name: "Alice" },
      { id: "p2", name: "Bob" }
    ],
    config: { deckMode: "non-repeating", initialHandSize: 5 },
    random
  });
  drawIntoHand(game.deck, game.players[1]!, 20);
  return game;
}

test("returns the configured percentage after unanimous approval", () => {
  const game = makeGame();
  const target = game.players[1]!;
  const before = target.hand.length;
  const availableBefore = availableCardCount(game.deck);
  const proposal = proposeCardReturn(game, "p1", "p2", 25);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  assert.equal(proposal.status, "pending");
  voteCardReturnProposal(game, proposal.id, "p2", true);

  assert.equal(proposal.status, "applied");
  assert.equal(proposal.returnedCount, 7);
  assert.equal(target.hand.length, before - 7);
  assert.equal(availableCardCount(game.deck), availableBefore + 7);
});

test("rounds a fractional card count up to the next whole card", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 10);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  voteCardReturnProposal(game, proposal.id, "p2", true);

  assert.equal(proposal.returnedCount, 3);
});

test("selects returned cards without replacement", () => {
  const game = makeGame();
  const target = game.players[1]!;
  const original = [...target.hand];
  const proposal = proposeCardReturn(game, "p1", "p2", 50);

  voteCardReturnProposal(game, proposal.id, "p1", true);
  voteCardReturnProposal(game, proposal.id, "p2", true);

  const remaining = target.hand;
  assert.equal(remaining.length, 12);
  assert.equal(proposal.returnedCount, 13);
  assert.equal(original.length, remaining.length + proposal.returnedCount);
});

test("does not resolve a proposal before unanimous approval", () => {
  const game = makeGame();
  const proposal = proposeCardReturn(game, "p1", "p2", 50);

  assert.throws(() => resolveCardReturnProposal(game, proposal.id), /Unanimously accepted/);
});
