import { randomUUID } from "node:crypto";
import { takeAvailableCard } from "./deck.ts";
import { assertActiveGame, getPlayer } from "./actions.ts";
import type { GameState, PenaltyProposal } from "./game.ts";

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

  if (recoverPlayedCard) {
    const lastPlayed = game.lastPlayedCards[targetPlayerId];

    if (!lastPlayed) {
      throw new Error("Target player has no recently played card to recover");
    }

    reservedCard = takeAvailableCard(game.deck, lastPlayed);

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
    ...(reservedCard ? { reservedCard } : {}),
    votes: {},
    status: "pending"
  };

  game.proposals.push(proposal);

  return proposal;
}
