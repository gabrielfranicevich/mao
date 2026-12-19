import assert from "node:assert/strict";
import test from "node:test";
import { RoomService } from "../../src/services/rooms/room-service.ts";

test("authenticates a guest session using its opaque token", async () => {
  const service = new RoomService();
  const created = await service.create({
    name: "Alice",
    config: { deckMode: "non-repeating" }
  });

  const player = await service.authenticate(`Bearer ${created.token}`);

  assert.equal(player.id, created.player.id);
  assert.equal(player.name, "Alice");
  assert.equal([...service.sessions.keys()].includes(created.token), false);
});

test("rejects an expired guest session", async () => {
  const service = new RoomService();
  const created = await service.create({
    name: "Alice",
    config: { deckMode: "random" }
  });
  const session = [...service.sessions.values()][0]!;
  session.expiresAt = new Date(0);

  assert.equal(await service.authenticate(`Bearer ${created.token}`), null);
});

test("invalidates a guest session after its player leaves", async () => {
  const service = new RoomService();
  const created = await service.create({
    name: "Alice",
    config: { deckMode: "random" }
  });

  await service.leave(created.room.id, created.player.id);

  assert.equal(await service.authenticate(`Bearer ${created.token}`), null);
  assert.equal(await service.get(created.room.id), null);
});
