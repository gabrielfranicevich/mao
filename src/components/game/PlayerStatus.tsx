import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function PlayerStatus({ players, presence, currentPlayerId, selectedPlayerId, onSelectPlayer, popover }) {
  const [popoverAnchor, setPopoverAnchor] = useState(null);
  const [popoverPosition, setPopoverPosition] = useState(null);
  const popoverRef = useRef(null);
  const connected = new Map((presence ?? []).map((player) => [player.id, player.connected]));
  const currentIndex = players.findIndex((player) => player.id === currentPlayerId);
  const otherPlayers = currentIndex < 0
    ? players
    : [...players.slice(currentIndex + 1), ...players.slice(0, currentIndex)];
  const count = players.length;
  const playerColors = new Map(players.map((player, index) => [
    player.id,
    `hsl(${Math.round((index * 360) / Math.max(players.length, 1))} 72% 72%)`
  ]));

  const seats = [
    ...(currentIndex >= 0 ? [{ player: players[currentIndex], x: 50, y: 64, isSelf: true }] : []),
    ...otherPlayers.map((player, index) => {
      const angle = Math.PI / 2 - ((index + 1) * Math.PI * 2) / count;
      return {
        player,
        x: 50 + Math.cos(angle) * 43,
        y: 46 + Math.sin(angle) * 39,
        isSelf: false
      };
    })
  ];

  useLayoutEffect(() => {
    if (!popoverAnchor || !popoverRef.current) return undefined;
    const updatePosition = () => {
      const bounds = popoverRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const left = Math.min(
        Math.max(popoverAnchor.left + popoverAnchor.width / 2, bounds.width / 2 + 12),
        window.innerWidth - bounds.width / 2 - 12
      );
      let top = popoverAnchor.top - bounds.height - 10;
      if (top < 12) top = popoverAnchor.bottom + 10;
      top = Math.min(Math.max(top, 12), window.innerHeight - bounds.height - 12);
      setPopoverPosition({ left, top });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [popoverAnchor, popover]);

  return (
    <section className="players-ring" aria-label="Jugadores alrededor de la mesa">
      {seats.map(({ player, x, y, isSelf }) => {
        const isConnected = connected.get(player.id) === true;
        const presenceLabel = isConnected ? "Conectado" : "Desconectado";

        return (
          <React.Fragment key={player.id}>
            <button
              className={"player-seat" + (selectedPlayerId === player.id ? " is-selected" : "") + (isSelf ? " is-self" : "")}
              type="button"
              data-player-context
              aria-pressed={selectedPlayerId === player.id}
              aria-label={player.name + (isSelf ? ", vos" : ", " + player.handCount + (player.handCount === 1 ? " carta" : " cartas")) + ", " + presenceLabel}
              onClick={(event) => {
                const isClosing = selectedPlayerId === player.id;
                setPopoverAnchor(isClosing ? null : event.currentTarget.getBoundingClientRect());
                setPopoverPosition(null);
                onSelectPlayer(isClosing ? null : player.id);
              }}
              style={{ left: x + "%", top: y + "%", "--player-color": playerColors.get(player.id) }}
            >
              <span className={"presence-dot" + (isConnected ? " is-connected" : "")} aria-label={presenceLabel} />
              <span className="seat-name">{player.name}{isSelf ? " (vos)" : ""}</span>
              {!isSelf && (
                <span className="seat-cards">{player.handCount} {player.handCount === 1 ? "carta" : "cartas"}</span>
              )}
            </button>
            {selectedPlayerId === player.id && !isSelf && popover && createPortal(
              <div
                ref={popoverRef}
                className="player-popover-portal"
                data-player-context
                style={{
                  position: "fixed",
                  left: (popoverPosition?.left ?? (popoverAnchor ? popoverAnchor.left + popoverAnchor.width / 2 : window.innerWidth / 2)) + "px",
                  top: (popoverPosition?.top ?? 12) + "px",
                  visibility: popoverPosition ? "visible" : "hidden",
                  transform: "translateX(-50%)"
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
