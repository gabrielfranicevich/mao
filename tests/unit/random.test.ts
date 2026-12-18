import assert from "node:assert/strict";
import test from "node:test";
import { randomIndex } from "../../src/services/cards/random.ts";

test("maps random values to valid indexes", () => {
  assert.equal(randomIndex(48, () => 0), 0);
  assert.equal(randomIndex(48, () => 0.5), 24);
  assert.equal(randomIndex(48, () => 0.999999), 47);
});

test("rejects invalid collection lengths", () => {
  assert.throws(() => randomIndex(0, () => 0), RangeError);
  assert.throws(() => randomIndex(-1, () => 0), RangeError);
  assert.throws(() => randomIndex(1.5, () => 0), RangeError);
});

test("rejects random values outside the half-open unit interval", () => {
  for (const value of [-1, 1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => randomIndex(10, () => value), RangeError);
  }
});
