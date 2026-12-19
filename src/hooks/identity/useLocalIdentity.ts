import { useState } from "react";

const IDENTITY_KEY = "mao-local-identity";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type IdentityStorage = Pick<Storage, "getItem" | "setItem">;

function createIdentityId(generateId: () => string): string {
  const identityId = generateId();
  if (!UUID_PATTERN.test(identityId)) {
    throw new TypeError("Local identity generator must return a UUID");
  }
  return identityId;
}

export function getOrCreateLocalIdentity(
  storage: IdentityStorage,
  generateId = () => globalThis.crypto.randomUUID()
): string {
  const storedIdentity = storage.getItem(IDENTITY_KEY);
  if (storedIdentity && UUID_PATTERN.test(storedIdentity)) return storedIdentity;

  const identityId = createIdentityId(generateId);
  storage.setItem(IDENTITY_KEY, identityId);
  return identityId;
}

export function regenerateLocalIdentity(
  storage: IdentityStorage,
  generateId = () => globalThis.crypto.randomUUID()
): string {
  const identityId = createIdentityId(generateId);
  storage.setItem(IDENTITY_KEY, identityId);
  return identityId;
}

export function useLocalIdentity() {
  const [identityId, setIdentityId] = useState(() => getOrCreateLocalIdentity(window.localStorage));

  function regenerateIdentity() {
    const nextIdentityId = regenerateLocalIdentity(window.localStorage);
    setIdentityId(nextIdentityId);
    return nextIdentityId;
  }

  return { identityId, regenerateIdentity };
}
