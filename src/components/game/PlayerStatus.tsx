import React, { useState } from "react";
import { createPortal } from "react-dom";

export function PlayerStatus({ players, presence, currentPlayerId, selectedPlayerId, onSelectPlayer, popover }) {
  const [popoverAnchor, setPopoverAnchor] = useState(null);
  const connected = new Map((presence ?? []).map((player) => [player.id, player.connected]));
  const currentIndex = players.findIndex((player) => player.id === currentPlayerId);
  const otherPlayers = currentIndex < 0
    ? players
    : [...players.slice(currentIndex + 1), ...players.slice(0, currentIndex)];
  const count = players.length;

  const seats = [
    ...(currentIndex >= 0 ? [{ player: players[currentIndex], x: 50, y: 91, isSelf: true }] : []),
    ...otherPlayers.map((player, index) => {
      const angle = Math.PI / 2 - ((index + 1) * Math.PI * 2) / count;
      return {
        player,
        x: 50 + Math.cos(angle) * 43,
        y: 50 + Math.sin(angle) * 42,
        isSelf: false
      };
    })
  ];

  return (
    <section className="players-ring" aria-label="Jugadores alrededor de la mesa">
      {seats.map(({ player, x, y, isSelf }) => {
        const isConnected = connected.get(player.id) === true;
        const presenceLabel = isConnected ? "Conectado" : "Desconectado";

        return (
          <React.Fragment key={player.id}>
          <button
            className={"player-seat" + (selectedPlayerId === player.id ? " is-selected" : "") + (isSelf ? " is-self" : "")}
            key={player.id}
            type="button"
            data-player-context
            aria-pressed={selectedPlayerId === player.id}
            aria-label={player.name + (isSelf ? ", vos" : ", " + player.handCount + (player.handCount === 1 ? " carta" : " cartas")) + ", " + presenceLabel}
            onClick={(event) => {
              const isClosing = selectedPlayerId === player.id;
              setPopoverAnchor(isClosing ? null : event.currentTarget.getBoundingClientRect());
              onSelectPlayer(isClosing ? null : player.id);
            }}
            style={{ left: x + "%", top: y + "%" }}
          >
            <span className={"presence-dot" + (isConnected ? " is-connected" : "")} aria-label={presenceLabel} />
            <span className="seat-name">
              {player.name}{isSelf ? " (vos)" : ""}
            </span>
            {!isSelf && (
              <span className="seat-cards">{player.handCount} {player.handCount === 1 ? "carta" : "cartas"}</span>
            )}
          </button>
          {selectedPlayerId === player.id && !isSelf && popover && createPortal(
            <div
              className="player-popover-portal"
              data-player-context
              style={{
                position: "fixed",
                left: popoverAnchor ? Math.min(Math.max(popoverAnchor.left + popoverAnchor.width / 2, 150), window.innerWidth - 150) + "px" : "50%",
                top: popoverAnchor ? Math.max(popoverAnchor.top - 8, 8) + "px" : "50%",
                transform: "translate(-50%, -100%)"
              }}
            >
              {popover}
            </div>,
            document.body
          )}
          </React.Fragment>
        );
      })}
    </section>
  );
}
