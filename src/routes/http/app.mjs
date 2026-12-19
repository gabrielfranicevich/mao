import Fastify from "fastify";
import { z } from "zod";
import { RoomService } from "../../services/rooms/room-service.ts";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, extname, resolve, sep } from "node:path";
import { readFile } from "node:fs/promises";
import { createGame } from "../../services/game/game.ts";
import { returnCard } from "../../services/cards/deck.ts";
import { drawCardForPlayer, playCard } from "../../services/game/actions.ts";
import { proposePenalty, votePenaltyProposal } from "../../services/penalties/penalties.ts";
import { proposeCardReturn, voteCardReturnProposal } from "../../services/mercy/mercy.ts";
import { finishGame } from "../../services/game/lifecycle.ts";
import { createRealtimeServer } from "../realtime/realtime.mjs";

const projectDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");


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
  }).strict(),
  deviceIdentityId: z.string().uuid().optional()
}).strict();
const roomJoinSchema = z.object({
  name: z.string().trim().min(1).max(64),
  deviceIdentityId: z.string().uuid().optional()
}).strict();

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
    default:
      throw new TypeError("Unknown game action");
  }
}

export async function createApp(options = {}) {
  const app = Fastify({ logger: false, bodyLimit: 65536 });
  const games = options.games ?? new Map();
  const queues = new Map();
  const directGamesEnabled = process.env.MAO_ENABLE_DIRECT_GAMES === "true" && process.env.NODE_ENV !== "production";
  const roomService = options.roomService ?? new RoomService();

  const io = createRealtimeServer(app.server, {
    roomService,
    actionSchema,
    executeAction,
    games,
    getGame: async (gameId) => games.get(gameId) ?? null,
    enqueue,
    finishGame
  });
  app.io = io;
  app.addHook("onClose", async () => {
    io.shutdown();
    io.engine.close();
  });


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

  app.get("/:code", async (request, reply) => {
    if (!/^[A-Fa-f0-9]{8}$/.test(request.params.code)) {
      return reply.code(404).send({ error: "Not found" });
    }
    return reply.type("text/html; charset=utf-8").send(
      await readFile(resolve(projectDirectory, "dist/index.html"), "utf8")
    );
  });

  app.get("/health", async () => ({ status: "ok", service: "mao" }));
  app.get("/api/health", async () => ({
    status: "ok",
    service: "mao",
    persistence: "memory"
  }));


  app.post("/api/rooms", async (request, reply) => {
    const parsed = roomCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid room setup" });
    }
    try {
      const created = await roomService.create(parsed.data);
      await io.broadcastWaitingRooms();
      return reply.code(201).send(guestSessionResponseSchema.parse(created));
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.get("/api/rooms", async () => ({ rooms: await roomService.listWaiting() }));

  app.post("/api/rooms/:code/join", async (request, reply) => {
    const parsed = roomJoinSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid player name" });
    }
    try {
      const room = await roomService.getByCode(request.params.code);
      if (!room) return reply.code(404).send({ error: "Room not found" });
      const joined = await enqueue(room.id, async () => {
        const currentRoom = await roomService.get(room.id);
        if (!currentRoom || currentRoom.code !== room.code) {
          throw new RangeError("Room not found");
        }
        return roomService.join(currentRoom.code, parsed.data.name, parsed.data.deviceIdentityId);
      });
      await io.broadcastRoomUpdate(joined.room.id);
      await io.broadcastWaitingRooms();
      return reply.code(200).send(guestSessionResponseSchema.parse(joined));
    } catch (error) {
      const status = error instanceof RangeError ? 404 : 409;
      return reply.code(status).send({ error: error.message });
    }
  });

  function removePlayerFromGame(game, playerId) {
    const index = game.players.findIndex((candidate) => candidate.id === playerId);
    if (index === -1) return;
    const [player] = game.players.splice(index, 1);
    for (const card of player.hand) returnCard(game.deck, card);

    for (const proposal of game.proposals) {
      if (proposal.status !== "pending") continue;
      const participantLeft = proposal.proposerId === playerId || proposal.targetPlayerId === playerId;
      if (!participantLeft) continue;
      proposal.status = "rejected";
      if (proposal.kind === "penalty" && proposal.reservedCard) {
        returnCard(game.deck, proposal.reservedCard);
      }
    }

  }

  app.post("/api/rooms/:id/leave", async (request, reply) => {
    const player = await roomService.authenticate(request.headers.authorization);
    if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
    try {
      const room = await roomService.get(request.params.id);
      if (!room || !(await roomService.isMember(room.id, player.id))) {
        return reply.code(404).send({ error: "Room not found" });
      }
      const result = await enqueue(room.id, async () => {
        const currentPlayer = await roomService.authenticate(request.headers.authorization);
        if (!currentPlayer || currentPlayer.id !== player.id ||
            !(await roomService.isMember(room.id, player.id))) {
          throw new Error("Guest session is no longer authorized for this room");
        }
        const gameId = await roomService.getGameId(room.id);
        const game = gameId ? games.get(gameId) : null;
        if (game) removePlayerFromGame(game, player.id);
        const leaveResult = await roomService.leave(room.id, player.id);
        if (!leaveResult.room && gameId) games.delete(gameId);
        return { ...leaveResult, gameId };
      });
      await io.disconnectPlayer(request.params.id, player.id);
      if (result.room) {
        await io.broadcastRoomUpdate(result.room.id);
        if (result.gameId) await io.broadcastGameState(result.room.id);
      }
      await io.broadcastWaitingRooms();
      return reply.code(200).send({ room: result.room });
    } catch (error) {
      return reply.code(409).send({ error: error.message });
    }
  });

  app.delete("/api/rooms/:id/players/:playerId", async (request, reply) => {
    const host = await roomService.authenticate(request.headers.authorization);
    if (!host) return reply.code(401).send({ error: "A valid guest session is required" });
    try {
      const result = await enqueue(request.params.id, async () => {
        const currentHost = await roomService.authenticate(request.headers.authorization);
        if (!currentHost || currentHost.id !== host.id ||
            !(await roomService.isMember(request.params.id, host.id))) {
          throw new Error("Guest session is no longer authorized for this room");
        }
        return roomService.kick(request.params.id, host.id, request.params.playerId);
      });
      await io.disconnectPlayer(request.params.id, request.params.playerId);
      await io.broadcastRoomUpdate(request.params.id);
      await io.broadcastWaitingRooms();
      return reply.code(200).send({ room: result.room });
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
    const game = gameId ? games.get(gameId) ?? null : null;
    if (room.status === "active" && !game) {
      return reply.code(410).send({ error: "Game no longer exists" });
    }
    return roomStateResponseSchema.parse({ room, game: game ? serializeGame(game, player.id) : null, player });
  });

  app.post("/api/rooms/:id/start", async (request, reply) => {
    const player = await roomService.authenticate(request.headers.authorization);
    if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
    const room = await roomService.get(request.params.id);
    if (!room) return reply.code(404).send({ error: "Room not found" });
    try {
      const started = await enqueue(room.id, async () => {
        const currentPlayer = await roomService.authenticate(request.headers.authorization);
        if (!currentPlayer || currentPlayer.id !== player.id ||
            !(await roomService.isMember(room.id, player.id))) {
          throw new Error("Guest session is no longer authorized for this room");
        }
        const activeRoom = await roomService.activate(room.id, player.id);
        const game = createGame({
          id: randomUUID(),
          players: activeRoom.players,
          config: activeRoom.config
        });
        games.set(game.id, game);
        await roomService.attachGame(room.id, game.id);
        return { room: activeRoom, game };
      });
      await io.broadcastRoomUpdate(room.id);
      await io.broadcastWaitingRooms();
      await io.broadcastGameState(room.id);
      return reply.code(201).send(roomStartResponseSchema.parse({
        room: started.room,
        game: serializeGame(started.game, player.id)
      }));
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
      return reply.code(201).send(serializeGame(game));
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.get("/api/games/:id", async (request, reply) => {
    const game = games.get(request.params.id);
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

    const game = games.get(request.params.id);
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
      return await enqueue(roomId ?? game.id, async () => {
        if (roomId) {
          const currentPlayer = await roomService.authenticate(request.headers.authorization);
          if (!currentPlayer || currentPlayer.id !== viewerId ||
              !(await roomService.isMember(roomId, viewerId))) {
            throw new Error("Guest session is no longer authorized for this room");
          }
          const actorId = parsed.data.playerId ?? parsed.data.proposerId ?? parsed.data.voterId;
          if (actorId !== currentPlayer.id) {
            throw new Error("Cannot act as another player");
          }
        }
        executeAction(game, parsed.data);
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

