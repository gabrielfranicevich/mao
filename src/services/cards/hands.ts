import type { Card } from "./cards.ts";
import { drawCard, returnCard, type Deck } from "./deck.ts";
import type { Player } from "../game/models.ts";

export function drawHand(deck: Deck, size: number): Card[] {
  if (!Number.isInteger(size) || size < 0) {
    throw new RangeError("Hand size must be a non-negative integer");
  }

  return Array.from({ length: size }, () => drawCard(deck));
}

export function drawIntoHand(deck: Deck, player: Player, count = 1): void {
  player.hand.push(...drawHand(deck, count));
}

export function removeFromHand(player: Player, card: Card): Card {
  const index = player.hand.findIndex(
    (held) => held.suit === card.suit && held.value === card.value
  );

  if (index === -1) {
    throw new RangeError("Player does not hold that card");
  }

  return player.hand.splice(index, 1)[0]!;
}

export function returnHandCard(deck: Deck, player: Player, card: Card): void {
  returnCard(deck, removeFromHand(player, card));
}
