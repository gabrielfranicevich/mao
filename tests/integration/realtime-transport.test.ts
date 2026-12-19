import assert from "node:assert/strict";
import { after, test } from "node:test";
import { io } from "socket.io-client";
import { createApp } from "../../src/server.mjs";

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

async function createRoom(name) {
  const response = await fetch(baseUrl + "/api/rooms", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name,
      config: { deckMode: "non-repeating", initialHandSize: 2 }
    })
  });
  assert.equal(response.status, 201);
  return response.json();
}

function waitForEvent(socket, event) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Timed out waiting for " + event)), 3000);
    socket.once(event, (payload) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

function createSocket(session, transports = ["polling"]) {
  return io(baseUrl, {
    autoConnect: false,
    auth: { token: session.token, roomId: session.room.id },
    transports,
    tryAllTransports: true,
    reconnection: false
  });
}

async function startRoom(host, guestName) {
  const joinResponse = await fetch(baseUrl + "/api/rooms/" + host.room.code + "/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: guestName })
  });
  assert.equal(joinResponse.status, 200);
  const guest = await joinResponse.json();

  const startResponse = await fetch(baseUrl + "/api/rooms/" + host.room.id + "/start", {
    method: "POST",
    headers: { authorization: "Bearer " + host.token }
  });
  assert.equal(startResponse.status, 201);
  return { guest, started: await startResponse.json() };
}

test("synchronizes presence and game actions over HTTP long-polling", async () => {
  const host = await createRoom("Polling host");
  const { guest, started } = await startRoom(host, "Polling guest");
  const hostSocket = createSocket(host);
  const guestSocket = createSocket(guest);

  try {
    const hostInitialState = waitForEvent(hostSocket, "game:state");
    hostSocket.connect();
    const hostSnapshot = await hostInitialState;
    assert.equal(hostSnapshot.private.playerId, host.player.id);
    assert.equal(hostSnapshot.private.hand.length, 2);

    const hostPresence = waitForEvent(hostSocket, "room:presence");
    const guestInitialState = waitForEvent(guestSocket, "game:state");
    guestSocket.connect();
    const guestSnapshot = await guestInitialState;
    const presence = await hostPresence;

    assert.equal(guestSnapshot.private.playerId, guest.player.id);
    assert.equal(presence.players.find((player) => player.id === host.player.id).connected, true);
    assert.equal(presence.players.find((player) => player.id === guest.player.id).connected, true);

    const hostUpdate = waitForEvent(hostSocket, "game:state");
    const guestUpdate = waitForEvent(guestSocket, "game:state");
    const result = await guestSocket.emitWithAck("game:action", {
      type: "play-card",
      playerId: guest.player.id,
      card: guestSnapshot.private.hand[0]
    });

    assert.deepEqual(result, { ok: true });
    const [hostState, guestState] = await Promise.all([hostUpdate, guestUpdate]);
    assert.equal(hostState.public.players.find((player) => player.id === guest.player.id).handCount, 1);
    assert.equal(guestState.public.tableCardPlayerId, guest.player.id);
    assert.equal(hostState.public.id, started.game.id);
    assert.equal(hostSocket.io.engine.transport.name, "polling");
    assert.equal(guestSocket.io.engine.transport.name, "polling");
  } finally {
    hostSocket.disconnect();
    guestSocket.disconnect();
  }
});

test("uses WebSocket for low-latency draws and sends private updates to each player", async () => {
  const host = await createRoom("WebSocket host");
  const { guest } = await startRoom(host, "WebSocket guest");
  const hostSocket = createSocket(host, ["websocket", "polling"]);
  const guestSocket = createSocket(guest, ["websocket", "polling"]);

  try {
    const hostInitialState = waitForEvent(hostSocket, "game:state");
    hostSocket.connect();
    const hostSnapshot = await hostInitialState;

    const guestInitialState = waitForEvent(guestSocket, "game:state");
    guestSocket.connect();
    const guestSnapshot = await guestInitialState;

    assert.equal(hostSocket.io.engine.transport.name, "websocket");
    assert.equal(guestSocket.io.engine.transport.name, "websocket");

    const hostUpdate = waitForEvent(hostSocket, "game:state");
    const guestUpdate = waitForEvent(guestSocket, "game:state");
    const result = await guestSocket.emitWithAck("game:action", {
      type: "draw-card",
      playerId: guest.player.id,
      count: 1
    });

    assert.deepEqual(result, { ok: true });
    const [hostState, guestState] = await Promise.all([hostUpdate, guestUpdate]);
    assert.equal(guestState.private.hand.length, guestSnapshot.private.hand.length + 1);
    assert.equal(hostState.public.players.find((player) => player.id === guest.player.id).handCount, guestSnapshot.private.hand.length + 1);
    assert.equal(hostState.private.hand.length, hostSnapshot.private.hand.length);
  } finally {
    hostSocket.disconnect();
    guestSocket.disconnect();
  }
});


test("finishes a game only after every player disconnects", async () => {
  const host = await createRoom("Disconnect host");
  const { guest, started } = await startRoom(host, "Disconnect guest");
  const hostSocket = createSocket(host, ["websocket"]);
  const guestSocket = createSocket(guest, ["websocket"]);

  try {
    const hostInitialState = waitForEvent(hostSocket, "game:state");
    hostSocket.connect();
    await hostInitialState;

    const guestInitialState = waitForEvent(guestSocket, "game:state");
    guestSocket.connect();
    await guestInitialState;

    guestSocket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const whileHostConnected = await fetch(baseUrl + "/api/games/" + started.game.id, {
      headers: { authorization: "Bearer " + host.token }
    });
    assert.equal((await whileHostConnected.json()).status, "active");

    hostSocket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const afterEveryoneLeft = await fetch(baseUrl + "/api/games/" + started.game.id, {
      headers: { authorization: "Bearer " + host.token }
    });
    assert.equal((await afterEveryoneLeft.json()).status, "finished");
  } finally {
    hostSocket.disconnect();
    guestSocket.disconnect();
  }
});
