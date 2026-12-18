import {
  bigserial,
  jsonb,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar
} from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  id: uuid("id").primaryKey(),
  code: varchar("code", { length: 8 }).notNull().unique(),
  status: varchar("status", { length: 16 }).notNull(),
  config: jsonb("config").notNull(),
  hostPlayerId: uuid("host_player_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const players = pgTable("players", {
  id: uuid("id").primaryKey(),
  roomId: uuid("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 64 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [unique().on(table.roomId, table.name)]);

export const playerSessions = pgTable("player_sessions", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  playerId: uuid("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

export const games = pgTable("games", {
  id: uuid("id").primaryKey(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "cascade" }).unique(),
  status: varchar("status", { length: 16 }).notNull(),
  state: jsonb("state").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const gameEvents = pgTable("game_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 64 }).notNull(),
  actorId: varchar("actor_id", { length: 128 }),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
