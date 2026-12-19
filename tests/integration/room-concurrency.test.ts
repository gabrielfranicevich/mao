import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../../src/server.mjs";
import { RoomService } from "../../src/services/rooms/room-service.ts";

async function withServer(run) {
  const roomService = new RoomService();
  const app = await createApp({ roomService });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const address = app.server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind to a TCP port");
  try {
    await run(`http://127.0.0.1:${address.port}`, roomService);
  } finally {
    await app.close();
  }
}

async function createRoom(baseUrl) {
  const response = await fetch(`${baseUrl}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Host",
      config: { deckMode: "non-repeating", initialHandSize: 2 }
    })
  });
  assert.equal(response.status, 201);
  return response.json();
}

test("serializes concurrent joins so duplicate names cannot enter the same room", async () => {
  await withServer(async (baseUrl) => {
    const host = await createRoom(baseUrl);
    const join = () => fetch(`${baseUrl}/api/rooms/${host.room.code}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Concurrent Guest" })
    });
    const responses = await Promise.all([join(), join()]);

    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
    const roomResponse = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
      headers: { authorization: `Bearer ${host.token}` }
    });
    const roomState = await roomResponse.json();
    assert.equal(roomState.room.players.length, 2);
    assert.equal(roomState.room.players.filter((player) => player.name === "Concurrent Guest").length, 1);
  });
});

test("serializes joining against starting so the game snapshot matches room membership", async () => {
  await withServer(async (baseUrl, roomService) => {
    const host = await createRoom(baseUrl);
    await roomService.join(host.room.code, "Existing Guest");

    const joinPromise = fetch(`${baseUrl}/api/rooms/${host.room.code}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Racing Guest" })
    });
    const startPromise = fetch(`${baseUrl}/api/rooms/${host.room.id}/start`, {
      method: "POST",
      headers: { authorization: `Bearer ${host.token}` }
    });
    const [joinResponse, startResponse] = await Promise.all([joinPromise, startPromise]);

    assert.equal(startResponse.status, 201);
    assert.ok([200, 409].includes(joinResponse.status));
    const started = await startResponse.json();
    const roomResponse = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
      headers: { authorization: `Bearer ${host.token}` }
    });
    const roomState = await roomResponse.json();
    const joined = joinResponse.status === 200;

    assert.equal(roomState.room.status, "active");
    assert.equal(started.game.players.length, roomState.room.players.length);
    assert.equal(started.game.players.some((player) => player.name === "Racing Guest"), joined);
    assert.equal(roomState.room.players.some((player) => player.name === "Racing Guest"), joined);
  });
});
