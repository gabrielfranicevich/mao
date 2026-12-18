import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../../src/services/game/game.ts";
import { playCard } from "../../src/services/game/actions.ts";
import { availableCardCount } from "../../src/services/cards/deck.ts";
import {
  proposePenalty,
  votePenaltyProposal,
  resolvePenaltyProposal
} from "../../src/services/penalties/penalties.ts";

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
  assert.equal(target.hand.some((held) => held.suit === card.suit && held.value === card.value), true);
  assert.equal(game.lastPlayedCards.p2, undefined);
  assert.equal(proposal.status, "applied");
});


test("restores the previous table card when the current card is recovered", () => {
  const game = makeGame();
  const neutral = game.tableCard;
  const played = game.players[1]!.hand[0]!;
  playCard(game, "p2", played);

  const proposal = proposePenalty(game, "p1", "p2", 1, true);
  votePenaltyProposal(game, proposal.id, "p1", true);
  votePenaltyProposal(game, proposal.id, "p2", true);

  assert.deepEqual(game.tableCard, neutral);
  assert.equal(game.tableHistory.length, 1);
  assert.deepEqual(game.tableHistory[0], { card: neutral, playerId: null, playId: null });
  assert.ok(game.players[1]!.hand.some((card) => card.suit === played.suit && card.value === played.value));
});

test("keeps the table unchanged when recovery is rejected", () => {
  const game = makeGame();
  const played = game.players[1]!.hand[0]!;
  playCard(game, "p2", played);
  const proposal = proposePenalty(game, "p1", "p2", 1, true);

  votePenaltyProposal(game, proposal.id, "p1", false);

  assert.deepEqual(game.tableCard, played);
  assert.equal(game.tableHistory.length, 2);
  assert.equal(game.tableCardPlayerId, "p2");
});


test("does not rewind the table when another player has played an identical card", () => {
  const game = createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "random", initialHandSize: 1 },
    random: () => 0
  });
  const targetCard = game.players[1]!.hand[0]!;
  const laterCard = game.players[0]!.hand[0]!;
  playCard(game, "p2", targetCard);
  playCard(game, "p1", laterCard);

  const proposal = proposePenalty(game, "p1", "p2", 1, true);
  votePenaltyProposal(game, proposal.id, "p1", true);
  votePenaltyProposal(game, proposal.id, "p2", true);

  assert.equal(game.tableCardPlayerId, "p1");
  assert.equal(game.tableHistory.length, 3);
});

test("does not rewind a later play when a pending recovery targets an older identical card", () => {
  const game = createGame({
    id: "game",
    players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
    config: { deckMode: "random", initialHandSize: 2 },
    random: () => 0
  });
  const target = game.players[1]!;
  const firstCard = target.hand[0]!;
  const secondCard = target.hand[1]!;
  playCard(game, "p2", firstCard);
  const proposal = proposePenalty(game, "p1", "p2", 1, true);
  votePenaltyProposal(game, proposal.id, "p1", true);
  playCard(game, "p2", secondCard);
  const latestPlayId = game.lastPlayedPlayIds.p2;

  votePenaltyProposal(game, proposal.id, "p2", true);

  assert.equal(game.tableHistory.length, 3);
  assert.equal(game.tableCardPlayerId, "p2");
  assert.equal(game.lastPlayedPlayIds.p2, latestPlayId);
  assert.ok(game.lastPlayedCards.p2);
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
