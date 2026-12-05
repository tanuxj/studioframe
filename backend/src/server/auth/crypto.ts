import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

/** 256 bits of randomness, URL-safe. Used for session cookies and email links. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Tokens are high-entropy, so a fast hash is appropriate; the DB only ever sees the hash. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// @node-rs/argon2 defaults to Argon2id with OWASP-recommended parameters.
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummy: Promise<string> | undefined;
/** Burn the same time as a real check so unknown emails are not distinguishable by timing. */
export async function verifyAgainstDummy(password: string): Promise<void> {
  dummy ??= hashPassword("studioframe-dummy-password");
  await verifyPassword(await dummy, password);
}
