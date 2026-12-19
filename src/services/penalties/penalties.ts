import { randomUUID } from "node:crypto";
import { returnCard, takeAvailableCard } from "../cards/deck.ts";
import { assertActiveGame, getPlayer } from "../game/actions.ts";
import { drawIntoHand } from "../cards/hands.ts";
import type { GameState, PenaltyProposal } from "../game/game.ts";

function assertNoPendingProposal(game: GameState): void {
  if (game.proposals.some((proposal) => proposal.status === "pending")) {
    throw new Error("Another proposal is already pending");
  }
}

export function proposePenalty(
  game: GameState,
  proposerId: string,
  targetPlayerId: string,
  count: number,
  recoverPlayedCard = false
): PenaltyProposal {
  assertActiveGame(game);
  assertNoPendingProposal(game);
  getPlayer(game, proposerId);
  getPlayer(game, targetPlayerId);

  if (proposerId === targetPlayerId) {
    throw new RangeError("A player cannot propose a penalty against themselves");
  }

  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError("Penalty count must be a positive integer");
  }

  let reservedCard;
  let reservedPlayId;

  if (recoverPlayedCard) {
    const lastPlayed = game.lastPlayedCards[targetPlayerId];
    const lastPlayId = game.lastPlayedPlayIds[targetPlayerId];

    if (
      !lastPlayed
      || game.tableCardPlayerId !== targetPlayerId
      || game.tableHistory.at(-1)?.playId !== lastPlayId
    ) {
      throw new Error("Target player has not played the current table card");
    }

    reservedCard = takeAvailableCard(game.deck, lastPlayed);
    reservedPlayId = lastPlayId;

    if (!reservedCard) {
      throw new Error("The recently played card is no longer available");
    }
  }

  const proposal: PenaltyProposal = {
    id: randomUUID(),
    kind: "penalty",
    proposerId,
    targetPlayerId,
    count,
    recoverPlayedCard,
    ...(reservedCard ? { reservedCard, reservedPlayId } : {}),
    votes: {},
    status: "pending"
  };

  game.proposals.push(proposal);

  return proposal;
}

export function votePenaltyProposal(
  game: GameState,
  proposalId: string,
  voterId: string,
  approve: boolean
): PenaltyProposal {
  const proposal = game.proposals.find(
    (candidate) => candidate.id === proposalId && candidate.kind === "penalty"
  );

  if (!proposal || proposal.status !== "pending") {
    throw new RangeError("Pending penalty proposal not found");
  }

  if (voterId !== proposal.targetPlayerId) {
    throw new RangeError("Only the target player can approve or reject a penalty");
  }

  if (Object.hasOwn(proposal.votes, voterId)) {
    throw new Error("Player has already voted on this proposal");
  }

  proposal.votes[voterId] = approve;

  if (!approve) {
    proposal.status = "rejected";

    if (proposal.reservedCard) {
      returnCard(game.deck, proposal.reservedCard);
    }

    return proposal;
  }

  if (approve) {
    proposal.status = "accepted";
    resolvePenaltyProposal(game, proposal.id);
  }

  return proposal;
}

export function resolvePenaltyProposal(
  game: GameState,
  proposalId: string
): PenaltyProposal {
  const proposal = game.proposals.find(
    (candidate) => candidate.id === proposalId && candidate.kind === "penalty"
  );

  if (!proposal || proposal.status !== "accepted") {
    throw new RangeError("Accepted penalty proposal not found");
  }

  const target = getPlayer(game, proposal.targetPlayerId);

  for (let index = 0; index < proposal.count; index += 1) {
    drawIntoHand(game.deck, target);
  }

  if (proposal.reservedCard) {
    if (game.tableHistory.at(-1)?.playId === proposal.reservedPlayId && game.tableHistory.length > 1) {
      game.tableHistory.pop();
      const previousTableCard = game.tableHistory[game.tableHistory.length - 1]!;
      game.tableCard = previousTableCard.card;
      game.tableCardPlayerId = previousTableCard.playerId;
    }
    target.hand.push(proposal.reservedCard);
    if (game.lastPlayedPlayIds[proposal.targetPlayerId] === proposal.reservedPlayId) {
      delete game.lastPlayedCards[proposal.targetPlayerId];
      delete game.lastPlayedPlayIds[proposal.targetPlayerId];
    }
  }

  proposal.status = "applied";

  return proposal;
}
