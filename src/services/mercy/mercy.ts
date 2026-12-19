import { randomUUID } from "node:crypto";
import { randomIndex } from "../cards/random.ts";
import { returnCard } from "../cards/deck.ts";
import { assertActiveGame, getPlayer } from "../game/actions.ts";
import type { CardReturnProposal, GameState } from "../game/game.ts";

export function proposeCardReturn(
  game: GameState,
  proposerId: string,
  targetPlayerId: string,
  percentage: number
): CardReturnProposal {
  assertActiveGame(game);

  if (game.proposals.some((proposal) => proposal.status === "pending")) {
    throw new Error("Another proposal is already pending");
  }

  getPlayer(game, proposerId);
  const target = getPlayer(game, targetPlayerId);
  const minimumHandSize = game.config.initialHandSize * 2;

  if (target.hand.length <= minimumHandSize) {
    throw new RangeError(`Apiadarse requires a player with more than ${minimumHandSize} cards`);
  }

  if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
    throw new RangeError("Return percentage must be greater than 0 and at most 100");
  }

  const proposal: CardReturnProposal = {
    id: randomUUID(),
    kind: "card-return",
    proposerId,
    targetPlayerId,
    percentage,
    votes: {},
    status: "pending"
  };

  game.proposals.push(proposal);

  return proposal;
}

export function voteCardReturnProposal(
  game: GameState,
  proposalId: string,
  voterId: string,
  approve: boolean
): CardReturnProposal {
  const proposal = game.proposals.find(
    (candidate) => candidate.id === proposalId && candidate.kind === "card-return"
  );

  if (!proposal || proposal.status !== "pending") {
    throw new RangeError("Pending card return proposal not found");
  }

  getPlayer(game, voterId);

  if (Object.hasOwn(proposal.votes, voterId)) {
    throw new Error("Player has already voted on this proposal");
  }

  proposal.votes[voterId] = approve;

  if (!approve) {
    proposal.status = "rejected";
    return proposal;
  }

  if (game.players.every((player) => proposal.votes[player.id] === true)) {
    proposal.status = "accepted";
    resolveCardReturnProposal(game, proposal.id);
  }

  return proposal;
}

export function resolveCardReturnProposal(
  game: GameState,
  proposalId: string
): CardReturnProposal {
  const proposal = game.proposals.find(
    (candidate) => candidate.id === proposalId && candidate.kind === "card-return"
  );

  if (!proposal || proposal.status !== "accepted") {
    throw new RangeError("Unanimously accepted card return proposal not found");
  }

  const target = getPlayer(game, proposal.targetPlayerId);
  if (target.hand.length <= game.config.initialHandSize * 2) {
    proposal.status = "rejected";
    return proposal;
  }
  const returnCount = Math.ceil(target.hand.length * proposal.percentage / 100);
  const indexes = Array.from({ length: target.hand.length }, (_, index) => index);
  const selectedIndexes: number[] = [];

  for (let index = 0; index < returnCount; index += 1) {
    selectedIndexes.push(indexes.splice(randomIndex(indexes.length, game.deck.random), 1)[0]!);
  }

  selectedIndexes.sort((left, right) => right - left);

  for (const index of selectedIndexes) {
    const [card] = target.hand.splice(index, 1);
    returnCard(game.deck, card!);
  }

  proposal.returnedCount = returnCount;
  proposal.status = "applied";

  return proposal;
}
