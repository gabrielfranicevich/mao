import React, { useState } from "react";
import "./game-table.css";
import { cardLabel } from "../../services/api";
import { getContextualPlayerActions } from "../../services/players/player-actions";
import { PlayingCard } from "./Card";
import { cardImagePath } from "../../services/cards/card-assets";
import { PlayerStatus } from "./PlayerStatus";
import { ProposalPanel } from "./ProposalPanel";
import { PendingProposals } from "./PendingProposals";

export function GameTable({ game, room, player, presence, onAction, onLeave }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [contextualAction, setContextualAction] = useState(null);
  const lastPlayer = game.players.find((candidate) => candidate.id === game.tableCardPlayerId);
  const ownHand = game.hand ?? [];
  const playerColors = new Map(game.players.map((candidate, index) => [
    candidate.id,
    `hsl(${Math.round((index * 360) / Math.max(game.players.length, 1))} 72% 72%)`
  ]));

  function playCard(card) {
    if (game.status !== "active") return;
    onAction({ type: "play-card", playerId: player.id, card });
  }

  const recoveryPending = game.proposals.some((proposal) =>
    proposal.kind === "penalty" && proposal.status === "pending" && proposal.recoverPlayedCard
  );
  const selectedPlayer = game.players.find((candidate) => candidate.id === selectedPlayerId);
  const selectedActions = selectedPlayer
    ? getContextualPlayerActions(selectedPlayer, player.id, game.config.initialHandSize)
    : [];

  return (
    <main
      className="game-page"
      onClick={(event) => {
        if (event.target instanceof Element) {
          if (!event.target.closest("[data-player-context]")) {
            setSelectedPlayerId(null);
            setContextualAction(null);
          }
          if (!event.target.closest("[data-table-history]")) setHistoryOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setSelectedPlayerId(null);
          setContextualAction(null);
          setHistoryOpen(false);
        }
      }}
    >
      <header className="page-header game-header">
        <div>
          <p className="eyebrow">Mesa abierta</p>
          <h1>Mao <span className="room-code">/ {room.code}</span></h1>
          <p className="game-meta">
            {game.config.deckMode === "random" ? "Mazo aleatorio" : "Sin repetición"}
            <span aria-hidden="true">·</span>
            {game.deckSize === null ? "Cartas ilimitadas" : game.deckSize + " disponibles"}
          </p>
        </div>
        <button className="quiet-button" type="button" onClick={onLeave}>Salir de la partida</button>
      </header>

      <section className="game-arena" aria-label="Mesa y jugadores">
        <PlayerStatus
          players={game.players}
          presence={presence}
          currentPlayerId={player.id}
          selectedPlayerId={selectedPlayerId}
          popover={game.status === "active" && selectedPlayer ? (
            <div className="player-popover-content">
              <strong>{selectedPlayer.name}</strong>
              {selectedActions.includes("penalty") && <button type="button" onClick={() => setContextualAction("penalty")}>Penalizar</button>}
              {selectedActions.includes("card-return") && <button type="button" onClick={() => setContextualAction("card-return")}>Apiadarse</button>}
              {contextualAction && (
                <ProposalPanel
                  game={game}
                  currentPlayerId={player.id}
                  onAction={onAction}
                  targetPlayer={selectedPlayer}
                  actionMode={contextualAction}
                  onCancel={() => setContextualAction(null)}
                />
              )}
              <button className="quiet-button" type="button" onClick={() => {
                setSelectedPlayerId(null);
                setContextualAction(null);
              }}>Cerrar</button>
            </div>
          ) : null}
          onSelectPlayer={(playerId) => {
            setSelectedPlayerId(playerId);
            setContextualAction(null);
          }}
        />
        <section className="panel table-panel" aria-labelledby="table-heading">
          <div className="table-caption">
          </div>
          <div className="table-card-row">
            <button
              className="table-card-button"
              data-table-history
              type="button"
              aria-expanded={historyOpen}
              aria-controls="table-history"
              onClick={() => setHistoryOpen((open) => !open)}
              aria-label={game.tableCard ? "Ver historial. Carta superior: " + cardLabel(game.tableCard) : "Ver historial de la mesa"}
            >
              {game.tableCard ? (
                <span className="playing-card table-playing-card" aria-hidden="true">
                  <img className="card-artwork" src={cardImagePath(game.tableCard)} alt="" draggable="false" />
                </span>
              ) : <span className="empty-table">La mesa está vacía</span>}
              <span className="last-play" style={lastPlayer ? { color: playerColors.get(lastPlayer.id) } : undefined}>{lastPlayer?.name ?? ""}</span>
            </button>
            <button
              className="draw-button"
              type="button"
              aria-label="Robar del mazo"
              title="Robar del mazo"
              disabled={game.status !== "active" || recoveryPending}
              onClick={() => onAction({
                type: "draw-card",
                playerId: player.id,
                count: ownHand.length === 0 ? game.config.initialHandSize : 1
              })}
            >
              <img src="/cards/card_back.svg" alt="" draggable="false" />
            </button>
          </div>
          {historyOpen && (
            <section className="history-panel" id="table-history" data-table-history aria-label="Historial de cartas jugadas" onClick={() => setHistoryOpen(false)}>
              <h3>Historial ({game.tableHistory.length})</h3>
              {game.tableHistory.length === 0 ? <p>Todavía no se jugaron cartas.</p> : (
                <ol>
                  {game.tableHistory.slice(-50).reverse().map((entry) => {
                    const owner = game.players.find((candidate) => candidate.id === entry.playerId);
                    return (
                      <li key={entry.playId ?? "neutral"}>
                        {cardLabel(entry.card)}{owner?.name ? <>{ " - " }<span style={{ color: playerColors.get(owner.id) }}>{owner.name}</span></> : ""}
                      </li>
                    );
                  })}
                </ol>
              )}
              {game.tableHistory.length > 50 && <p>Se muestran las últimas 50 jugadas.</p>}
            </section>
          )}
        </section>
        <section className="hand-panel" aria-labelledby="hand-heading">
          <div className="hand-heading">
            <h2 id="hand-heading">Tu mano <span className="hand-count">{ownHand.length}</span></h2>

          </div>
          {ownHand.length === 0 ? <p className="empty-hand">Sin cartas. Robá del mazo.</p> : (
            <ul className="hand-list">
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
        </section>
        {recoveryPending && <p className="game-notice" role="status">La partida está pausada hasta resolver la penalización pendiente de recuperación.</p>}
      </section>
      <PendingProposals game={game} currentPlayerId={player.id} onAction={onAction} />
    </main>
  );
}
