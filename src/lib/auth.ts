// Browser-only account handling for the prototype: PBKDF2-hashed passwords kept
// in localStorage. This is NOT secure authentication — replace with
// POST /api/auth/register and /api/auth/login (JWT/session cookie) on the Express API.
import type { Account, Role } from "./types";

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export function randomSalt(): string {
  const a = new Uint8Array(16);
  globalThis.crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle)
    throw new Error(
      "This browser cannot hash passwords securely. Use a modern browser over HTTPS.",
    );
  const key = await subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 120_000, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(bits);
}

export async function makeAccount(
  name: string,
  email: string,
  role: Role,
  password: string,
): Promise<Account> {
  const salt = randomSalt();
  return {
    id: Math.random().toString(36).slice(2, 10),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    role,
    salt,
    hash: await hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
}

export async function verifyPassword(account: Account, password: string): Promise<boolean> {
  return (await hashPassword(password, account.salt)) === account.hash;
}
