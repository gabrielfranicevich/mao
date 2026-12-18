import type { Card } from "./cards.ts";
import { returnCard, type Deck } from "./deck.ts";
import { removeFromHand } from "./hands.ts";
import type { GameState } from "./game.ts";

export function playCard(game: GameState, playerId: string, card: Card): Card {
  assertActiveGame(game);
  const player = game.players.find((candidate) => candidate.id === playerId);

  if (!player) throw new RangeError("Player does not belong to this game");

  const played = removeFromHand(player, card);
  returnCard(game.deck, played);
  game.tableCard = played;
  game.tableHistory.push({ card: played, playerId });
  game.tableCardPlayerId = playerId;
  game.lastPlayedCards[playerId] = played;

  return played;
}

export function assertActiveGame(game: GameState): void {
  if (game.status !== "active") {
    throw new Error("Game is not active");
  }
}

export function getPlayer(game: GameState, playerId: string) {
  const player = game.players.find((candidate) => candidate.id === playerId);

  if (!player) throw new RangeError("Player does not belong to this game");

  return player;
}

export function getDeck(deck: Deck): Deck {
  return deck;
}
