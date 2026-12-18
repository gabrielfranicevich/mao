import { randomUUID } from "node:crypto";
import { assertActiveGame, getPlayer } from "./actions.ts";
import type { CardReturnProposal, GameState } from "./game.ts";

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

  if (target.hand.length <= 10) {
    throw new RangeError("Card return proposals require a player with more than 10 cards");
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
