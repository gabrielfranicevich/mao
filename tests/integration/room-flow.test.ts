import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../../src/server.mjs";

const server = await createApp();
await server.listen({ port: 0, host: "127.0.0.1" });
const address = server.server.address();
if (!address || typeof address === "string") throw new Error("Test server did not bind to a TCP port");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await server.close();
});

async function createRoom(name, deviceIdentityId = "a1a1a1a1-1111-4111-8111-a1a1a1a1a1a1") {
  const response = await fetch(`${baseUrl}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, config: { deckMode: "non-repeating" }, deviceIdentityId })
  });
  assert.equal(response.status, 201);
  return response.json();
}

async function joinRoom(code, name, deviceIdentityId = "b2b2b2b2-2222-4222-8222-b2b2b2b2b2b2") {
  const response = await fetch(`${baseUrl}/api/rooms/${code}/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, deviceIdentityId })
  });
  assert.equal(response.status, 200);
  return response.json();
}

test("lists waiting rooms and serves invitation links", async () => {
  const host = await createRoom("Host");
  const response = await fetch(`${baseUrl}/api/rooms`);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.ok(result.rooms.some((room) => room.id === host.room.id && room.playerCount === 1));
  assert.equal(host.room.config.initialHandSize, 5);
  assert.equal(Object.hasOwn(host.player, "deviceIdentityId"), false);

  const invite = await fetch(`${baseUrl}/${host.room.code}`);
  assert.equal(invite.status, 200);
  assert.match(await invite.text(), /id="root"/);
});

test("local device identity is metadata and does not authenticate guest sessions", async () => {
  const identityId = "c3c3c3c3-3333-4333-8333-c3c3c3c3c3c3";
  const host = await createRoom("Identity Host", identityId);

  const unauthenticated = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
    headers: { "x-device-identity": identityId }
  });
  assert.equal(unauthenticated.status, 401);

  const authenticated = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(authenticated.status, 200);
  const state = await authenticated.json();
  assert.equal(Object.hasOwn(state.player, "deviceIdentityId"), false);
});

test("host can remove a waiting player and removed sessions are invalidated", async () => {
  const host = await createRoom("Host");
  const guest = await joinRoom(host.room.code, "Guest");
  const forbidden = await fetch(`${baseUrl}/api/rooms/${host.room.id}/players/${host.player.id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${guest.token}` }
  });
  assert.equal(forbidden.status, 409);

  const removed = await fetch(`${baseUrl}/api/rooms/${host.room.id}/players/${guest.player.id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(removed.status, 200);
  const roomResponse = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
    headers: { authorization: `Bearer ${host.token}` }
  });
  const room = await roomResponse.json();
  assert.equal(room.room.players.length, 1);

  const invalidated = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
    headers: { authorization: `Bearer ${guest.token}` }
  });
  assert.equal(invalidated.status, 401);
});

test("transfers host ownership to the first remaining player when the host leaves", async () => {
  const host = await createRoom("Host");
  const guest = await joinRoom(host.room.code, "Guest");
  const third = await joinRoom(host.room.code, "Third");

  const left = await fetch(`${baseUrl}/api/rooms/${host.room.id}/leave`, {
    method: "POST",
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(left.status, 200);

  const roomResponse = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
    headers: { authorization: `Bearer ${guest.token}` }
  });
  const room = await roomResponse.json();
  assert.equal(room.room.hostPlayerId, guest.player.id);
  assert.deepEqual(room.room.players.map((player) => player.id), [guest.player.id, third.player.id]);

  const oldHost = await fetch(`${baseUrl}/api/rooms/${host.room.id}`, {
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(oldHost.status, 401);
});

test("leaving an active game removes the player without ending the game while another player remains", async () => {
  const host = await createRoom("Host");
  const guest = await joinRoom(host.room.code, "Guest");
  const startedResponse = await fetch(`${baseUrl}/api/rooms/${host.room.id}/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(startedResponse.status, 201);
  const started = await startedResponse.json();

  const left = await fetch(`${baseUrl}/api/rooms/${host.room.id}/leave`, {
    method: "POST",
    headers: { authorization: `Bearer ${guest.token}` }
  });
  assert.equal(left.status, 200);

  const gameResponse = await fetch(`${baseUrl}/api/games/${started.game.id}`, {
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(gameResponse.status, 200);
  const game = await gameResponse.json();
  assert.equal(game.players.length, 1);
  assert.equal(game.status, "active");
  assert.equal(game.players[0].id, host.player.id);
});
