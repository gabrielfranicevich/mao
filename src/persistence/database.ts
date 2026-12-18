import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { defaultRandomSource } from "../domain/random.ts";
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
  actor_id uuid,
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
  return {
    ...state,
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
  await pool.query(migration);
  const db = drizzle(pool, { schema });
  return { db, pool };
}

export async function persistGame(db, game) {
  await db.insert(games).values({
    id: game.id,
    status: game.status,
    state: serializeState(game),
    updatedAt: new Date()
  }).onConflictDoUpdate({
    target: games.id,
    set: {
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
