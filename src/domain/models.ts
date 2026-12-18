import type { Card } from "./cards.ts";

export type DeckMode = "random" | "non-repeating";

export interface Player {
  readonly id: string;
  readonly name: string;
  hand: Card[];
}

export interface PlayerIdentity {
  readonly id: string;
  readonly name: string;
}

export function createPlayer(identity: PlayerIdentity): Player {
  const id = identity.id.trim();
  const name = identity.name.trim();

  if (!id) throw new TypeError("Player id cannot be empty");
  if (!name) throw new TypeError("Player name cannot be empty");

  return { id, name, hand: [] };
}
