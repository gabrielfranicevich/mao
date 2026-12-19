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

  async create({ name, config }) {
    const roomId = randomUUID();
    const playerId = randomUUID();
    const token = createToken();
    const code = createCode();
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    const room = {
      id: roomId,
      code,
      status: "waiting",
      config,
      hostPlayerId: playerId,
      players: [{ id: playerId, name }]
    };

    this.rooms.set(roomId, room);
    this.players.set(playerId, { roomId, id: playerId, name });
    this.sessions.set(hashToken(token), { playerId, expiresAt });

    return { room, player: room.players[0], token };
  }

  async join(code, name) {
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
    this.players.set(player.id, { roomId: room.id, ...player });
    this.sessions.set(hashToken(token), { playerId: player.id, expiresAt });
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

  async activate(roomId, playerId) {
    const room = await this.get(roomId);
    if (!room) throw new RangeError("Room not found");
    if (room.hostPlayerId !== playerId) throw new Error("Only the room host can start the game");
    if (room.status !== "waiting") throw new Error("Room has already started");
    if (room.players.length < 2) throw new Error("At least two players are required");
    room.status = "active";
    return room;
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
