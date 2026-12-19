import { randomUUID } from "node:crypto";
import type { Card } from "../cards/cards.ts";
import { returnCard, type Deck } from "../cards/deck.ts";
import { drawIntoHand, removeFromHand } from "../cards/hands.ts";
import type { GameState } from "./game.ts";

function assertNoBlockingPenalty(game: GameState): void {
  const blockingProposal = game.proposals.find(
    (proposal) => proposal.kind === "penalty"
      && proposal.status === "pending"
      && proposal.recoverPlayedCard
  );

  if (blockingProposal) {
    throw new Error("The game is paused while a card-recovery penalty is pending");
  }
}

export function playCard(game: GameState, playerId: string, card: Card): Card {
  assertActiveGame(game);
  assertNoBlockingPenalty(game);
  const player = game.players.find((candidate) => candidate.id === playerId);

  if (!player) throw new RangeError("Player does not belong to this game");

  const played = removeFromHand(player, card);
  returnCard(game.deck, played);
  game.tableCard = played;
  const playId = randomUUID();
  game.tableHistory.push({ card: played, playerId, playId });
  game.tableCardPlayerId = playerId;
  game.lastPlayedCards[playerId] = played;
  game.lastPlayedPlayIds[playerId] = playId;

  return played;
}

export function drawCardForPlayer(game: GameState, playerId: string, count = 1): Card | Card[] {
  assertActiveGame(game);
  assertNoBlockingPenalty(game);
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new RangeError("Player does not belong to this game");
  const previousHandSize = player.hand.length;
  drawIntoHand(game.deck, player, count);
  const cards = player.hand.slice(previousHandSize);
  return count === 1 ? cards[0]! : cards;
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
