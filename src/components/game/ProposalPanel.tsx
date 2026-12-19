import React, { useEffect, useState } from "react";

export function ProposalPanel({ game, currentPlayerId, onAction, targetPlayer, actionMode, onCancel }) {
  const [penaltyCount, setPenaltyCount] = useState(1);
  const [recoverPlayedCard, setRecoverPlayedCard] = useState(false);
  const [percentage, setPercentage] = useState("");
  const canRecoverPlayedCard = targetPlayer?.id === game.tableCardPlayerId;

  useEffect(() => {
    setRecoverPlayedCard(false);
  }, [targetPlayer?.id, actionMode]);

  function proposePenalty(event) {
    event.preventDefault();
    if (!targetPlayer) return;
    onAction({
      type: "propose-penalty",
      proposerId: currentPlayerId,
      targetPlayerId: targetPlayer.id,
      count: Number(penaltyCount),
      recoverPlayedCard: recoverPlayedCard && canRecoverPlayedCard
    });
    onCancel();
  }

  function proposeReturn(event) {
    event.preventDefault();
    if (!targetPlayer || percentage === "") return;
    onAction({
      type: "propose-card-return",
      proposerId: currentPlayerId,
      targetPlayerId: targetPlayer.id,
      percentage: Number(percentage)
    });
    onCancel();
  }

  if (actionMode === "penalty" && targetPlayer) {
    return (
      <section className="proposal-form" data-player-context aria-label="Formulario de penalización">
        <h3>Penalizar a {targetPlayer.name}</h3>
        <form onSubmit={proposePenalty}>
          <label>
            Cantidad de cartas
            <input type="number" min="1" max="1000" value={penaltyCount} onChange={(event) => setPenaltyCount(event.target.value)} required />
          </label>
          {canRecoverPlayedCard && (
            <label>
              <input type="checkbox" checked={recoverPlayedCard} onChange={(event) => setRecoverPlayedCard(event.target.checked)} />
              Recuperar también la carta que acaba de jugar
            </label>
          )}
          <button type="submit">Proponer penalización</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </form>
      </section>
    );
  }

  if (actionMode === "card-return" && targetPlayer) {
    return (
      <section className="proposal-form" data-player-context aria-label="Formulario de apiadarse">
        <h3>Apiadarse de {targetPlayer.name}</h3>
        <form onSubmit={proposeReturn}>
          <label>
            Porcentaje de cartas a devolver
            <input type="number" min="0.01" max="100" step="any" value={percentage} onChange={(event) => setPercentage(event.target.value)} required />
          </label>
          <button type="submit">Proponer apiadarse</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </form>
      </section>
    );
  }

  return null;
}
