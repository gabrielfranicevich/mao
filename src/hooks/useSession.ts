const SESSION_TOKEN_KEY = "mao-session-token";
const ROOM_ID_KEY = "mao-room-id";

export function getSessionToken() {
  return localStorage.getItem(SESSION_TOKEN_KEY);
}

export function getRoomId() {
  return localStorage.getItem(ROOM_ID_KEY);
}

export function saveSession(token, roomId) {
  localStorage.setItem(SESSION_TOKEN_KEY, token);
  localStorage.setItem(ROOM_ID_KEY, roomId);
}

export function clearSession() {
  localStorage.removeItem(SESSION_TOKEN_KEY);
  localStorage.removeItem(ROOM_ID_KEY);
}
