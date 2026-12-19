import React from "react";
import { cardLabel } from "../../services/api";

export function PlayingCard({ card, onClick, disabled = false }) {
  const suitSymbols = {
    oros: "◇",
    copas: "♡",
    espadas: "♤",
    bastos: "♧"
  };

  return (
    <button
      className="playing-card"
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={onClick ? "Jugar " + cardLabel(card) : cardLabel(card)}
    >
      <span className="card-value">{card.value}</span>
      <span className="card-suit" aria-hidden="true">{suitSymbols[card.suit]}</span>
      <span className="card-suit-name">{card.suit}</span>
    </button>
  );
}
