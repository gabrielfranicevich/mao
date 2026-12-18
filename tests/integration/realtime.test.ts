import assert from "node:assert/strict";
import { after, test } from "node:test";
import { io as createSocket } from "socket.io-client";
import { createApp } from "../../src/server.mjs";

const server = await createApp();
await server.listen({ port: 0, host: "127.0.0.1" });
const address = server.server.address();
if (!address || typeof address === "string") throw new Error("Test server did not bind to a TCP port");
const baseUrl = "http://127.0.0.1:" + address.port;

after(async () => {
  await server.close();
});

function nextEvent(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

async function connectSocket(socket) {
  const connected = nextEvent(socket, "connect");
  socket.connect();
  await connected;
}

async function connectSocketFailure(socket) {
  await new Promise((resolve) => {
    socket.once("connect_error", resolve);
    socket.connect();
  });
}

async function createRoom() {
  const response = await fetch(baseUrl + "/api/rooms", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Host", config: { deckMode: "non-repeating", initialHandSize: 2 } })
  });
  assert.equal(response.status, 201);
  const host = await response.json();
  const joinedResponse = await fetch(baseUrl + "/api/rooms/" + host.room.code + "/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Guest" })
  });
  assert.equal(joinedResponse.status, 200);
  const guest = await joinedResponse.json();
  const startResponse = await fetch(baseUrl + "/api/rooms/" + host.room.id + "/start", {
    method: "POST",
    headers: { authorization: "Bearer " + host.token }
  });
  assert.equal(startResponse.status, 201);
  return { host, guest, game: (await startResponse.json()).game };
}

function createRoomSocket(roomId, token) {
  return createSocket(baseUrl, {
    autoConnect: false,
    transports: ["websocket"],
    auth: { roomId, token }
  });
}

test("authenticates room sockets and synchronizes public and private state", async () => {
  const { host, guest, game } = await createRoom();
  const hostSocket = createRoomSocket(host.room.id, host.token);
  const guestSocket = createRoomSocket(host.room.id, guest.token);

  try {
    const hostStatePromise = nextEvent(hostSocket, "game:state");
    await connectSocket(hostSocket);
    const hostState = await hostStatePromise;
    assert.equal(hostState.public.id, game.id);
    assert.equal(hostState.private.playerId, host.player.id);
    assert.equal(hostState.private.hand.length, 2);
    assert.ok(hostState.public.players.every((player) => !("hand" in player)));

    const presencePromise = nextEvent(hostSocket, "room:presence");
    const guestStatePromise = nextEvent(guestSocket, "game:state");
    await connectSocket(guestSocket);
    const guestState = await guestStatePromise;
    const presence = await presencePromise;
    assert.equal(guestState.private.playerId, guest.player.id);
    assert.equal(guestState.private.hand.length, 2);
    assert.ok(guestState.public.players.every((player) => !("hand" in player)));
    assert.equal(presence.players.find((player) => player.id === host.player.id).connected, true);
    assert.equal(presence.players.find((player) => player.id === guest.player.id).connected, true);

    const guestCard = guestState.private.hand[0];
    const hostUpdatePromise = nextEvent(hostSocket, "game:state");
    const result = await guestSocket.emitWithAck("game:action", { type: "play-card", playerId: guest.player.id, card: guestCard });
    assert.deepEqual(result, { ok: true });
    const hostUpdate = await hostUpdatePromise;
    assert.equal(hostUpdate.public.players.find((player) => player.id === guest.player.id).handCount, 1);
    assert.equal(hostUpdate.public.tableCardPlayerId, guest.player.id);
    assert.deepEqual(hostUpdate.private.hand, hostState.private.hand);

    const forbidden = await hostSocket.emitWithAck("game:action", { type: "play-card", playerId: guest.player.id, card: guestCard });
    assert.equal(forbidden.ok, false);
    assert.match(forbidden.error, /another player/);

    const disconnectedPresencePromise = nextEvent(hostSocket, "room:presence");
    guestSocket.disconnect();
    const disconnectedPresence = await disconnectedPresencePromise;
    assert.equal(disconnectedPresence.players.find((player) => player.id === guest.player.id).connected, false);

    const recoveredStatePromise = nextEvent(guestSocket, "game:state");
    await connectSocket(guestSocket);
    const recoveredState = await recoveredStatePromise;
    assert.equal(recoveredState.private.playerId, guest.player.id);
    assert.equal(recoveredState.private.hand.length, 1);
    assert.equal(recoveredState.public.tableCardPlayerId, guest.player.id);

    const hostCard = hostState.private.hand[0];
    const guestRemainingCard = recoveredState.private.hand[0];
    const concurrent = await Promise.all([
      hostSocket.emitWithAck("game:action", { type: "play-card", playerId: host.player.id, card: hostCard }),
      guestSocket.emitWithAck("game:action", { type: "play-card", playerId: guest.player.id, card: guestRemainingCard })
    ]);
    assert.ok(concurrent.every((response) => response.ok));

    const finalResponse = await fetch(baseUrl + "/api/games/" + game.id, {
      headers: { authorization: "Bearer " + host.token }
    });
    assert.equal(finalResponse.status, 200);
    const finalState = await finalResponse.json();
    assert.deepEqual(finalState.players.map((player) => player.handCount), [1, 0]);
    assert.equal(finalState.tableHistory.length, 4);
  } finally {
    hostSocket.disconnect();
    guestSocket.disconnect();
  }
});

test("rejects unauthenticated and non-member room socket connections", async () => {
  const { host } = await createRoom();
  const invalid = createRoomSocket(host.room.id, "invalid-token");
  const otherRoom = createRoomSocket("00000000-0000-4000-8000-000000000000", host.token);
  try {
    const invalidError = await connectSocketFailure(invalid);
    assert.match(invalidError.message, /Invalid|belong/);
    const roomError = await connectSocketFailure(otherRoom);
    assert.match(roomError.message, /belong/);
  } finally {
    invalid.disconnect();
    otherRoom.disconnect();
  }
});
