import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../../src/server.mjs";

process.env.NODE_ENV = "production";
delete process.env.MAO_ENABLE_DIRECT_GAMES;

const server = await createApp();
await server.listen({ port: 0, host: "127.0.0.1" });
const address = server.server.address();

if (!address || typeof address === "string") {
  throw new Error("Test server did not bind to a TCP port");
}

const baseUrl = "http://127.0.0.1:" + address.port;

after(async () => {
  await server.close();
});

test("disables direct game creation in production", async () => {
  const response = await fetch(baseUrl + "/api/games", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      players: [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob" }],
      config: { deckMode: "random" }
    })
  });

  assert.equal(response.status, 404);
});

test("serves the React application shell and compiled browser bundle without styles", async () => {
  const response = await fetch(baseUrl);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /id="root"/);
  assert.match(body, /<script type="module" crossorigin src="\/assets\/[^"]+\.js"><\/script>/);
  assert.doesNotMatch(body, /<style|\.css/);

  const scriptPath = body.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(scriptPath);
  const bundleResponse = await fetch(baseUrl + scriptPath);
  assert.equal(bundleResponse.status, 200);
  const bundle = await bundleResponse.text();
  assert.match(bundle, /Nombre/);
  assert.match(bundle, /Configuración de creación/);
  assert.match(bundle, /Partidas disponibles/);
  assert.match(bundle, /mao-player-name/);
  assert.match(bundle, /Código de partida/);
  assert.doesNotMatch(bundle, /Identidad local|Regenerar identidad local/);
});
