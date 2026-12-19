import React from "react";
import { cardLabel } from "../../services/api";

export function PlayingCard({ card, onClick, disabled = false }) {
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
      aria-label={"Jugar " + cardLabel(card)}
    >
      <span>{card.value}</span>
      <span aria-hidden="true"> {suitSymbols[card.suit]}</span>
      <span> {card.suit}</span>
    </button>
  );
}
