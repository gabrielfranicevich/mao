import React from "react";
import { cardLabel } from "../api";
import { PlayingCard } from "./Card";
import { PlayerStatus } from "./PlayerStatus";
import { ProposalPanel } from "./ProposalPanel";

export function GameTable({ game, room, player, presence, onAction }) {
  const lastPlayer = game.players.find((candidate) => candidate.id === game.tableCardPlayerId);
  const ownHand = game.hand ?? [];

  return (
    <main>
      <header>
        <h1>Mao · Sala {room.code}</h1>
        <p>Partida {game.status === "active" ? "en curso" : "finalizada"}</p>
        <p>
          Mazo: {game.config.deckMode === "random" ? "aleatorio" : "sin repetición"}
          {" · "}
          Cartas disponibles: {game.deckSize === null ? "ilimitadas" : game.deckSize}
        </p>
      </header>
      <section aria-labelledby="table-heading">
        <h2 id="table-heading">Mesa</h2>
        <p>Carta superior</p>
        <p>
          <strong>{cardLabel(game.tableCard)}</strong>
          {" · "}
          {lastPlayer?.name ?? "Carta inicial neutral"}
        </p>
        <button type="button" disabled={game.status !== "active"} onClick={() => onAction({ type: "draw-card", playerId: player.id })}>
          Robar una carta
        </button>
        <details>
          <summary>Historial de cartas jugadas ({game.tableHistory.length})</summary>
          <ol>
            {game.tableHistory.slice(-50).reverse().map((entry) => {
              const owner = game.players.find((candidate) => candidate.id === entry.playerId);
              return (
                <li key={entry.playId ?? "neutral"}>
                  {cardLabel(entry.card)} — {owner?.name ?? "Carta inicial neutral"}
                </li>
              );
            })}
          </ol>
          {game.tableHistory.length > 50 && <p>Se muestran las últimas 50 jugadas.</p>}
        </details>
      </section>
      <section aria-labelledby="hand-heading">
        <h2 id="hand-heading">Tu mano ({ownHand.length})</h2>
        {ownHand.length === 0 ? <p>No tenés cartas en la mano.</p> : (
          <ul>
            {ownHand.map((card, index) => (
              <li key={card.suit + "-" + card.value + "-" + index}>
                <PlayingCard
                  card={card}
                  disabled={game.status !== "active"}
                  onClick={() => onAction({ type: "play-card", playerId: player.id, card })}
                />
              </li>
            ))}
          </ul>
        )}
        <p>Seleccioná una carta para jugarla. No hay restricciones de turno, palo ni valor.</p>
      </section>
      <PlayerStatus players={game.players} presence={presence} currentPlayerId={player.id} />
      {game.status === "active" && (
        <>
          <ProposalPanel game={game} currentPlayerId={player.id} onAction={onAction} />
          <section>
            <h2>Partida</h2>
            <button type="button" onClick={() => {
              if (window.confirm("¿Finalizar la partida? Las propuestas pendientes serán rechazadas.")) {
                onAction({ type: "finish", playerId: player.id });
              }
            }}>Finalizar partida</button>
          </section>
        </>
      )}
    </main>
  );
}
