import React, { useEffect, useState } from "react";

function proposalStatusLabel(status) {
  return {
    pending: "pendiente",
    accepted: "aceptada",
    rejected: "rechazada",
    applied: "aplicada"
  }[status] ?? status;
}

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

  return (
    <section className="proposals-panel" aria-labelledby="proposals-heading">
      {actionMode === "penalty" && targetPlayer && (
        <section data-player-context aria-label="Formulario de penalización">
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
      )}
      {actionMode === "card-return" && targetPlayer && (
        <section data-player-context aria-label="Formulario de apiadarse">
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
      )}
      <h2 id="proposals-heading">Propuestas</h2>
      <section>
        <h3>Propuestas pendientes y anteriores</h3>
        {game.proposals.length === 0 ? <p>No hay propuestas.</p> : (
          <ul>
            {game.proposals.map((proposal) => {
              const proposer = game.players.find((player) => player.id === proposal.proposerId);
              const target = game.players.find((player) => player.id === proposal.targetPlayerId);
              const eligible = proposal.kind === "penalty"
                ? [proposal.targetPlayerId]
                : game.players.map((player) => player.id);
              const canVote = proposal.status === "pending"
                && eligible.includes(currentPlayerId)
                && !Object.hasOwn(proposal.votes, currentPlayerId);
              const summary = proposal.kind === "penalty"
                ? "Penalización de " + proposal.count + " cartas"
                : "Apiadarse: devolver el " + proposal.percentage + "%";
              return (
                <li key={proposal.id}>
                  <p>
                    {summary}: {proposer?.name ?? "Jugador"} propone a {target?.name ?? "jugador"}.
                    {" Estado: "}{proposalStatusLabel(proposal.status)}.
                  </p>
                  <p>
                    {proposal.kind === "penalty"
                      ? "Aprobación del jugador penalizado: " + (proposal.votes[proposal.targetPlayerId] === undefined ? "pendiente" : proposal.votes[proposal.targetPlayerId] ? "aceptada" : "rechazada")
                      : "Votos: " + Object.keys(proposal.votes).length + "/" + eligible.length}
                    {proposal.kind === "card-return" && proposal.returnedCount !== undefined
                      ? " · Cartas devueltas: " + proposal.returnedCount
                      : ""}
                  </p>
                  {canVote && (
                    <span>
                      <button type="button" onClick={() => onAction({
                        type: proposal.kind === "penalty" ? "vote-penalty" : "vote-card-return",
                        proposalId: proposal.id,
                        voterId: currentPlayerId,
                        approve: true
                      })}>Aprobar</button>
                      <button type="button" onClick={() => onAction({
                        type: proposal.kind === "penalty" ? "vote-penalty" : "vote-card-return",
                        proposalId: proposal.id,
                        voterId: currentPlayerId,
                        approve: false
                      })}>Rechazar</button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
