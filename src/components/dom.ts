import { SUIT_LABELS } from "../data/cards.ts";

export function node(tag, content) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  return element;
}

export function cardName(card) {
  return card.value + " de " + SUIT_LABELS[card.suit];
}
