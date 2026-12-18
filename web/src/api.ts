export async function request(path, options = {}, token = null) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...options.headers
    }
  });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(result?.error ?? "La solicitud no se pudo completar");
  return result;
}

export function cardLabel(card) {
  const suits = {
    oros: "oros",
    copas: "copas",
    espadas: "espadas",
    bastos: "bastos"
  };
  return card.value + " de " + suits[card.suit];
}

export function gameFromSnapshot(snapshot) {
  return {
    ...snapshot.public,
    hand: snapshot.private.hand
  };
}

export function gameFromHttp(game, playerId) {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return {
    ...game,
    hand: player?.hand ?? []
  };
}
