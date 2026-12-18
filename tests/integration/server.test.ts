import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../../src/server.mjs";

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

test("serves the unstyled game setup page", async () => {
  const response = await fetch(baseUrl);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  assert.match(body, /<h1>Mao<\/h1>/);
  assert.match(body, /id="game-form"/);
  assert.doesNotMatch(body, /<style|\.css/);
});

test("creates and retrieves a game through the page API", async () => {
  const response = await fetch(`${baseUrl}/api/games`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
      config: { deckMode: "non-repeating", initialHandSize: 2 }
    })
  });
  const game = await response.json();

  assert.equal(response.status, 201);
  assert.equal(game.players.length, 2);
  assert.deepEqual(game.players.map((player) => player.hand.length), [2, 2]);

  const retrieved = await fetch(`${baseUrl}/api/games/${game.id}`);
  assert.deepEqual(await retrieved.json(), game);
});

test("rejects invalid game setup", async () => {
  const response = await fetch(`${baseUrl}/api/games`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      players: [{ id: "p1", name: "Alice" }],
      config: { deckMode: "random" }
    })
  });

  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /at least 2 players/);
});

test("exposes a health endpoint", async () => {
  const response = await fetch(`${baseUrl}/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok", service: "mao" });
});

test("returns 404 for unknown routes", async () => {
  const response = await fetch(`${baseUrl}/unknown`);

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Not found" });
});
