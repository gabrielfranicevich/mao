import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { defaultRandomSource } from "../services/cards/random.ts";
import * as schema from "./schema.ts";
import { games } from "./schema.ts";

const migration = `
CREATE TABLE IF NOT EXISTS rooms (
  id uuid PRIMARY KEY,
  code varchar(8) NOT NULL UNIQUE,
  status varchar(16) NOT NULL,
  config jsonb NOT NULL,
  host_player_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(room_id, name)
);
CREATE TABLE IF NOT EXISTS player_sessions (
  token_hash varchar(64) PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS games (
  id uuid PRIMARY KEY,
  room_id uuid UNIQUE REFERENCES rooms(id) ON DELETE CASCADE,
  status varchar(16) NOT NULL,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS game_events (
  id bigserial PRIMARY KEY,
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  type varchar(64) NOT NULL,
  actor_id varchar(128),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

function serializeState(game) {
  return {
    ...game,
    deck: game.deck.mode === "random"
      ? { mode: "random" }
      : {
          mode: "non-repeating",
          available: game.deck.available,
          packsCreated: game.deck.packsCreated
        }
  };
}

function hydrateState(state) {
  const tableHistory = state.tableHistory?.map((entry) =>
    entry.card ? { playId: null, ...entry } : { card: entry, playerId: null, playId: null }
  ) ?? [{ card: state.tableCard, playerId: null, playId: null }];
  const top = tableHistory[tableHistory.length - 1];
  return {
    ...state,
    tableHistory,
    tableCard: top?.card ?? state.tableCard,
    tableCardPlayerId: state.tableCardPlayerId ?? top?.playerId ?? null,
    lastPlayedPlayIds: state.lastPlayedPlayIds ?? {},
    deck: {
      ...state.deck,
      random: defaultRandomSource
    }
  };
}

export async function initializeDatabase(connectionString) {
  const pool = new Pool({
    connectionString,
    max: 10,
    ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }
  });
  const migrationClient = await pool.connect();
  let migrationLocked = false;
  try {
    await migrationClient.query("SELECT pg_advisory_lock(1380012868, 1)");
    migrationLocked = true;
    await migrationClient.query(migration);
  } finally {
    try {
      if (migrationLocked) await migrationClient.query("SELECT pg_advisory_unlock(1380012868, 1)");
    } finally {
      migrationClient.release();
    }
  }
  const db = drizzle(pool, { schema });
  return { db, pool };
}

export async function persistGame(db, game, roomId = null) {
  await db.insert(games).values({
    id: game.id,
    ...(roomId ? { roomId } : {}),
    status: game.status,
    state: serializeState(game),
    updatedAt: new Date()
  }).onConflictDoUpdate({
    target: games.id,
    set: {
      ...(roomId ? { roomId } : {}),
      status: game.status,
      state: serializeState(game),
      updatedAt: new Date()
    }
  });
}

export async function loadGames(db) {
  const rows = await db.select({ state: games.state }).from(games);
  return rows.map(({ state }) => hydrateState(state));
}

export async function loadGame(pool, gameId) {
  const result = await pool.query("SELECT state FROM games WHERE id = $1", [gameId]);
  return result.rows[0] ? hydrateState(result.rows[0].state) : null;
}

export async function updateGameTransaction(pool, gameId, operation, event) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT state FROM games WHERE id = $1 FOR UPDATE",
      [gameId]
    );
    if (!result.rows[0]) throw new RangeError("Game not found");
    const game = hydrateState(result.rows[0].state);
    operation(game);
    await client.query(
      "UPDATE games SET status = $2, state = $3::jsonb, updated_at = now() WHERE id = $1",
      [gameId, game.status, JSON.stringify(serializeState(game))]
    );
    await client.query(
      "INSERT INTO game_events (game_id, type, actor_id, payload) VALUES ($1, $2, $3, $4::jsonb)",
      [gameId, event.type, event.playerId ?? event.proposerId ?? event.voterId ?? null, JSON.stringify(event)]
    );
    await client.query("COMMIT");
    return game;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
