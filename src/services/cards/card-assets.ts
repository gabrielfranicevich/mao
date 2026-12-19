const assetSuits = {
  oros: "coins",
  copas: "cups",
  espadas: "swords",
  bastos: "clubs"
} as const;

export function cardImagePath(card) {
  const suit = assetSuits[card.suit];
  const rank = String(card.value).padStart(2, "0");
  return "/cards/card_" + suit + "_" + rank + ".svg";
}
