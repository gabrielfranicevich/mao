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
  constructor(database = null) {
    this.database = database;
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

    if (this.database) {
      const client = await this.database.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          "INSERT INTO rooms (id, code, status, config, host_player_id) VALUES ($1, $2, $3, $4::jsonb, $5)",
          [roomId, code, "waiting", JSON.stringify(config), playerId]
        );
        await client.query(
          "INSERT INTO players (id, room_id, name) VALUES ($1, $2, $3)",
          [playerId, roomId, name]
        );
        await client.query(
          "INSERT INTO player_sessions (token_hash, player_id, expires_at) VALUES ($1, $2, $3)",
          [hashToken(token), playerId, expiresAt]
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    } else {
      this.rooms.set(roomId, room);
      this.players.set(playerId, { roomId, id: playerId, name });
      this.sessions.set(hashToken(token), { playerId, expiresAt });
    }

    return { room, player: room.players[0], token };
  }

  async join(code, name) {
    let room;

    if (this.database) {
      const client = await this.database.pool.connect();
      try {
        await client.query("BEGIN");
        const result = await client.query(
          "SELECT id, code, status, config, host_player_id FROM rooms WHERE code = $1 FOR UPDATE",
          [code.toUpperCase()]
        );
        const row = result.rows[0];
        if (!row) throw new RangeError("Room not found");
        if (row.status !== "waiting") throw new Error("Room has already started");
        const playerId = randomUUID();
        const token = createToken();
        const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
        await client.query(
          "INSERT INTO players (id, room_id, name) VALUES ($1, $2, $3)",
          [playerId, row.id, name]
        );
        await client.query(
          "INSERT INTO player_sessions (token_hash, player_id, expires_at) VALUES ($1, $2, $3)",
          [hashToken(token), playerId, expiresAt]
        );
        await client.query("COMMIT");
        room = await this.get(row.id);
        return { room, player: room.players.find((player) => player.id === playerId), token };
      } catch (error) {
        await client.query("ROLLBACK");
        if (error.code === "23505") throw new Error("That player name is already in use");
        throw error;
      } finally {
        client.release();
      }
    }

    room = [...this.rooms.values()].find((candidate) => candidate.code === code.toUpperCase());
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
    const tokenHash = hashToken(token);

    if (this.database) {
      const result = await this.database.pool.query(
        "SELECT p.id, p.room_id AS \"roomId\", p.name FROM player_sessions s JOIN players p ON p.id = s.player_id WHERE s.token_hash = $1 AND s.expires_at > now()",
        [tokenHash]
      );
      return result.rows[0] ?? null;
    }

    const session = this.sessions.get(tokenHash);
    if (!session || session.expiresAt.getTime() <= Date.now()) return null;
    return this.players.get(session.playerId) ?? null;
  }

  async get(roomId) {
    if (this.database) {
      const result = await this.database.pool.query(
        "SELECT id, code, status, config, host_player_id AS \"hostPlayerId\" FROM rooms WHERE id = $1",
        [roomId]
      );
      const row = result.rows[0];
      if (!row) return null;
      const players = await this.database.pool.query(
        "SELECT id, name FROM players WHERE room_id = $1 ORDER BY created_at, id",
        [roomId]
      );
      return { ...row, players: players.rows };
    }
    return this.rooms.get(roomId) ?? null;
  }

  async activate(roomId, playerId) {
    const room = await this.get(roomId);
    if (!room) throw new RangeError("Room not found");
    if (room.hostPlayerId !== playerId) throw new Error("Only the room host can start the game");
    if (room.status !== "waiting") throw new Error("Room has already started");
    if (room.players.length < 2) throw new Error("At least two players are required");

    if (this.database) {
      await this.database.pool.query(
        "UPDATE rooms SET status = 'active' WHERE id = $1 AND status = 'waiting'",
        [roomId]
      );
    } else {
      room.status = "active";
    }
    return { ...room, status: "active" };
  }

  async getGameId(roomId) {
    if (this.database) {
      const result = await this.database.pool.query("SELECT id FROM games WHERE room_id = $1", [roomId]);
      return result.rows[0]?.id ?? null;
    }
    return [...this.rooms.values()].find((room) => room.id === roomId)?.gameId ?? null;
  }

  async findRoomForGame(gameId) {
    if (this.database) {
      const result = await this.database.pool.query("SELECT room_id FROM games WHERE id = $1", [gameId]);
      return result.rows[0]?.room_id ?? null;
    }
    for (const room of this.rooms.values()) {
      if (room.gameId === gameId) return room.id;
    }
    return null;
  }

  async attachGame(roomId, gameId) {
    if (this.database) {
      await this.database.pool.query(
        "UPDATE games SET room_id = $2 WHERE id = $1",
        [gameId, roomId]
      );
    } else {
      const room = this.rooms.get(roomId);
      if (room) room.gameId = gameId;
    }
  }

  async isMember(roomId, playerId) {
    if (this.database) {
      const result = await this.database.pool.query(
        "SELECT 1 FROM players WHERE room_id = $1 AND id = $2",
        [roomId, playerId]
      );
      return result.rowCount > 0;
    }
    return this.players.get(playerId)?.roomId === roomId;
  }
}
