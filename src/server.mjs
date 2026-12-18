import Fastify from "fastify";
import { z } from "zod";
import { initializeDatabase, loadGame, loadGames, persistGame, updateGameTransaction } from "./persistence/database.ts";
import { RoomService } from "./server/room-service.ts";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, extname, resolve, sep } from "node:path";
import { readFile } from "node:fs/promises";
import { createGame } from "./domain/game.ts";
import { drawCardForPlayer, playCard } from "./domain/actions.ts";
import { proposePenalty, votePenaltyProposal } from "./domain/penalties.ts";
import { proposeCardReturn, voteCardReturnProposal } from "./domain/returns.ts";
import { finishGame } from "./domain/lifecycle.ts";
import { createRealtimeServer } from "./server/realtime.mjs";

const games = new Map();
const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = resolve(sourceDirectory, "..");


const cardSchema = z.object({
  suit: z.enum(["oros", "copas", "espadas", "bastos"]),
  value: z.number().int().min(1).max(12)
}).strict();

const playerSchema = z.object({
  id: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(64)
}).strict();

const gameSetupSchema = z.object({
  players: z.array(playerSchema).min(2),
  config: z.object({
    deckMode: z.enum(["random", "non-repeating"]),
    initialHandSize: z.number().int().min(0).max(1000).optional()
  }).strict()
}).strict();

const roomCreateSchema = z.object({
  name: z.string().trim().min(1).max(64),
  config: z.object({
    deckMode: z.enum(["random", "non-repeating"]),
    initialHandSize: z.number().int().min(0).max(1000).optional()
  }).strict()
}).strict();
const roomJoinSchema = z.object({ name: z.string().trim().min(1).max(64) }).strict();

const gameConfigResponseSchema = z.object({
  deckMode: z.enum(["random", "non-repeating"]),
  initialHandSize: z.number().int().nonnegative()
});

const proposalStatusSchema = z.enum(["pending", "accepted", "rejected", "applied"]);
const penaltyProposalResponseSchema = z.object({
  id: z.string().uuid(),
  kind: z.literal("penalty"),
  proposerId: z.string().min(1),
  targetPlayerId: z.string().min(1),
  count: z.number().int().positive(),
  recoverPlayedCard: z.boolean(),
  reservedCard: cardSchema.optional(),
  reservedPlayId: z.string().uuid().optional(),
  votes: z.record(z.boolean()),
  status: proposalStatusSchema
});
const cardReturnProposalResponseSchema = z.object({
  id: z.string().uuid(),
  kind: z.literal("card-return"),
  proposerId: z.string().min(1),
  targetPlayerId: z.string().min(1),
  percentage: z.number().positive().max(100),
  returnedCount: z.number().int().nonnegative().optional(),
  votes: z.record(z.boolean()),
  status: proposalStatusSchema
});
const gameResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["active", "finished"]),
  config: gameConfigResponseSchema,
  deckSize: z.number().int().nonnegative().nullable(),
  tableCard: cardSchema,
  tableHistory: z.array(z.object({ card: cardSchema, playerId: z.string().min(1).nullable(), playId: z.string().uuid().nullable() })),
  tableCardPlayerId: z.string().min(1).nullable(),
  players: z.array(z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    hand: z.array(cardSchema),
    handCount: z.number().int().nonnegative()
  })),
  proposals: z.array(z.discriminatedUnion("kind", [
    penaltyProposalResponseSchema,
    cardReturnProposalResponseSchema
  ]))
});
const roomResponseSchema = z.object({
  id: z.string().uuid(),
  code: z.string().regex(/^[A-F0-9]{8}$/),
  status: z.enum(["waiting", "active"]),
  config: z.object({
    deckMode: z.enum(["random", "non-repeating"]),
    initialHandSize: z.number().int().nonnegative().optional()
  }),
  hostPlayerId: z.string().uuid(),
  players: z.array(z.object({
    id: z.string().uuid(),
    name: z.string().min(1)
  }))
});
const guestSessionResponseSchema = z.object({
  room: roomResponseSchema,
  player: z.object({ id: z.string().uuid(), name: z.string().min(1) }),
  token: z.string().min(32)
});
const roomStateResponseSchema = z.object({
  room: roomResponseSchema,
  game: gameResponseSchema.nullable(),
  player: z.object({
    id: z.string().uuid(),
    roomId: z.string().uuid(),
    name: z.string().min(1)
  })
});
const roomStartResponseSchema = z.object({
  room: roomResponseSchema,
  game: gameResponseSchema
});

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("draw-card"), playerId: z.string().min(1), count: z.number().int().min(0).max(1000).optional() }).strict(),
  z.object({ type: z.literal("play-card"), playerId: z.string().min(1), card: cardSchema }).strict(),
  z.object({ type: z.literal("propose-penalty"), proposerId: z.string().min(1), targetPlayerId: z.string().min(1), count: z.number().int().positive(), recoverPlayedCard: z.boolean().optional() }).strict(),
  z.object({ type: z.literal("vote-penalty"), proposalId: z.string().min(1), voterId: z.string().min(1), approve: z.boolean() }).strict(),
  z.object({ type: z.literal("propose-card-return"), proposerId: z.string().min(1), targetPlayerId: z.string().min(1), percentage: z.number().positive().max(100) }).strict(),
  z.object({ type: z.literal("vote-card-return"), proposalId: z.string().min(1), voterId: z.string().min(1), approve: z.boolean() }).strict(),
  z.object({ type: z.literal("finish"), playerId: z.string().min(1) }).strict()
]);

function serializeGame(game, viewerId = null) {
  return gameResponseSchema.parse({
    id: game.id,
    status: game.status,
    config: game.config,
    deckSize: game.deck.mode === "random" ? null : game.deck.available.length,
    tableCard: game.tableCard,
    tableHistory: game.tableHistory,
    tableCardPlayerId: game.tableCardPlayerId,
    players: game.players.map((player) => ({
      id: player.id,
      name: player.name,
      hand: viewerId === null || player.id === viewerId ? player.hand : [],
      handCount: player.hand.length
    })),
    proposals: game.proposals
  });
}

function executeAction(game, body) {
  switch (body.type) {
    case "draw-card":
      drawCardForPlayer(game, body.playerId, body.count);
      break;
    case "play-card":
      playCard(game, body.playerId, body.card);
      break;
    case "propose-penalty":
      proposePenalty(game, body.proposerId, body.targetPlayerId, body.count, body.recoverPlayedCard);
      break;
    case "vote-penalty":
      votePenaltyProposal(game, body.proposalId, body.voterId, body.approve);
      break;
    case "propose-card-return":
      proposeCardReturn(game, body.proposerId, body.targetPlayerId, body.percentage);
      break;
    case "vote-card-return":
      voteCardReturnProposal(game, body.proposalId, body.voterId, body.approve);
      break;
    case "finish":
      finishGame(game, body.playerId);
      break;
    default:
      throw new TypeError("Unknown game action");
  }
}

export async function createApp(options = {}) {
  const app = Fastify({ logger: false, bodyLimit: 65536 });
  const games = new Map();
  const queues = new Map();
  const directGamesEnabled = process.env.MAO_ENABLE_DIRECT_GAMES === "true" && process.env.NODE_ENV !== "production";
  const database = options.database ?? (process.env.DATABASE_URL
    ? await initializeDatabase(process.env.DATABASE_URL)
    : null);

  const roomService = new RoomService(database);

  const io = createRealtimeServer(app.server, {
    roomService,
    actionSchema,
    executeAction,
    database,
    games,
    getGame: async (gameId) => database
      ? loadGame(database.pool, gameId)
      : games.get(gameId) ?? null,
    updateGameTransaction,
    enqueue
  });
  app.io = io;
  app.addHook("onClose", async () => {
    io.disconnectSockets(true);
    io.engine.close();
  });

  if (database) {
    for (const game of await loadGames(database.db)) games.set(game.id, game);
    app.addHook("onClose", async () => database.pool.end());
  }

  function enqueue(gameId, operation) {
    const previous = queues.get(gameId) ?? Promise.resolve();
    const current = previous.then(operation, operation);
    const tracked = current.catch(() => {});
    queues.set(gameId, tracked);
    return current.finally(() => {
      if (queues.get(gameId) === tracked) queues.delete(gameId);
    });
  }

  app.get("/", async (_request, reply) => reply.type("text/html; charset=utf-8").send(await readFile(resolve(projectDirectory, "dist/index.html"), "utf8")));
  app.get("/main.ts", async (_request, reply) => reply.type("text/javascript; charset=utf-8").send(await readFile(resolve(sourceDirectory, "main.ts"), "utf8")));
  app.get("/components/dom.ts", async (_request, reply) => reply.type("text/javascript; charset=utf-8").send(await readFile(resolve(sourceDirectory, "components/dom.ts"), "utf8")));
  app.get("/components/player-select.ts", async (_request, reply) => reply.type("text/javascript; charset=utf-8").send(await readFile(resolve(sourceDirectory, "components/player-select.ts"), "utf8")));
  app.get("/data/cards.ts", async (_request, reply) => reply.type("text/javascript; charset=utf-8").send(await readFile(resolve(sourceDirectory, "data/cards.ts"), "utf8")));
  app.get("/hooks/useSession.ts", async (_request, reply) => reply.type("text/javascript; charset=utf-8").send(await readFile(resolve(sourceDirectory, "hooks/useSession.ts"), "utf8")));
  app.get("/utils/api.ts", async (_request, reply) => reply.type("text/javascript; charset=utf-8").send(await readFile(resolve(sourceDirectory, "utils/api.ts"), "utf8")));

  app.get("/health", async () => ({ status: "ok", service: "mao" }));
  app.get("/api/health", async () => ({
    status: "ok",
    service: "mao",
    persistence: database ? "postgres" : "memory"
  }));


  app.post("/api/rooms", async (request, reply) => {
    const parsed = roomCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid room setup" });
    }
    try {
      const created = await roomService.create(parsed.data);
      return reply.code(201).send(guestSessionResponseSchema.parse(created));
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.post("/api/rooms/:code/join", async (request, reply) => {
    const parsed = roomJoinSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid player name" });
    }
    try {
      const joined = await roomService.join(request.params.code, parsed.data.name);
      await io.broadcastRoomUpdate(joined.room.id);
      return reply.code(200).send(guestSessionResponseSchema.parse(joined));
    } catch (error) {
      const status = error instanceof RangeError ? 404 : 409;
      return reply.code(status).send({ error: error.message });
    }
  });

  app.get("/api/rooms/:id", async (request, reply) => {
    const player = await roomService.authenticate(request.headers.authorization);
    if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
    const room = await roomService.get(request.params.id);
    if (!room) return reply.code(404).send({ error: "Room not found" });
    if (!(await roomService.isMember(room.id, player.id))) {
      return reply.code(403).send({ error: "Player does not belong to this room" });
    }
    const gameId = await roomService.getGameId(room.id);
    const game = gameId ? (database ? await loadGame(database.pool, gameId) : games.get(gameId)) : null;
    if (game) games.set(game.id, game);
    return roomStateResponseSchema.parse({ room, game: game ? serializeGame(game, player.id) : null, player });
  });

  app.post("/api/rooms/:id/start", async (request, reply) => {
    const player = await roomService.authenticate(request.headers.authorization);
    if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
    const room = await roomService.get(request.params.id);
    if (!room) return reply.code(404).send({ error: "Room not found" });
    try {
      const activeRoom = await roomService.activate(room.id, player.id);
      const game = createGame({
        id: randomUUID(),
        players: activeRoom.players,
        config: activeRoom.config
      });
      games.set(game.id, game);
      if (database) await persistGame(database.db, game, room.id);
      else await roomService.attachGame(room.id, game.id);
      await io.broadcastRoomUpdate(room.id);
      await io.broadcastGameState(room.id);
      return reply.code(201).send(roomStartResponseSchema.parse({ room: activeRoom, game: serializeGame(game, player.id) }));
    } catch (error) {
      return reply.code(409).send({ error: error.message });
    }
  });

  app.post("/api/games", async (request, reply) => {
    if (!directGamesEnabled) return reply.code(404).send({ error: "Direct game creation is disabled" });
    const parsed = gameSetupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid game setup" });
    }

    try {
      const game = createGame({
        id: randomUUID(),
        players: parsed.data.players,
        config: parsed.data.config
      });
      games.set(game.id, game);
      if (database) await persistGame(database.db, game);
      return reply.code(201).send(serializeGame(game));
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.get("/api/games/:id", async (request, reply) => {
    let game = games.get(request.params.id);
    if (database) game = await loadGame(database.pool, request.params.id);
    if (!game) return reply.code(404).send({ error: "Game not found" });
    games.set(game.id, game);
    const roomId = await roomService.findRoomForGame(game.id);
    if (!roomId && !directGamesEnabled) return reply.code(404).send({ error: "Game not found" });
    let viewerId = null;
    if (roomId) {
      const player = await roomService.authenticate(request.headers.authorization);
      if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
      if (!(await roomService.isMember(roomId, player.id))) {
        return reply.code(403).send({ error: "Player does not belong to this room" });
      }
      viewerId = player.id;
    }
    return serializeGame(game, viewerId);
  });

  app.post("/api/games/:id/actions", async (request, reply) => {
    const parsed = actionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid game action" });
    }

    let game = games.get(request.params.id);
    if (database) game = await loadGame(database.pool, request.params.id);
    if (!game) return reply.code(404).send({ error: "Game not found" });
    games.set(game.id, game);
    const roomId = await roomService.findRoomForGame(game.id);
    if (!roomId && process.env.NODE_ENV === "production") return reply.code(404).send({ error: "Game not found" });
    let viewerId = null;
    if (roomId) {
      const player = await roomService.authenticate(request.headers.authorization);
      if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
      if (!(await roomService.isMember(roomId, player.id))) {
        return reply.code(403).send({ error: "Player does not belong to this room" });
      }
      const actorId = parsed.data.playerId ?? parsed.data.proposerId ?? parsed.data.voterId;
      if (actorId !== player.id) return reply.code(403).send({ error: "Cannot act as another player" });
      viewerId = player.id;
    }

    try {
      return await enqueue(game.id, async () => {
        if (database) {
          game = await updateGameTransaction(database.pool, game.id, (current) => {
            executeAction(current, parsed.data);
          }, parsed.data);
          games.set(game.id, game);
        } else {
          executeAction(game, parsed.data);
        }
        if (roomId) await io.broadcastGameState(roomId);
        return serializeGame(game, viewerId);
      });
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.get("/*", async (request, reply) => {
    const webRoot = resolve(projectDirectory, "dist");
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const filePath = resolve(webRoot, "." + pathname);
    if (!filePath.startsWith(webRoot + sep)) return reply.code(404).send({ error: "Not found" });
    try {
      const content = await readFile(filePath);
      const contentTypes = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".ico": "image/x-icon"
      };
      return reply.type(contentTypes[extname(filePath)] ?? "application/octet-stream").send(content);
    } catch {
      return reply.code(404).send({ error: "Not found" });
    }
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: "Not found" }));
  app.setErrorHandler((error, _request, reply) => {
    const status = error.statusCode === 413 ? 413 : 500;
    reply.code(status).send({ error: status === 413 ? "Request body is too large" : "Internal server error" });
  });

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number.parseInt(process.env.PORT ?? "10000", 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be a valid TCP port");
  }

  const server = await createApp();
  await server.listen({ port, host: "0.0.0.0" });
  process.stdout.write(`Mao listening on 0.0.0.0:${port}\\n`);
}
