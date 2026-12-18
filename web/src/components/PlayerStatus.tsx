import React from "react";

export function PlayerStatus({ players, presence, currentPlayerId }) {
  const connected = new Map((presence ?? []).map((player) => [player.id, player.connected]));
  return (
    <section aria-labelledby="players-heading">
      <h2 id="players-heading">Jugadores</h2>
      <ul>
        {players.map((player) => (
          <li key={player.id}>
            {player.name}{player.id === currentPlayerId ? " (vos)" : ""}
            {" — "}{player.handCount} {player.handCount === 1 ? "carta" : "cartas"}
            {" — "}{connected.has(player.id) ? (connected.get(player.id) ? "conectado" : "desconectado") : "estado desconocido"}
          </li>
        ))}
      </ul>
    </section>
  );
}
