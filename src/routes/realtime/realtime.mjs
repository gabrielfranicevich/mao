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
  const lobby = io.of("/lobby");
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
      const room = await roomService.get(roomId);
      if (!room) return next(new Error("Room not found"));
      if (room.status === "active") {
        const gameId = await roomService.getGameId(roomId);
        if (!gameId || !(await dependencies.getGame(gameId))) {
          return next(new Error("Game no longer exists"));
        }
      }
      socket.data.player = player;
      socket.data.token = token;
      socket.data.roomId = roomId;
      next();
    } catch {
      next(new Error("Socket authentication failed"));
    }
  });

  async function emitWaitingRooms(socket = null) {
    const rooms = await roomService.listWaiting();
    if (socket) socket.emit("waiting-rooms:state", rooms);
    else lobby.emit("waiting-rooms:state", rooms);
  }

  lobby.on("connection", (socket) => {
    emitWaitingRooms(socket).catch(() => socket.disconnect(true));
  });

  async function emitPresence(roomId) {
    const room = await roomService.get(roomId);
    if (!room) return;
    const sockets = await io.in(roomId).fetchSockets();
    const connectedPlayers = new Set(sockets.map((socket) => socket.data.player?.id).filter(Boolean));
    io.to(roomId).emit("room:presence", {
      roomId,
      players: room.players.map((player) => ({
        id: player.id,
        name: player.name,
        connected: connectedPlayers.has(player.id)
      }))
    });
  }

  async function loadRoomGame(roomId) {
    const gameId = await roomService.getGameId(roomId);
    if (!gameId) return null;
    return dependencies.getGame(gameId);
  }

  async function emitGameState(roomId) {
    const [room, game] = await Promise.all([
      roomService.get(roomId),
      loadRoomGame(roomId)
    ]);
    if (!room || !game) return;
    const publicState = publicGameState(game);
    for (const player of room.players) {
      io.to(player.id).emit("game:state", {
        public: publicState,
        private: privatePlayerState(game, player.id)
      });
    }
  }

  async function finishIfNoConnectedPlayers(roomId) {
    const sockets = await io.in(roomId).fetchSockets();
    if (sockets.length > 0) return;

    const game = await loadRoomGame(roomId);
    if (!game || game.status !== "active") return;

    await dependencies.enqueue(roomId, async () => {
      const connectedSockets = await io.in(roomId).fetchSockets();
      if (connectedSockets.length > 0 || game.status !== "active") return;
      dependencies.finishGame(game);
      dependencies.games.set(game.id, game);
    });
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

  io.broadcastWaitingRooms = emitWaitingRooms;
  io.broadcastRoomUpdate = async (roomId) => {
    const room = await roomService.get(roomId);
    if (!room) return;
    io.to(roomId).emit("room:state", room);
    await emitPresence(roomId);
  };
  io.broadcastGameState = emitGameState;
  io.disconnectPlayer = async (roomId, playerId) => {
    const sockets = await io.in(roomId).fetchSockets();
    for (const socket of sockets) {
      if (socket.data.player.id === playerId) socket.disconnect(true);
    }
  };

  io.on("connection", (socket) => {
    const { roomId, player } = socket.data;
    Promise.resolve(socket.join([roomId, player.id])).then(async () => {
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
          await dependencies.enqueue(roomId, async () => {
            const currentPlayer = await roomService.authenticate("Bearer " + socket.data.token);
            if (!currentPlayer || currentPlayer.id !== player.id ||
                !(await roomService.isMember(roomId, player.id))) {
              throw new Error("Guest session is no longer authorized for this room");
            }
            if (actorIdFor(parsed.data) !== currentPlayer.id) {
              throw new Error("Cannot act as another player");
            }
            const game = await loadRoomGame(roomId);
            if (!game) throw new Error("Game has not started");
            if (game.status !== "active") throw new Error("Game is not active");
            dependencies.executeAction(game, parsed.data);
            dependencies.games.set(game.id, game);
          });
          await emitGameState(roomId);
          respond({ ok: true });
        } catch (error) {
          respond({ ok: false, error: error.message });
        }
      });

      socket.on("disconnect", () => {
        if (shuttingDown) return;
        emitPresence(roomId).catch(() => {});
        finishIfNoConnectedPlayers(roomId).catch(() => {});
      });

      try {
        await emitRoomSnapshot(socket);
      } catch {
        socket.disconnect(true);
      }
    }).catch(() => socket.disconnect(true));
  });

  return io;
}
