import { Server } from "socket.io";

function actorIdFor(action) {
  return action.playerId ?? action.proposerId ?? action.voterId ?? null;
}

function publicGameState(game) {
  return {
    id: game.id,
    status: game.status,
    config: game.config,
    deckSize: game.deck.mode === "random" ? null : game.deck.available.length,
    tableCard: game.tableCard,
    tableHistory: game.tableHistory,
    tableCardPlayerId: game.tableCardPlayerId,
    players: game.players.map(({ id, name, hand }) => ({
      id,
      name,
      handCount: hand.length
    })),
    proposals: game.proposals
  };
}

function privatePlayerState(game, playerId) {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new Error("Player does not belong to this game");
  return { playerId, hand: player.hand };
}

export function createRealtimeServer(server, dependencies) {
  const io = new Server(server, {
    serveClient: true,
    maxHttpBufferSize: 65536,
    pingInterval: 25000,
    pingTimeout: 20000
  });
  const { roomService } = dependencies;
  const connections = new Map();
  let shuttingDown = false;

  io.shutdown = () => {
    shuttingDown = true;
    io.disconnectSockets(true);
  };

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const roomId = socket.handshake.auth?.roomId;
      if (typeof token !== "string" || typeof roomId !== "string") {
        return next(new Error("A guest session and room are required"));
      }
      const player = await roomService.authenticate(`Bearer ${token}`);
      if (!player) return next(new Error("Invalid or expired guest session"));
      if (!(await roomService.isMember(roomId, player.id))) {
        return next(new Error("Player does not belong to this room"));
      }
      socket.data.player = player;
      socket.data.roomId = roomId;
      next();
    } catch {
      next(new Error("Socket authentication failed"));
    }
  });

  async function emitPresence(roomId) {
    const room = await roomService.get(roomId);
    if (!room) return;
    const roomConnections = connections.get(roomId) ?? new Map();
    io.to(roomId).emit("room:presence", {
      roomId,
      players: room.players.map((player) => ({
        id: player.id,
        name: player.name,
        connected: (roomConnections.get(player.id) ?? 0) > 0
      }))
    });
  }

  async function loadRoomGame(roomId) {
    const gameId = await roomService.getGameId(roomId);
    if (!gameId) return null;
    return dependencies.getGame(gameId);
  }

  async function emitGameState(roomId) {
    const game = await loadRoomGame(roomId);
    if (!game) return;
    const sockets = await io.in(roomId).fetchSockets();
    const publicState = publicGameState(game);
    for (const socket of sockets) {
      socket.emit("game:state", {
        public: publicState,
        private: privatePlayerState(game, socket.data.player.id)
      });
    }
  }

  async function emitRoomSnapshot(socket) {
    const room = await roomService.get(socket.data.roomId);
    if (!room) throw new Error("Room not found");
    socket.emit("room:state", room);
    await emitPresence(socket.data.roomId);
    const game = await loadRoomGame(socket.data.roomId);
    if (game) {
      socket.emit("game:state", {
        public: publicGameState(game),
        private: privatePlayerState(game, socket.data.player.id)
      });
    }
  }

  io.broadcastRoomUpdate = async (roomId) => {
    const room = await roomService.get(roomId);
    if (!room) return;
    io.to(roomId).emit("room:state", room);
    await emitPresence(roomId);
  };
  io.broadcastGameState = emitGameState;

  io.on("connection", async (socket) => {
    const { roomId, player } = socket.data;
    socket.join(roomId);
    const roomConnections = connections.get(roomId) ?? new Map();
    roomConnections.set(player.id, (roomConnections.get(player.id) ?? 0) + 1);
    connections.set(roomId, roomConnections);

    await emitRoomSnapshot(socket);

    socket.on("game:action", async (payload, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      const parsed = dependencies.actionSchema.safeParse(payload);
      if (!parsed.success) {
        respond({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid game action" });
        return;
      }
      if (actorIdFor(parsed.data) !== player.id) {
        respond({ ok: false, error: "Cannot act as another player" });
        return;
      }

      try {
        const game = await loadRoomGame(roomId);
        if (!game) throw new Error("Game has not started");
        await dependencies.enqueue(game.id, async () => {
          let updated = game;
          if (dependencies.database) {
            updated = await dependencies.updateGameTransaction(
              dependencies.database.pool,
              game.id,
              (current) => dependencies.executeAction(current, parsed.data),
              parsed.data
            );
          } else {
            dependencies.executeAction(updated, parsed.data);
          }
          dependencies.games.set(updated.id, updated);
        });
        respond({ ok: true });
        await emitGameState(roomId);
      } catch (error) {
        respond({ ok: false, error: error.message });
      }
    });

    socket.on("disconnect", async () => {
      const currentConnections = connections.get(roomId);
      if (currentConnections) {
        const count = (currentConnections.get(player.id) ?? 1) - 1;
        if (count > 0) currentConnections.set(player.id, count);
        else currentConnections.delete(player.id);
        if (currentConnections.size === 0) connections.delete(roomId);
      }
      if (shuttingDown) return;
      try {
        await emitPresence(roomId);
      } catch (error) {
        if (!shuttingDown) throw error;
      }
    });
  });

  return io;
}
