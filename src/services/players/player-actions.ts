export function getContextualPlayerActions(player, currentPlayerId, initialHandSize) {
  if (!player || player.id === currentPlayerId) return [];
  const actions = ["penalty"];
  if (player.handCount > initialHandSize * 2) actions.push("card-return");
  return actions;
}
