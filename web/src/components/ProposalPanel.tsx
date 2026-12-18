import React, { useState } from "react";

export function ProposalPanel({ game, currentPlayerId, onAction }) {
  const [penaltyTarget, setPenaltyTarget] = useState("");
  const [penaltyCount, setPenaltyCount] = useState(1);
  const [recoverPlayedCard, setRecoverPlayedCard] = useState(false);
  const [returnTarget, setReturnTarget] = useState("");
  const [percentage, setPercentage] = useState("");

  const otherPlayers = game.players.filter((player) => player.id !== currentPlayerId);
  const minimumHandSize = game.config.initialHandSize * 2;
  const eligibleTargets = game.players.filter((player) => player.handCount > minimumHandSize);

  function proposePenalty(event) {
    event.preventDefault();
    if (!penaltyTarget) return;
    onAction({
      type: "propose-penalty",
      proposerId: currentPlayerId,
      targetPlayerId: penaltyTarget,
      count: Number(penaltyCount),
      recoverPlayedCard
    });
  }

  function proposeReturn(event) {
    event.preventDefault();
    if (!returnTarget || percentage === "") return;
    onAction({
      type: "propose-card-return",
      proposerId: currentPlayerId,
      targetPlayerId: returnTarget,
      percentage: Number(percentage)
    });
  }

  return (
    <section aria-labelledby="proposals-heading">
      <h2 id="proposals-heading">Propuestas</h2>
      <section>
        <h3>Proponer penalización</h3>
        <form onSubmit={proposePenalty}>
          <p>
            <label>
              Jugador penalizado
              <select value={penaltyTarget} onChange={(event) => setPenaltyTarget(event.target.value)} required>
                <option value="">Elegir jugador</option>
                {otherPlayers.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
              </select>
            </label>
          </p>
          <p>
            <label>
              Cantidad de cartas
              <input type="number" min="1" max="1000" value={penaltyCount} onChange={(event) => setPenaltyCount(event.target.value)} required />
            </label>
          </p>
          <p>
            <label>
              <input type="checkbox" checked={recoverPlayedCard} onChange={(event) => setRecoverPlayedCard(event.target.checked)} />
              Recuperar también la última carta jugada por ese jugador, si está disponible
            </label>
          </p>
          <button type="submit" disabled={otherPlayers.length === 0}>Proponer penalización</button>
        </form>
      </section>
      <section>
        <h3>Apiadarse</h3>
        <p>Disponible cuando un jugador tiene más de {minimumHandSize} cartas (el doble de la mano inicial).</p>
        <form onSubmit={proposeReturn}>
          <p>
            <label>
              Jugador
              <select value={returnTarget} onChange={(event) => setReturnTarget(event.target.value)} required>
                <option value="">Elegir jugador</option>
                {eligibleTargets.map((player) => <option key={player.id} value={player.id}>{player.name} ({player.handCount})</option>)}
              </select>
            </label>
          </p>
          <p>
            <label>
              Porcentaje de cartas a devolver
              <input type="number" min="0.01" max="100" step="any" value={percentage} onChange={(event) => setPercentage(event.target.value)} required />
            </label>
          </p>
          <button type="submit" disabled={eligibleTargets.length === 0}>Proponer apiadarse</button>
        </form>
      </section>
      <section>
        <h3>Propuestas pendientes y anteriores</h3>
        {game.proposals.length === 0 ? <p>No hay propuestas.</p> : (
          <ul>
            {game.proposals.map((proposal) => {
              const proposer = game.players.find((player) => player.id === proposal.proposerId);
              const target = game.players.find((player) => player.id === proposal.targetPlayerId);
              const eligible = proposal.kind === "penalty"
                ? [proposal.proposerId, proposal.targetPlayerId]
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
                    {" Estado: "}{proposal.status}.
                  </p>
                  <p>
                    Votos: {Object.keys(proposal.votes).length}/{eligible.length}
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
