import assert from "node:assert/strict";
import test from "node:test";
import { getContextualPlayerActions } from "../../src/services/players/player-actions.ts";

test("offers penalty for every other player", () => {
  assert.deepEqual(getContextualPlayerActions({ id: "p2", handCount: 1 }, "p1", 5), ["penalty"]);
});

test("offers apiadarse only above twice the initial hand size", () => {
  assert.deepEqual(getContextualPlayerActions({ id: "p2", handCount: 10 }, "p1", 5), ["penalty"]);
  assert.deepEqual(getContextualPlayerActions({ id: "p2", handCount: 11 }, "p1", 5), ["penalty", "card-return"]);
});

test("does not offer contextual actions for the current player", () => {
  assert.deepEqual(getContextualPlayerActions({ id: "p1", handCount: 20 }, "p1", 5), []);
});
