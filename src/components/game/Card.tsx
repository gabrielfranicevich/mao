import React from "react";
import { cardLabel } from "../../services/api";
import { cardImagePath } from "../../services/cards/card-assets";

export function PlayingCard({ card, onClick, disabled = false }) {
  return (
    <button
      className="playing-card"
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={onClick ? "Jugar " + cardLabel(card) : cardLabel(card)}
    >
      <img className="card-artwork" src={cardImagePath(card)} alt="" draggable="false" />
    </button>
  );
}
