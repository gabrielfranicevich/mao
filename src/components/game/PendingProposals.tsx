import React from "react";
import { createPortal } from "react-dom";

export function PendingProposals({ game, currentPlayerId, onAction }) {
  const pending = game.proposals.filter((proposal) => {
    if (proposal.status !== "pending") return false;
    const eligible = proposal.kind === "penalty"
      ? [proposal.targetPlayerId]
      : game.players.map((player) => player.id);
    return eligible.includes(currentPlayerId) && !Object.hasOwn(proposal.votes, currentPlayerId);
  });

  if (pending.length === 0) return null;

  return createPortal(
    <aside className="pending-proposals-popover" data-player-context aria-label="Propuestas que requieren tu respuesta">
      {pending.map((proposal) => {
        const proposer = game.players.find((player) => player.id === proposal.proposerId);
        const target = game.players.find((player) => player.id === proposal.targetPlayerId);
        const summary = proposal.kind === "penalty"
          ? "Penalización de " + proposal.count + " cartas"
          : "Apiadarse: devolver el " + proposal.percentage + "%";
        return (
          <section key={proposal.id}>
            <p><strong>{summary}</strong></p>
            <p>{proposer?.name ?? "Jugador"} propone a {target?.name ?? "jugador"}.</p>
            <div>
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
            </div>
          </section>
        );
      })}
    </aside>,
    document.body
  );
}
