import type { Card } from "../cards/cards.ts";
import { createDeck, drawCard, returnCard, type Deck } from "../cards/deck.ts";
import { drawIntoHand } from "../cards/hands.ts";
import { createPlayer, type Player, type PlayerIdentity, type DeckMode } from "./models.ts";
import { defaultRandomSource, type RandomSource } from "../cards/random.ts";

export const DEFAULT_INITIAL_HAND_SIZE = 5;
export const MIN_PLAYER_COUNT = 2;

export interface GameConfig {
  readonly deckMode: DeckMode;
  readonly initialHandSize?: number;
}

export interface GameSetup {
  readonly id: string;
  readonly players: readonly PlayerIdentity[];
  readonly config: GameConfig;
  readonly random?: RandomSource;
}

export interface GameState {
  readonly id: string;
  readonly players: Player[];
  readonly deck: Deck;
  tableCard: Card;
  tableHistory: { card: Card; playerId: string | null; playId: string | null }[];
  tableCardPlayerId: string | null;
  lastPlayedPlayIds: Record<string, string>;
  readonly config: {
    readonly deckMode: DeckMode;
    readonly initialHandSize: number;
  };
  status: "active" | "finished";
  lastPlayedCards: Record<string, Card>;
  proposals: GameProposal[];
}

export interface PenaltyProposal {
  readonly id: string;
  readonly kind: "penalty";
  readonly proposerId: string;
  readonly targetPlayerId: string;
  readonly count: number;
  readonly recoverPlayedCard: boolean;
  readonly reservedCard?: Card;
  readonly reservedPlayId?: string;
  votes: Record<string, boolean>;
  status: "pending" | "accepted" | "rejected" | "applied";
}

export interface CardReturnProposal {
  readonly id: string;
  readonly kind: "card-return";
  readonly proposerId: string;
  readonly targetPlayerId: string;
  readonly percentage: number;
  returnedCount?: number;
  votes: Record<string, boolean>;
  status: "pending" | "accepted" | "rejected" | "applied";
}

export type GameProposal = PenaltyProposal | CardReturnProposal;

export function createGame(setup: GameSetup): GameState {
  const id = setup.id.trim();

  if (!id) {
    throw new TypeError("Game id cannot be empty");
  }

  if (setup.players.length < MIN_PLAYER_COUNT) {
    throw new RangeError(`A game requires at least ${MIN_PLAYER_COUNT} players`);
  }

  const playerIds = new Set<string>();
  const players = setup.players.map((identity) => {
    const player = createPlayer(identity);

    if (playerIds.has(player.id)) {
      throw new TypeError("Player ids must be unique within a game");
    }

    playerIds.add(player.id);
    return player;
  });

  const initialHandSize = setup.config.initialHandSize ?? DEFAULT_INITIAL_HAND_SIZE;

  if (!Number.isInteger(initialHandSize) || initialHandSize < 0) {
    throw new RangeError("Initial hand size must be a non-negative integer");
  }

  const deckMode = setup.config.deckMode;
  const deck = createDeck(deckMode, setup.random ?? defaultRandomSource);
  const tableCard = drawCard(deck);
  returnCard(deck, tableCard);

  for (const player of players) {
    drawIntoHand(deck, player, initialHandSize);
  }

  return {
    id,
    players,
    deck,
    tableCard,
    tableHistory: [{ card: tableCard, playerId: null, playId: null }],
    tableCardPlayerId: null,
    lastPlayedPlayIds: {},
    config: {
      deckMode,
      initialHandSize
    },
    status: "active",
    lastPlayedCards: {},
    proposals: []
  };
}

export function playerHand(game: GameState, playerId: string): readonly Card[] {
  const player = game.players.find((candidate) => candidate.id === playerId);

  if (!player) {
    throw new RangeError("Player does not belong to this game");
  }

  return player.hand;
}
