import { createHash, randomBytes, randomUUID } from "node:crypto";

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function createToken() {
  return randomBytes(32).toString("base64url");
}

function createCode() {
  return randomBytes(4).toString("hex").toUpperCase();
}

export class RoomService {
  constructor() {
    this.rooms = new Map();
    this.players = new Map();
    this.sessions = new Map();
  }

  async create({ name, config, deviceIdentityId }) {
    const roomId = randomUUID();
    const playerId = randomUUID();
    const token = createToken();
    let code = createCode();

    while ([...this.rooms.values()].some((room) => room.code === code)) {
      code = createCode();
    }

    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    const room = {
      id: roomId,
      code,
      status: "waiting",
      config: { initialHandSize: 5, ...config },
      hostPlayerId: playerId,
      players: [{ id: playerId, name }]
    };

    this.rooms.set(roomId, room);
    this.players.set(playerId, { roomId, id: playerId, name, deviceIdentityId: deviceIdentityId ?? null });
    this.sessions.set(hashToken(token), { playerId, expiresAt, deviceIdentityId: deviceIdentityId ?? null });

    return { room, player: room.players[0], token };
  }

  async join(code, name, deviceIdentityId) {
    const room = [...this.rooms.values()].find((candidate) => candidate.code === code.toUpperCase());
    if (!room) throw new RangeError("Room not found");
    if (room.status !== "waiting") throw new Error("Room has already started");
    if (room.players.some((player) => player.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("That player name is already in use");
    }
    const player = { id: randomUUID(), name };
    const token = createToken();
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    room.players.push(player);
    this.players.set(player.id, { roomId: room.id, ...player, deviceIdentityId: deviceIdentityId ?? null });
    this.sessions.set(hashToken(token), { playerId: player.id, expiresAt, deviceIdentityId: deviceIdentityId ?? null });
    return { room, player, token };
  }

  async authenticate(header) {
    const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) return null;
    const session = this.sessions.get(hashToken(token));
    if (!session || session.expiresAt.getTime() <= Date.now()) return null;
    return this.players.get(session.playerId) ?? null;
  }

  async get(roomId) {
    return this.rooms.get(roomId) ?? null;
  }

  async getByCode(code) {
    const normalizedCode = code.toUpperCase();
    return [...this.rooms.values()].find((room) => room.code === normalizedCode) ?? null;
  }

  async listWaiting() {
    return [...this.rooms.values()]
      .filter((room) => room.status === "waiting")
      .map((room) => ({
        id: room.id,
        code: room.code,
        players: room.players.map(({ id, name }) => ({ id, name })),
        playerCount: room.players.length,
        config: room.config
      }));
  }

  async activate(roomId, playerId) {
    const room = await this.get(roomId);
    if (!room) throw new RangeError("Room not found");
    if (room.hostPlayerId !== playerId) throw new Error("Only the room host can start the game");
    if (room.status !== "waiting") throw new Error("Room has already started");
    if (room.players.length < 2) throw new Error("At least two players are required");
    room.status = "active";
    return room;
  }

  async leave(roomId, playerId) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RangeError("Room not found");
    const index = room.players.findIndex((player) => player.id === playerId);
    if (index === -1) throw new RangeError("Player does not belong to this room");

    const [player] = room.players.splice(index, 1);
    this.players.delete(playerId);
    for (const [tokenHash, session] of this.sessions) {
      if (session.playerId === playerId) this.sessions.delete(tokenHash);
    }

    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      return { room: null, player };
    }

    if (room.hostPlayerId === playerId) {
      room.hostPlayerId = room.players[0].id;
    }

    return { room, player };
  }

  async kick(roomId, hostPlayerId, targetPlayerId) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RangeError("Room not found");
    if (room.hostPlayerId !== hostPlayerId) throw new Error("Only the room host can remove players");
    if (room.status !== "waiting") throw new Error("Players cannot be removed after the game starts");
    if (targetPlayerId === hostPlayerId) throw new Error("The host cannot remove themselves");
    return this.leave(roomId, targetPlayerId);
  }

  async getGameId(roomId) {
    return this.rooms.get(roomId)?.gameId ?? null;
  }

  async findRoomForGame(gameId) {
    for (const room of this.rooms.values()) {
      if (room.gameId === gameId) return room.id;
    }
    return null;
  }

  async attachGame(roomId, gameId) {
    const room = this.rooms.get(roomId);
    if (room) room.gameId = gameId;
  }

  async isMember(roomId, playerId) {
    return this.players.get(playerId)?.roomId === roomId;
  }
}
