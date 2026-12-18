import React from "react";
import { cardLabel } from "../api";

export function PlayingCard({ card, onClick, disabled = false }) {
  const suitSymbols = {
    oros: "♦",
    copas: "♥",
    espadas: "♠",
    bastos: "♣"
  };
  return (
    <button type="button" disabled={disabled || !onClick} onClick={onClick} aria-label={cardLabel(card)}>
      <span>{card.value}</span>
      <span aria-hidden="true"> {suitSymbols[card.suit]}</span>
      <span> {card.suit}</span>
    </button>
  );
}
