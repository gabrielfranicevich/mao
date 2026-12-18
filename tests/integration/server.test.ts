import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../../src/server.mjs";
import { Script } from "node:vm";

process.env.MAO_ENABLE_DIRECT_GAMES = "true";

const server = await createApp();
await server.listen({ port: 0, host: "127.0.0.1" });

const address = server.server.address();

if (!address || typeof address === "string") {
  throw new Error("Test server did not bind to a TCP port");
}

const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await server.close();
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



test("restores persisted games after creating a new server instance", async () => {
  if (!process.env.DATABASE_URL) return;
  const game = await createTestGame();
  const restarted = await createApp();
  await restarted.listen({ port: 0, host: "127.0.0.1" });
  try {
    const address = restarted.server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/games/${game.id}`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), game);
  } finally {
    await restarted.close();
  }
});

test("serializes concurrent actions against persisted game state", async () => {
  if (!process.env.DATABASE_URL) return;
  const game = await createTestGame();
  const first = game.players[0].hand[0];
  const second = game.players[1].hand[0];
  const results = await Promise.all([
    act(game.id, { type: "play-card", playerId: "p1", card: first }),
    act(game.id, { type: "play-card", playerId: "p2", card: second })
  ]);
  assert.deepEqual(results.map((result) => result.response.status), [200, 200]);
  const response = await fetch(`${baseUrl}/api/games/${game.id}`);
  const updated = await response.json();
  assert.deepEqual(updated.players.map((player) => player.hand.length), [1, 1]);
});

test("creates rooms, joins with guest sessions, and starts games", async () => {
  const createdResponse = await fetch(`${baseUrl}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Host",
      config: { deckMode: "non-repeating", initialHandSize: 3 }
    })
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.room.status, "waiting");
  assert.equal(created.room.players.length, 1);
  assert.ok(created.token);

  const unauthorized = await fetch(`${baseUrl}/api/rooms/${created.room.id}`);
  assert.equal(unauthorized.status, 401);

  const joinedResponse = await fetch(`${baseUrl}/api/rooms/${created.room.code}/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Guest" })
  });
  assert.equal(joinedResponse.status, 200);
  const joined = await joinedResponse.json();

  const roomResponse = await fetch(`${baseUrl}/api/rooms/${created.room.id}`, {
    headers: { authorization: `Bearer ${created.token}` }
  });
  const roomState = await roomResponse.json();
  assert.equal(roomState.room.players.length, 2);
  assert.equal(roomState.game, null);

  const startResponse = await fetch(`${baseUrl}/api/rooms/${created.room.id}/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${created.token}` }
  });
  assert.equal(startResponse.status, 201);
  const started = await startResponse.json();
  assert.equal(started.room.status, "active");
  assert.ok(started.game.tableCard);
  assert.deepEqual(started.game.players.map((player) => player.handCount), [3, 3]);
  assert.equal(started.game.players[1].hand.length, 0);

  const guestGameResponse = await fetch(baseUrl + "/api/games/" + started.game.id, {
    headers: { authorization: "Bearer " + joined.token }
  });
  const guestGame = await guestGameResponse.json();
  const card = guestGame.players[1].hand[0];
  const forbidden = await fetch(`${baseUrl}/api/games/${started.game.id}/actions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${created.token}`
    },
    body: JSON.stringify({ type: "play-card", playerId: joined.player.id, card })
  });
  assert.equal(forbidden.status, 403);

  const allowed = await fetch(`${baseUrl}/api/games/${started.game.id}/actions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${joined.token}`
    },
    body: JSON.stringify({ type: "play-card", playerId: joined.player.id, card })
  });
  assert.equal(allowed.status, 200);
});

test("serves the unstyled game page and browser entry point", async () => {
  const response = await fetch(baseUrl);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /<h1>Mao<\/h1>/);
  assert.match(body, /id="room-create-form"/);
  assert.match(body, /id="room-join-form"/);
  assert.match(body, /id="game-form"/);
  assert.match(body, /<script type="module" src="\/main\.ts"><\/script>/);
  assert.doesNotMatch(body, /localStorage|getSessionToken|Carta actual|Proponer penalización|Finalizar partida/);
  assert.doesNotMatch(body, /<style|\.css/);

  const mainResponse = await fetch(`${baseUrl}/main.ts`);
  const main = await mainResponse.text();
  assert.equal(mainResponse.status, 200);
  assert.match(main, /getSessionToken/);
  assert.match(main, /Carta actual/);
  assert.match(main, /Proponer penalización/);
  assert.match(main, /Finalizar partida/);

  const sessionResponse = await fetch(`${baseUrl}/hooks/useSession.ts`);
  const session = await sessionResponse.text();
  assert.equal(sessionResponse.status, 200);
  assert.match(session, /localStorage\.getItem/);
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

test("serves syntactically valid browser modules", async () => {
  const modulePaths = [
    "/main.ts",
    "/components/dom.ts",
    "/components/player-select.ts",
    "/data/cards.ts",
    "/hooks/useSession.ts",
    "/utils/api.ts"
  ];
  const modules = new Map();

  for (const path of modulePaths) {
    const response = await fetch(baseUrl + path);
    const source = await response.text();

    assert.equal(response.status, 200, `Failed to serve ${path}`);
    assert.match(response.headers.get("content-type") ?? "", /javascript/);

    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1]);
    for (const specifier of imports) {
      const resolvedPath = new URL(specifier, `http://localhost${path}`).pathname;
      assert.ok(modulePaths.includes(resolvedPath), `${path} imports unavailable module ${specifier}`);
    }

    const executableSource = source
      .replace(/^import\s+.*?;\s*$/gm, "")
      .replace(/^export\s+(?=(?:const|function|class)\b)/gm, "");

    assert.doesNotThrow(() => new Script(executableSource), path);
    modules.set(path, source);
  }

  assert.ok(modules.get("/main.ts").includes('percentage.value = ""'));
  assert.match(modules.get("/hooks/useSession.ts"), /localStorage\.getItem/);
});
