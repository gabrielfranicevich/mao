import React from "react";
import { cardLabel } from "../../services/api";

export function PlayingCard({ card, onClick, onDoubleClick, disabled = false, selected = false }) {
  const suitSymbols = {
    oros: "♦",
    copas: "♥",
    espadas: "♠",
    bastos: "♣"
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      aria-label={cardLabel(card)}
      aria-pressed={selected}
    >
      <span>{card.value}</span>
      <span aria-hidden="true"> {suitSymbols[card.suit]}</span>
      <span> {card.suit}</span>
    </button>
  );
}
