import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../../src/server.mjs";
import { Script } from "node:vm";

const server = createApp();

await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", resolve);
});

const address = server.address();

if (!address || typeof address === "string") {
  throw new Error("Test server did not bind to a TCP port");
}

const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

async function createTestGame(initialHandSize = 2) {
  const response = await fetch(`${baseUrl}/api/games`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
      config: { deckMode: "non-repeating", initialHandSize }
    })
  });
  return response.json();
}

async function act(gameId, action) {
  const response = await fetch(`${baseUrl}/api/games/${gameId}/actions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(action)
  });
  return { response, game: await response.json() };
}

test("serves the unstyled playable game page", async () => {
  const response = await fetch(baseUrl);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /<h1>Mao<\/h1>/);
  assert.match(body, /id="game-form"/);
  assert.match(body, /Carta actual/);
  assert.match(body, /Proponer penalización/);
  assert.match(body, /Finalizar partida/);
  assert.doesNotMatch(body, /<style|\.css/);
});

test("creates and retrieves a game", async () => {
  const game = await createTestGame();

  assert.equal(game.players.length, 2);
  assert.deepEqual(game.players.map((player) => player.hand.length), [2, 2]);

  const response = await fetch(`${baseUrl}/api/games/${game.id}`);
  assert.deepEqual(await response.json(), game);
});

test("plays a card through the game action API", async () => {
  const game = await createTestGame();
  const card = game.players[0].hand[0];
  const result = await act(game.id, { type: "play-card", playerId: "p1", card });

  assert.equal(result.response.status, 200);
  assert.equal(result.game.players[0].hand.length, 1);
});

test("proposes and approves a penalty through the API", async () => {
  const game = await createTestGame();
  const proposed = await act(game.id, {
    type: "propose-penalty",
    proposerId: "p1",
    targetPlayerId: "p2",
    count: 2
  });
  const proposal = proposed.game.proposals[0];

  await act(game.id, { type: "vote-penalty", proposalId: proposal.id, voterId: "p1", approve: true });
  const accepted = await act(game.id, {
    type: "vote-penalty",
    proposalId: proposal.id,
    voterId: "p2",
    approve: true
  });

  assert.equal(accepted.game.players[1].hand.length, 4);
  assert.equal(accepted.game.proposals[0].status, "applied");
});

test("proposes and unanimously approves a card return", async () => {
  const game = await createTestGame(11);
  const proposed = await act(game.id, {
    type: "propose-card-return",
    proposerId: "p1",
    targetPlayerId: "p2",
    percentage: 50
  });
  const proposal = proposed.game.proposals[0];
  const result = await act(game.id, {
    type: "vote-card-return",
    proposalId: proposal.id,
    voterId: "p1",
    approve: true
  });
  const accepted = await act(game.id, {
    type: "vote-card-return",
    proposalId: proposal.id,
    voterId: "p2",
    approve: true
  });

  assert.equal(result.game.proposals[0].status, "pending");
  assert.equal(accepted.game.players[1].hand.length, 5);
  assert.equal(accepted.game.proposals[0].status, "applied");
});

test("finishes a game manually", async () => {
  const game = await createTestGame();
  const result = await act(game.id, { type: "finish", playerId: "p1" });

  assert.equal(result.game.status, "finished");
});

test("rejects invalid game setup and unknown routes", async () => {
  const invalid = await fetch(`${baseUrl}/api/games`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      players: [{ id: "p1", name: "Alice" }],
      config: { deckMode: "random" }
    })
  });

  assert.equal(invalid.status, 422);

  const missing = await fetch(`${baseUrl}/unknown`);
  assert.equal(missing.status, 404);
});

test("serves syntactically valid browser JavaScript", async () => {
  const response = await fetch(baseUrl);
  const body = await response.text();
  const scriptStart = body.indexOf('<script type="module">') + '<script type="module">'.length;
  const scriptEnd = body.indexOf('</script>', scriptStart);
  const script = body.slice(scriptStart, scriptEnd);

  assert.ok(script);
  assert.doesNotThrow(() => new Script(script));
  assert.ok(script.includes('percentage.value = ""'));
});
