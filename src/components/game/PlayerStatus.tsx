import React from "react";

export function PlayerStatus({ players, presence, currentPlayerId, selectedPlayerId, onSelectPlayer }) {
  const connected = new Map((presence ?? []).map((player) => [player.id, player.connected]));
  const count = players.length;

  return (
    <section className="players-ring" aria-label="Jugadores alrededor de la mesa">
      {players.map((player, index) => {
        const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
        const x = 50 + Math.cos(angle) * (count <= 2 ? 39 : 43);
        const y = 50 + Math.sin(angle) * (count <= 2 ? 38 : 42);
        const isConnected = connected.get(player.id) === true;
        const presenceLabel = isConnected ? "Conectado" : "Desconectado";

        return (
          <button
            className={"player-seat" + (selectedPlayerId === player.id ? " is-selected" : "") + (player.id === currentPlayerId ? " is-self" : "")}
            key={player.id}
            type="button"
            data-player-context
            aria-pressed={selectedPlayerId === player.id}
            aria-label={player.name + (player.id === currentPlayerId ? ", vos" : "") + ", " + player.handCount + " cartas, " + presenceLabel}
            onClick={() => onSelectPlayer(selectedPlayerId === player.id ? null : player.id)}
            style={{ left: x + "%", top: y + "%" }}
          >
            <span className={"presence-dot" + (isConnected ? " is-connected" : "")} aria-label={presenceLabel} />
            <span className="seat-name">
              {player.name}{player.id === currentPlayerId ? " (vos)" : ""}
            </span>
            <span className="seat-cards">{player.handCount} {player.handCount === 1 ? "carta" : "cartas"}</span>
          </button>
        );
      })}
    </section>
  );
}
