import React, { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { request, gameFromHttp, gameFromSnapshot } from "./services/api";
import { Home } from "./components/rooms/Home";
import { WaitingRooms } from "./components/rooms/WaitingRooms";
import { Lobby } from "./components/rooms/Lobby";
import { GameTable } from "./components/game/GameTable";
import { useGuestSession } from "./hooks/rooms/useGuestSession";
import { useLocalIdentity } from "./hooks/identity/useLocalIdentity";

export function App() {
  const { token, roomId, saveSession, clearSession } = useGuestSession();
  const { identityId } = useLocalIdentity();
  const [room, setRoom] = useState(null);
  const [player, setPlayer] = useState(null);
  const [game, setGame] = useState(null);
  const [presence, setPresence] = useState([]);
  const [waitingRooms, setWaitingRooms] = useState([]);
  const [playerName, setPlayerName] = useState(() => window.localStorage.getItem("mao-player-name") ?? "");
  const [route, setRoute] = useState(() => window.location.pathname);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const socketRef = useRef(null);
  const inviteJoinAttemptRef = useRef("");
  const invitePath = window.location.pathname.slice(1).replace(/\/$/, "");
  const inviteCode = /^[A-Fa-f0-9]{8}$/.test(invitePath) ? invitePath.toUpperCase() : "";

  const navigate = useCallback((path, replace = false) => {
    if (replace) window.history.replaceState({}, "", path);
    else window.history.pushState({}, "", path);
    setRoute(path);
  }, []);

  useEffect(() => {
    const handlePopState = () => setRoute(window.location.pathname);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const savePlayerName = useCallback((value) => {
    const nextName = value.trim();
    setPlayerName(nextName);
    window.localStorage.setItem("mao-player-name", nextName);
  }, []);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  const invalidateSession = useCallback((notice) => {
    disconnect();
    clearSession();
    setRoom(null);
    setPlayer(null);
    setGame(null);
    setPresence([]);
    setMessage(notice);
  }, [clearSession, disconnect]);

  const connect = useCallback((nextToken, nextRoomId, nextPlayer) => {
    disconnect();
    const socket = io({
      auth: { token: nextToken, roomId: nextRoomId },
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity
    });
    socketRef.current = socket;
    socket.on("connect", () => setMessage(""));
    socket.on("connect_error", (error) => {
      if (/Invalid or expired guest session|does not belong to this room|Room not found|Game no longer exists/i.test(error.message)) {
        if (socketRef.current === socket) socketRef.current = null;
        socket.disconnect();
        invalidateSession("La sala, la partida o la sesión ya no existe. Volvé a elegir una partida.");
        return;
      }
      setMessage("Conexión en tiempo real: " + error.message);
    });
    socket.on("room:state", (nextRoom) => setRoom(nextRoom));
    socket.on("room:presence", (state) => setPresence(state.players ?? []));
    socket.on("game:state", (snapshot) => setGame(gameFromSnapshot(snapshot)));
    socket.on("disconnect", (reason) => {
      if (reason === "io server disconnect") {
        invalidateSession("Tu conexión con la sala fue cerrada.");
        return;
      }
      if (reason !== "io client disconnect") setMessage("Se perdió la conexión. Intentando reconectar…");
    });
    setPlayer(nextPlayer);
  }, [invalidateSession, disconnect]);

  const saveGuestSession = useCallback((result) => {
    saveSession(result.token, result.room.id);
    setRoom(result.room);
    setPlayer(result.player);
    setGame(null);
    setPresence([]);
    navigate("/" + result.room.code, true);
  }, [navigate, saveSession]);

  const leaveRoom = useCallback(async () => {
    if (token && roomId) {
      try {
        await request("/api/rooms/" + roomId + "/leave", { method: "POST" }, token);
      } catch (error) {
        setMessage(error.message);
      }
    }
    disconnect();
    clearSession();
    setRoom(null);
    setPlayer(null);
    setGame(null);
    setPresence([]);
    setMessage("");
    navigate("/");
  }, [clearSession, disconnect, navigate, roomId, token]);

  const refreshRoom = useCallback(async () => {
    if (!token || !roomId) return;
    try {
      const result = await request("/api/rooms/" + roomId, {}, token);
      setRoom(result.room);
      setPlayer(result.player);
      setGame(result.game ? gameFromHttp(result.game, result.player.id) : null);
      if (!socketRef.current?.connected) connect(token, roomId, result.player);
    } catch (error) {
      if (/A valid guest session|Room not found|Game no longer exists|does not belong/i.test(error.message)) {
        invalidateSession("La sala, la partida o la sesión ya no existe. Volvé a elegir una partida.");
      }
      throw error;
    }
  }, [connect, invalidateSession, roomId, token]);

  const refreshWaitingRooms = useCallback(async () => {
    try {
      const result = await request("/api/rooms");
      setWaitingRooms(result.rooms ?? []);
    } catch (error) {
      setMessage(error.message);
    }
  }, []);

  useEffect(() => {
    if (route === "/list") refreshWaitingRooms();
  }, [refreshWaitingRooms, route]);

  useEffect(() => {
    if (!token || !roomId) return undefined;
    let active = true;
    request("/api/rooms/" + roomId, {}, token)
      .then((result) => {
        if (!active || (inviteCode && result.room.code !== inviteCode)) return;
        setRoom(result.room);
        setPlayer(result.player);
        setGame(result.game ? gameFromHttp(result.game, result.player.id) : null);
        connect(token, roomId, result.player);
        if (!inviteCode && route === "/") navigate("/" + result.room.code, true);
      })
      .catch(() => {
        if (!active || inviteCode) return;
        invalidateSession("La sala, la partida o la sesión ya no existe. Volvé a elegir una partida.");
      });
    return () => {
      active = false;
      disconnect();
    };
  }, [connect, disconnect, invalidateSession, inviteCode, navigate, roomId, route, token]);

  useEffect(() => () => disconnect(), [disconnect]);

  async function createRoom(payload) {
    setBusy(true);
    setMessage("");
    try {
      const result = await request("/api/rooms", {
        method: "POST",
        body: JSON.stringify({ ...payload, name: playerName, deviceIdentityId: identityId })
      });
      saveGuestSession(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(code) {
    setBusy(true);
    setMessage("");
    try {
      const result = await request("/api/rooms/" + encodeURIComponent(code) + "/join", {
        method: "POST",
        body: JSON.stringify({ name: playerName, deviceIdentityId: identityId })
      });
      saveGuestSession(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!inviteCode || !playerName || room || player) return;
    const attemptKey = inviteCode + ":" + playerName;
    if (inviteJoinAttemptRef.current === attemptKey) return;
    inviteJoinAttemptRef.current = attemptKey;
    const joinInvite = () => joinRoom(inviteCode);
    if (!token || !roomId) {
      joinInvite();
      return;
    }
    request("/api/rooms/" + roomId, {}, token)
      .then((result) => {
        if (result.room.code !== inviteCode) joinInvite();
      })
      .catch(joinInvite);
  }, [inviteCode, joinRoom, player, playerName, room, roomId, token]);

  async function kickPlayer(playerId) {
    if (!room || !token) return;
    setBusy(true);
    setMessage("");
    try {
      await request("/api/rooms/" + room.id + "/players/" + playerId, { method: "DELETE" }, token);
      await refreshRoom();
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
    <div className="app-shell">
      {message && <p className="app-alert" role="alert">{message}</p>}
      {!room || !player
        ? playerName
          ? route === "/list"
            ? <WaitingRooms
                rooms={waitingRooms}
                busy={busy}
                onRefresh={refreshWaitingRooms}
                onJoin={joinRoom}
                onBack={() => navigate("/")}
              />
            : <Home
                name={playerName}
                onCreate={createRoom}
                onJoin={joinRoom}
                onNameChange={savePlayerName}
                onShowList={() => navigate("/list")}
                busy={busy}
                inviteCode={inviteCode}
              />
          : <Home
              name=""
              onNameChange={savePlayerName}
              onShowList={() => navigate("/list")}
              busy={busy}
              inviteCode={inviteCode}
            />
        : game
          ? <GameTable
              game={game}
              room={room}
              player={player}
              presence={presence}
              onAction={sendAction}
              onLeave={leaveRoom}
            />
          : <Lobby
              room={room}
              player={player}
              presence={presence}
              onStart={startGame}
              onRefresh={() => refreshRoom().catch((error) => setMessage(error.message))}
              onLeave={leaveRoom}
              onKick={kickPlayer}
              busy={busy}
            />}
    </div>
  );
}
