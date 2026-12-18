import { returnCard } from "../cards/deck.ts";
import { assertActiveGame, getPlayer } from "./actions.ts";
import type { GameState } from "./game.ts";

export function finishGame(game: GameState, playerId: string): void {
  assertActiveGame(game);
  getPlayer(game, playerId);

  for (const proposal of game.proposals) {
    if (proposal.status !== "pending") continue;

    proposal.status = "rejected";

    if (proposal.kind === "penalty" && proposal.reservedCard) {
      returnCard(game.deck, proposal.reservedCard);
    }
  }

  game.status = "finished";
}
