import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../../src/server.mjs";
import { Script } from "node:vm";
import { io as createSocket } from "socket.io-client";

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

test("serves the React application shell and compiled browser entry point", async () => {
  const response = await fetch(baseUrl);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /id="root"/);
  assert.match(body, /<script type="module" crossorigin src="\/assets\/[^"]+\.js"><\/script>/);
  assert.doesNotMatch(body, /<style|\.css/);

  const scriptPath = body.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(scriptPath);
  const bundleResponse = await fetch(baseUrl + scriptPath);
  const bundle = await bundleResponse.text();
  assert.equal(bundleResponse.status, 200);
  assert.match(bundle, /Crear una sala/);
  assert.match(bundle, /Proponer penalización/);
  assert.match(bundle, /Finalizar partida/);

  const mainResponse = await fetch(`${baseUrl}/main.ts`);
  const main = await mainResponse.text();
  assert.equal(mainResponse.status, 200);
  assert.match(main, /getSessionToken/);

  const sessionResponse = await fetch(`${baseUrl}/hooks/useSession.ts`);
  const session = await sessionResponse.text();
  assert.equal(sessionResponse.status, 200);
  assert.match(session, /localStorage\.getItem/);
});

test("creates and retrieves a game", async () => {
  const game = await createTestGame();

  assert.equal(game.players.length, 2);
  assert.deepEqual(game.players.map((player) => player.hand.length), [2, 2]);
  assert.equal(game.deckSize, 44);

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
  const game = await createTestGame(5);
  await act(game.id, { type: "draw-card", playerId: "p2", count: 6 });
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

function nextSocketEvent(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

async function connectRoomSocket(socket) {
  const connected = nextSocketEvent(socket, "connect");
  socket.connect();
  await connected;
}

async function connectRoomSocketFailure(socket) {
  return new Promise((resolve) => {
    socket.once("connect_error", resolve);
    socket.connect();
  });
}

async function createRealtimeRoom() {
  const response = await fetch(`${baseUrl}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Realtime Host",
      config: { deckMode: "non-repeating", initialHandSize: 2 }
    })
  });
  assert.equal(response.status, 201);
  const host = await response.json();
  const joinedResponse = await fetch(`${baseUrl}/api/rooms/${host.room.code}/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Realtime Guest" })
  });
  assert.equal(joinedResponse.status, 200);
  const guest = await joinedResponse.json();
  const startResponse = await fetch(`${baseUrl}/api/rooms/${host.room.id}/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${host.token}` }
  });
  assert.equal(startResponse.status, 201);
  return { host, guest, game: (await startResponse.json()).game };
}

function createRealtimeSocket(roomId, token) {
  return createSocket(baseUrl, {
    autoConnect: false,
    transports: ["websocket"],
    auth: { roomId, token }
  });
}

test("synchronizes public and private game state over authenticated room sockets", async () => {
  const { host, guest, game } = await createRealtimeRoom();
  const hostSocket = createRealtimeSocket(host.room.id, host.token);
  const guestSocket = createRealtimeSocket(host.room.id, guest.token);

  try {
    const hostStatePromise = nextSocketEvent(hostSocket, "game:state");
    await connectRoomSocket(hostSocket);
    const hostState = await hostStatePromise;
    assert.equal(hostState.public.id, game.id);
    assert.equal(hostState.private.playerId, host.player.id);
    assert.equal(hostState.private.hand.length, 2);
    assert.equal(hostState.public.deckSize, 44);
    assert.ok(hostState.public.players.every((player) => !("hand" in player)));

    const presencePromise = nextSocketEvent(hostSocket, "room:presence");
    const guestStatePromise = nextSocketEvent(guestSocket, "game:state");
    await connectRoomSocket(guestSocket);
    const guestState = await guestStatePromise;
    const presence = await presencePromise;
    assert.equal(guestState.private.playerId, guest.player.id);
    assert.equal(guestState.private.hand.length, 2);
    assert.ok(guestState.public.players.every((player) => !("hand" in player)));
    assert.equal(presence.players.find((player) => player.id === host.player.id).connected, true);
    assert.equal(presence.players.find((player) => player.id === guest.player.id).connected, true);

    const guestCard = guestState.private.hand[0];
    const hostUpdatePromise = nextSocketEvent(hostSocket, "game:state");
    const guestUpdatePromise = nextSocketEvent(guestSocket, "game:state");
    const result = await guestSocket.emitWithAck("game:action", {
      type: "play-card",
      playerId: guest.player.id,
      card: guestCard
    });
    assert.deepEqual(result, { ok: true });
    const [hostUpdate, guestUpdate] = await Promise.all([hostUpdatePromise, guestUpdatePromise]);
    assert.equal(guestUpdate.public.players.find((player) => player.id === guest.player.id).handCount, 1);
    assert.equal(hostUpdate.public.players.find((player) => player.id === guest.player.id).handCount, 1);
    assert.equal(hostUpdate.public.tableCardPlayerId, guest.player.id);
    assert.equal(hostUpdate.public.deckSize, 45);
    assert.deepEqual(hostUpdate.private.hand, hostState.private.hand);

    const hostDrawStatePromise = nextSocketEvent(hostSocket, "game:state");
    const guestDrawStatePromise = nextSocketEvent(guestSocket, "game:state");
    const drawResult = await hostSocket.emitWithAck("game:action", {
      type: "draw-card",
      playerId: host.player.id
    });
    assert.deepEqual(drawResult, { ok: true });
    const [hostDrawState, guestDrawState] = await Promise.all([hostDrawStatePromise, guestDrawStatePromise]);
    assert.equal(hostDrawState.private.hand.length, 3);
    assert.equal(guestDrawState.private.hand.length, 1);
    assert.equal(guestDrawState.public.deckSize, 44);

    const forbidden = await hostSocket.emitWithAck("game:action", {
      type: "play-card",
      playerId: guest.player.id,
      card: guestCard
    });
    assert.equal(forbidden.ok, false);
    assert.match(forbidden.error, /another player/);

    const disconnectedPresencePromise = nextSocketEvent(hostSocket, "room:presence");
    guestSocket.disconnect();
    const disconnectedPresence = await disconnectedPresencePromise;
    assert.equal(disconnectedPresence.players.find((player) => player.id === guest.player.id).connected, false);

    const recoveredStatePromise = nextSocketEvent(guestSocket, "game:state");
    await connectRoomSocket(guestSocket);
    const recoveredState = await recoveredStatePromise;
    assert.equal(recoveredState.private.playerId, guest.player.id);
    assert.equal(recoveredState.private.hand.length, 1);
    assert.equal(recoveredState.public.tableCardPlayerId, guest.player.id);

    const concurrent = await Promise.all([
      hostSocket.emitWithAck("game:action", {
        type: "play-card",
        playerId: host.player.id,
        card: hostState.private.hand[0]
      }),
      guestSocket.emitWithAck("game:action", {
        type: "play-card",
        playerId: guest.player.id,
        card: recoveredState.private.hand[0]
      })
    ]);
    assert.ok(concurrent.every((response) => response.ok));

    const finalResponse = await fetch(`${baseUrl}/api/games/${game.id}`, {
      headers: { authorization: `Bearer ${host.token}` }
    });
    assert.equal(finalResponse.status, 200);
    const finalState = await finalResponse.json();
    assert.deepEqual(finalState.players.map((player) => player.handCount), [2, 0]);
    assert.equal(finalState.tableHistory.length, 4);

    const restUpdatePromise = nextSocketEvent(guestSocket, "game:state");
    const restAction = await fetch(baseUrl + "/api/games/" + game.id + "/actions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + host.token
      },
      body: JSON.stringify({
        type: "play-card",
        playerId: host.player.id,
        card: finalState.players[0].hand[0]
      })
    });
    assert.equal(restAction.status, 200);
    const restUpdate = await restUpdatePromise;
    assert.equal(restUpdate.public.tableHistory.length, 5);
    assert.equal(restUpdate.public.tableCardPlayerId, host.player.id);
  } finally {
    hostSocket.disconnect();
    guestSocket.disconnect();
  }
});

test("rejects invalid guest tokens and sockets joining rooms they do not belong to", async () => {
  const { host } = await createRealtimeRoom();
  const invalid = createRealtimeSocket(host.room.id, "invalid-token");
  const otherRoom = createRealtimeSocket("00000000-0000-4000-8000-000000000000", host.token);

  try {
    const invalidError = await connectRoomSocketFailure(invalid);
    assert.match(invalidError.message, /Invalid|belong/);
    const roomError = await connectRoomSocketFailure(otherRoom);
    assert.match(roomError.message, /belong/);
  } finally {
    invalid.disconnect();
    otherRoom.disconnect();
  }
});

test("serializes socket actions across separate server instances", async () => {
  if (!process.env.DATABASE_URL) return;
  const { host, guest, game } = await createRealtimeRoom();
  const secondServer = await createApp();
  await secondServer.listen({ port: 0, host: "127.0.0.1" });
  const secondAddress = secondServer.server.address();
  if (!secondAddress || typeof secondAddress === "string") throw new Error("Second test server did not bind to a TCP port");
  const secondBaseUrl = "http://127.0.0.1:" + secondAddress.port;
  const hostSocket = createRealtimeSocket(host.room.id, host.token);
  const guestSocket = createSocket(secondBaseUrl, {
    autoConnect: false,
    transports: ["websocket"],
    auth: { roomId: host.room.id, token: guest.token }
  });

  try {
    const hostStatePromise = nextSocketEvent(hostSocket, "game:state");
    const guestStatePromise = nextSocketEvent(guestSocket, "game:state");
    await Promise.all([connectRoomSocket(hostSocket), connectRoomSocket(guestSocket)]);
    const [hostState, guestState] = await Promise.all([hostStatePromise, guestStatePromise]);
    const results = await Promise.all([
      hostSocket.emitWithAck("game:action", {
        type: "play-card",
        playerId: host.player.id,
        card: hostState.private.hand[0]
      }),
      guestSocket.emitWithAck("game:action", {
        type: "play-card",
        playerId: guest.player.id,
        card: guestState.private.hand[0]
      })
    ]);
    assert.ok(results.every((result) => result.ok));

    const response = await fetch(baseUrl + "/api/games/" + game.id, {
      headers: { authorization: "Bearer " + host.token }
    });
    assert.equal(response.status, 200);
    const finalState = await response.json();
    assert.deepEqual(finalState.players.map((player) => player.handCount), [1, 1]);
    assert.equal(finalState.tableHistory.length, 3);
  } finally {
    hostSocket.disconnect();
    guestSocket.disconnect();
    await secondServer.close();
  }
});
