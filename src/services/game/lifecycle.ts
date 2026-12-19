import { returnCard } from "../cards/deck.ts";
import type { GameState } from "./game.ts";

export function finishGame(game: GameState): void {
  if (game.status !== "active") return;

  for (const proposal of game.proposals) {
    if (proposal.status !== "pending") continue;

    proposal.status = "rejected";

    if (proposal.kind === "penalty" && proposal.reservedCard) {
      returnCard(game.deck, proposal.reservedCard);
    }
  }

  game.status = "finished";
}
