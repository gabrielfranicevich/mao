import { useState } from "react";

const TOKEN_KEY = "mao-session-token";
const ROOM_KEY = "mao-room-id";

export function useGuestSession() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [roomId, setRoomId] = useState(() => localStorage.getItem(ROOM_KEY));

  function saveSession(nextToken, nextRoomId) {
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(ROOM_KEY, nextRoomId);
    setToken(nextToken);
    setRoomId(nextRoomId);
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROOM_KEY);
    setToken(null);
    setRoomId(null);
  }

  return { token, roomId, saveSession, clearSession };
}
