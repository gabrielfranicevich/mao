import assert from "node:assert/strict";
import test from "node:test";
import {
  getOrCreateLocalIdentity,
  regenerateLocalIdentity
} from "../../src/hooks/identity/useLocalIdentity.ts";

const firstId = "a1a1a1a1-1111-4111-8111-a1a1a1a1a1a1";
const secondId = "b2b2b2b2-2222-4222-8222-b2b2b2b2b2b2";

function makeStorage(initialValue: string | null = null) {
  const values = new Map<string, string>();
  if (initialValue !== null) values.set("mao-local-identity", initialValue);
  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    }
  };
}

test("creates and persists a UUID when no local identity exists", () => {
  const storage = makeStorage();

  const identityId = getOrCreateLocalIdentity(storage, () => firstId);

  assert.equal(identityId, firstId);
  assert.equal(storage.getItem("mao-local-identity"), firstId);
});

test("reuses a valid local identity across application starts", () => {
  const storage = makeStorage(firstId);

  const identityId = getOrCreateLocalIdentity(storage, () => secondId);

  assert.equal(identityId, firstId);
  assert.equal(storage.getItem("mao-local-identity"), firstId);
});

test("replaces an invalid stored identity with a new UUID", () => {
  const storage = makeStorage("not-a-uuid");

  const identityId = getOrCreateLocalIdentity(storage, () => secondId);

  assert.equal(identityId, secondId);
  assert.equal(storage.getItem("mao-local-identity"), secondId);
});

test("regenerates and persists a different local identity", () => {
  const storage = makeStorage(firstId);

  const identityId = regenerateLocalIdentity(storage, () => secondId);

  assert.equal(identityId, secondId);
  assert.equal(storage.getItem("mao-local-identity"), secondId);
});

test("rejects invalid UUIDs returned by the identity generator", () => {
  const storage = makeStorage();

  assert.throws(() => getOrCreateLocalIdentity(storage, () => "invalid"), /must return a UUID/);
  assert.equal(storage.getItem("mao-local-identity"), null);
});
