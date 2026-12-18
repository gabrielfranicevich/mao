import React from "react";

export function PlayerStatus({ players, presence, currentPlayerId, selectedPlayerId, onSelectPlayer }) {
  const connected = new Map((presence ?? []).map((player) => [player.id, player.connected]));
  return (
    <section aria-labelledby="players-heading">
      <h2 id="players-heading">Jugadores</h2>
      <ul>
        {players.map((player) => (
          <li key={player.id}>
            <button
              type="button"
              data-player-context
              aria-pressed={selectedPlayerId === player.id}
              onClick={() => onSelectPlayer(selectedPlayerId === player.id ? null : player.id)}
            >
              {player.name}{player.id === currentPlayerId ? " (vos)" : ""}
              {" — "}{player.handCount} {player.handCount === 1 ? "carta" : "cartas"}
              {" — "}{connected.has(player.id) ? (connected.get(player.id) ? "conectado" : "desconectado") : "estado desconocido"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
