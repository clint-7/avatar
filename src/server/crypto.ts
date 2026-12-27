import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataBackend, supabaseServiceKey, supabaseUrl } from "./env";

export function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  }).toString("hex");
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expected = Buffer.from(parts[5], "hex");
    const actual = scryptSync(password, salt, expected.length, { N, r, p, maxmem: 64 * 1024 * 1024 });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function hmacHex(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

const secretHolder = globalThis as unknown as { __ascendSigningSecret?: string };

/**
 * Secret for signing short-lived local evidence URLs.
 * Priority: EVIDENCE_SIGNING_SECRET env → derived from Supabase service key (Postgres/Supabase mode)
 * → persisted random file in local mode. Never sent to the browser.
 */
export function getSigningSecret(): string {
  if (process.env.EVIDENCE_SIGNING_SECRET) return process.env.EVIDENCE_SIGNING_SECRET;
  if (secretHolder.__ascendSigningSecret) return secretHolder.__ascendSigningSecret;

  let secret: string;
  if (dataBackend() === "postgres" && supabaseServiceKey()) {
    secret = sha256Hex(`ascend-evidence:${supabaseUrl()}:${supabaseServiceKey()}`);
  } else if (process.env.ASCEND_DB_PATH === ":memory:") {
    secret = "ascend-ephemeral-test-signing-secret";
  } else {
    const dir = path.join(process.cwd(), "data");
    const file = path.join(dir, ".signing-secret");
    try {
      if (fs.existsSync(file)) {
        secret = fs.readFileSync(file, "utf8").trim();
      } else {
        fs.mkdirSync(dir, { recursive: true });
        secret = randomBytes(32).toString("hex");
        fs.writeFileSync(file, secret, { encoding: "utf8", mode: 0o600 });
      }
    } catch {
      secret = "ascend-fallback-signing-secret-change-me";
    }
  }
  secretHolder.__ascendSigningSecret = secret;
  return secret;
}
