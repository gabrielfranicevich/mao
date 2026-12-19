import React from "react";

export function Lobby({ room, player, presence, onStart, onRefresh, onLeave, onKick, busy }) {
  const connected = new Map((presence ?? []).map((entry) => [entry.id, entry.connected]));
  const isHost = player.id === room.hostPlayerId;
  const inviteUrl = window.location.origin + "/" + room.code;

  return (
    <main>
      <header>
        <h1>Sala {room.code}</h1>
        <p>Compartí el código o este enlace para que otros jugadores se unan.</p>
        <p><strong>{room.code}</strong></p>
        <p><a href={inviteUrl}>{inviteUrl}</a></p>
      </header>
      <section>
        <h2>Configuración</h2>
        <p>Modo de mazo: {room.config.deckMode === "random" ? "aleatorio" : "sin repetición"}</p>
        <p>Cartas iniciales: {room.config.initialHandSize ?? 5}</p>
        <p>Estado: {room.status === "waiting" ? "esperando jugadores" : "partida iniciada"}</p>
      </section>
      <section>
        <h2>Jugadores ({room.players.length})</h2>
        <ul>
          {room.players.map((entry) => (
            <li key={entry.id}>
              {entry.name}
              {entry.id === room.hostPlayerId ? " (anfitrión)" : ""}
              {entry.id === player.id ? " (vos)" : ""}
              {" — "}{connected.has(entry.id) ? (connected.get(entry.id) ? "conectado" : "desconectado") : "estado desconocido"}
              {isHost && room.status === "waiting" && entry.id !== player.id && (
                <button type="button" disabled={busy} onClick={() => onKick(entry.id)}>Expulsar</button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {room.status === "waiting" && (
        <section>
          {isHost
            ? <button type="button" onClick={onStart} disabled={busy || room.players.length < 2}>Iniciar partida</button>
            : <p>Esperando a que el anfitrión inicie la partida.</p>}
          {room.players.length < 2 && <p>Se necesitan al menos dos jugadores para comenzar.</p>}
        </section>
      )}
      <p>
        <button type="button" onClick={onRefresh} disabled={busy}>Actualizar sala</button>
        <button type="button" onClick={onLeave} disabled={busy}>Salir de la sala</button>
      </p>
    </main>
  );
}
