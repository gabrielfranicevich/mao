import React, { useState } from "react";
import { cardLabel } from "../../services/api";
import { getContextualPlayerActions } from "../../services/players/player-actions";
import { PlayingCard } from "./Card";
import { PlayerStatus } from "./PlayerStatus";
import { ProposalPanel } from "./ProposalPanel";

export function GameTable({ game, room, player, presence, onAction, onLeave }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [contextualAction, setContextualAction] = useState(null);
  const lastPlayer = game.players.find((candidate) => candidate.id === game.tableCardPlayerId);
  const ownHand = game.hand ?? [];

  function playCard(card) {
    if (game.status !== "active") return;
    onAction({ type: "play-card", playerId: player.id, card });
  }

  const recoveryPending = game.proposals.some((proposal) =>
    proposal.kind === "penalty" && proposal.status === "pending" && proposal.recoverPlayedCard
  );

  return (
    <main
      onClick={(event) => {
        if (event.target instanceof Element && !event.target.closest("[data-player-context]")) {
          setSelectedPlayerId(null);
          setContextualAction(null);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setSelectedPlayerId(null);
          setContextualAction(null);
        }
      }}
    >
      <header>
        <h1>Mao · Sala {room.code}</h1>
        <p>Partida {game.status === "active" ? "en curso" : "finalizada"}</p>
        <button type="button" onClick={onLeave}>Salir de la partida</button>
        <p>
          Mazo: {game.config.deckMode === "random" ? "aleatorio" : "sin repetición"}
          {" · "}
          Cartas disponibles: {game.deckSize === null ? "ilimitadas" : game.deckSize}
        </p>
      </header>
      <section aria-labelledby="table-heading">
        <h2 id="table-heading">Mesa</h2>
        <button
          type="button"
          aria-expanded={historyOpen}
          aria-controls="table-history"
          onClick={() => setHistoryOpen((open) => !open)}
        >
          {cardLabel(game.tableCard)} · {lastPlayer?.name ?? ""}
        </button>
        {historyOpen && (
          <section id="table-history" aria-label="Historial de cartas jugadas">
            <h3>Historial: ({game.tableHistory.length})</h3>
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
          </section>
        )}
        <button
          type="button"
          disabled={game.status !== "active" || recoveryPending}
          onClick={() => onAction({
            type: "draw-card",
            playerId: player.id,
            count: ownHand.length === 0 ? game.config.initialHandSize : 1
          })}
        >
          Mazo
        </button>
      </section>
      <section aria-labelledby="hand-heading">
        <h2 id="hand-heading">Tu mano ({ownHand.length})</h2>
        {ownHand.length === 0 ? <p>No tenés cartas en la mano.</p> : (
          <ul>
            {ownHand.map((card, index) => (
              <li key={card.suit + "-" + card.value + "-" + index}>
                <PlayingCard
                  card={card}
                  disabled={game.status !== "active" || recoveryPending}
                  onClick={() => playCard(card)}
                />
              </li>
            ))}
          </ul>
        )}
        {recoveryPending && <p role="status">La partida está pausada hasta resolver la penalización pendiente de recuperación.</p>}
      </section>
      <PlayerStatus
        players={game.players}
        presence={presence}
        currentPlayerId={player.id}
        selectedPlayerId={selectedPlayerId}
        onSelectPlayer={(playerId) => {
          setSelectedPlayerId(playerId);
          setContextualAction(null);
        }}
      />
      {game.status === "active" && selectedPlayerId && game.players.some((candidate) => candidate.id === selectedPlayerId) && (
        <section data-player-context aria-label="Acciones del jugador seleccionado">
          <h2>Acciones para {game.players.find((candidate) => candidate.id === selectedPlayerId).name}</h2>
          {getContextualPlayerActions(
            game.players.find((candidate) => candidate.id === selectedPlayerId),
            player.id,
            game.config.initialHandSize
          ).includes("penalty") && (
            <button type="button" onClick={() => setContextualAction("penalty")}>Penalizar</button>
          )}
          {getContextualPlayerActions(
            game.players.find((candidate) => candidate.id === selectedPlayerId),
            player.id,
            game.config.initialHandSize
          ).includes("card-return") && (
            <button type="button" onClick={() => setContextualAction("card-return")}>Apiadarse</button>
          )}
          <button type="button" onClick={() => {
            setSelectedPlayerId(null);
            setContextualAction(null);
          }}>Cerrar</button>
        </section>
      )}
      {game.status === "active" && (
        <>
          <ProposalPanel
            game={game}
            currentPlayerId={player.id}
            onAction={onAction}
            targetPlayer={game.players.find((candidate) => candidate.id === selectedPlayerId)}
            actionMode={contextualAction}
            onCancel={() => setContextualAction(null)}
          />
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
