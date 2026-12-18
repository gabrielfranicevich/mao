import React, { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { request, gameFromHttp, gameFromSnapshot } from "./services/api";
import { Home } from "./components/rooms/Home";
import { Lobby } from "./components/rooms/Lobby";
import { GameTable } from "./components/game/GameTable";

const TOKEN_KEY = "mao-session-token";
const ROOM_KEY = "mao-room-id";

export function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [roomId, setRoomId] = useState(() => localStorage.getItem(ROOM_KEY));
  const [room, setRoom] = useState(null);
  const [player, setPlayer] = useState(null);
  const [game, setGame] = useState(null);
  const [presence, setPresence] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const socketRef = useRef(null);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  const connect = useCallback((nextToken, nextRoomId, nextPlayer) => {
    disconnect();
    const socket = io({
      auth: { token: nextToken, roomId: nextRoomId },
      reconnection: true,
      reconnectionAttempts: Infinity
    });
    socketRef.current = socket;
    socket.on("connect", () => setMessage(""));
    socket.on("connect_error", (error) => setMessage("Conexión en tiempo real: " + error.message));
    socket.on("room:state", (nextRoom) => setRoom(nextRoom));
    socket.on("room:presence", (state) => setPresence(state.players ?? []));
    socket.on("game:state", (snapshot) => setGame(gameFromSnapshot(snapshot)));
    socket.on("disconnect", (reason) => {
      if (reason !== "io client disconnect") setMessage("Se perdió la conexión. Intentando reconectar…");
    });
    setPlayer(nextPlayer);
  }, [disconnect]);

  const saveGuestSession = useCallback((result) => {
    localStorage.setItem(TOKEN_KEY, result.token);
    localStorage.setItem(ROOM_KEY, result.room.id);
    setToken(result.token);
    setRoomId(result.room.id);
    setRoom(result.room);
    setPlayer(result.player);
    setGame(null);
    setPresence([]);
    connect(result.token, result.room.id, result.player);
  }, [connect]);

  const leaveRoom = useCallback(() => {
    disconnect();
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROOM_KEY);
    setToken(null);
    setRoomId(null);
    setRoom(null);
    setPlayer(null);
    setGame(null);
    setPresence([]);
    setMessage("");
  }, [disconnect]);

  const refreshRoom = useCallback(async () => {
    if (!token || !roomId) return;
    const result = await request("/api/rooms/" + roomId, {}, token);
    setRoom(result.room);
    setPlayer(result.player);
    if (result.game) setGame(gameFromHttp(result.game, result.player.id));
    if (!socketRef.current?.connected) connect(token, roomId, result.player);
  }, [connect, roomId, token]);

  useEffect(() => {
    if (!token || !roomId) return undefined;
    let active = true;
    request("/api/rooms/" + roomId, {}, token)
      .then((result) => {
        if (!active) return;
        setRoom(result.room);
        setPlayer(result.player);
        if (result.game) setGame(gameFromHttp(result.game, result.player.id));
        connect(token, roomId, result.player);
      })
      .catch((error) => {
        if (!active) return;
        leaveRoom();
        setMessage(error.message);
      });
    return () => {
      active = false;
      disconnect();
    };
  }, []);

  useEffect(() => () => disconnect(), [disconnect]);

  async function createRoom(payload) {
    setBusy(true);
    setMessage("");
    try {
      const result = await request("/api/rooms", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      saveGuestSession(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(code, name) {
    setBusy(true);
    setMessage("");
    try {
      const result = await request("/api/rooms/" + encodeURIComponent(code) + "/join", {
        method: "POST",
        body: JSON.stringify({ name })
      });
      saveGuestSession(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function startGame() {
    if (!room || !token) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await request("/api/rooms/" + room.id + "/start", { method: "POST" }, token);
      setRoom(result.room);
      setGame(gameFromHttp(result.game, player.id));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  const sendAction = useCallback((action) => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      setMessage("No hay conexión con el servidor. Esperá a que se reconecte.");
      return;
    }
    setMessage("");
    socket.emit("game:action", action, (result) => {
      if (!result?.ok) setMessage(result?.error ?? "No se pudo ejecutar la acción");
    });
  }, []);

  return (
    <>
      {message && <p role="alert">{message}</p>}
      {!room || !player
        ? <Home onCreate={createRoom} onJoin={joinRoom} busy={busy} />
        : game
          ? <GameTable game={game} room={room} player={player} presence={presence} onAction={sendAction} />
          : <Lobby
              room={room}
              player={player}
              presence={presence}
              onStart={startGame}
              onRefresh={() => refreshRoom().catch((error) => setMessage(error.message))}
              onLeave={leaveRoom}
              busy={busy}
            />}
    </>
  );
}
