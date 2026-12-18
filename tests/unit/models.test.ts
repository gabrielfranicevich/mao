import assert from "node:assert/strict";
import test from "node:test";
import { createPlayer } from "../../src/services/game/models.ts";

test("creates a player with an empty hand", () => {
  assert.deepEqual(createPlayer({ id: "p1", name: "Alice" }), { id: "p1", name: "Alice", hand: [] });
});

test("trims player identity fields", () => {
  assert.deepEqual(createPlayer({ id: " p1 ", name: " Alice " }), { id: "p1", name: "Alice", hand: [] });
});

test("rejects empty player ids and names", () => {
  assert.throws(() => createPlayer({ id: " ", name: "Alice" }), TypeError);
  assert.throws(() => createPlayer({ id: "p1", name: " " }), TypeError);
});
