import React from "react";

export function Lobby({ room, player, presence, onStart, onLeave, onKick, busy }) {
  const connected = new Map((presence ?? []).map((entry) => [entry.id, entry.connected]));
  const isHost = player.id === room.hostPlayerId;
  const playerColors = new Map(room.players.map((entry, index) => [
    entry.id,
    `hsl(${Math.round((index * 360) / Math.max(room.players.length, 1))} 72% 42%)`
  ]));
  const inviteUrl = window.location.origin + "/" + room.code;

  return (
    <main className="lobby-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Sala de espera</p>
          <h1>{room.code}</h1>
        </div>
        <p><a href={inviteUrl}>{inviteUrl}</a></p>
      </header>
      <section className="panel">
        <h2>Configuración</h2>
        <p>Modo de mazo: {room.config.deckMode === "random" ? "aleatorio" : "sin repetición"}</p>
        <p>Cartas iniciales: {room.config.initialHandSize ?? 5}</p>
        <p>Estado: {room.status === "waiting" ? "esperando jugadores" : "partida iniciada"}</p>
      </section>
      <section className="panel">
        <h2>Jugadores ({room.players.length})</h2>
        <ul>
          {room.players.map((entry) => (
            <li key={entry.id}>
              <span style={{ color: playerColors.get(entry.id), fontWeight: 700 }}>{entry.name}</span>
              {entry.id === room.hostPlayerId ? " (anfitrión)" : ""}
              {entry.id === player.id ? " (vos)" : ""}
              {" - "}{connected.has(entry.id) ? (connected.get(entry.id) ? "conectado" : "desconectado") : "estado desconocido"}
              {isHost && room.status === "waiting" && entry.id !== player.id && (
                <button type="button" disabled={busy} onClick={() => onKick(entry.id)}>Expulsar</button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {room.status === "waiting" && (
        <section className="panel">
          {isHost
            ? <button type="button" onClick={onStart} disabled={busy || room.players.length < 2}>Iniciar partida</button>
            : <p>Esperando a que el anfitrión inicie la partida.</p>}
          {room.players.length < 2 && <p>Se necesitan al menos dos jugadores para comenzar.</p>}
        </section>
      )}
      <p>
        <button type="button" onClick={onLeave} disabled={busy}>Salir de la sala</button>
      </p>
    </main>
  );
}
