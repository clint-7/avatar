import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hmacHex, getSigningSecret, timingSafeEqualStrings } from "./crypto";
import { storageMode, supabaseServiceKey, supabaseUrl } from "./env";
import { ApiError } from "./errors";

export interface EvidenceStorage {
  readonly kind: "local" | "supabase";
  save(storagePath: string, data: Uint8Array, contentType: string): Promise<void>;
  /** Read an object server-side (used to serve access-checked avatar photos). */
  get(storagePath: string): Promise<Uint8Array | null>;
  createSignedUrl(storagePath: string, ttlSeconds: number): Promise<string>;
  delete(storagePath: string): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
}

export const EVIDENCE_BUCKET = "evidence";

// ---------------------------------------------------------------------------
// Local private storage (default data/private-evidence, never under public/)
// ---------------------------------------------------------------------------

export function localStorageRoot(): string {
  return process.env.ASCEND_STORAGE_DIR || path.join(process.cwd(), "data", "private-evidence");
}

function resolveLocalPath(storagePath: string): string {
  if (!/^[A-Za-z0-9/_.-]+$/.test(storagePath) || storagePath.includes("..")) {
    throw new ApiError(400, "INVALID_STORAGE_PATH", "Invalid storage path.");
  }
  // The private evidence root is configured at runtime, so these lookups must not
  // make Turbopack trace the whole project into the server bundle.
  const root = path.resolve(/*turbopackIgnore: true*/ localStorageRoot());
  const resolved = path.resolve(/*turbopackIgnore: true*/ root, storagePath);
  if (!resolved.startsWith(root + path.sep)) {
    throw new ApiError(400, "INVALID_STORAGE_PATH", "Invalid storage path.");
  }
  return resolved;
}

export function verifyLocalEvidenceSignature(storagePath: string, exp: string, sig: string): boolean {
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) return false;
  const expected = hmacHex(`${storagePath}:${exp}`, getSigningSecret());
  return timingSafeEqualStrings(sig, expected);
}

export function readLocalEvidenceFile(storagePath: string): Buffer | null {
  try {
    const full = resolveLocalPath(storagePath);
    if (!fs.existsSync(/*turbopackIgnore: true*/ full)) return null;
    return fs.readFileSync(/*turbopackIgnore: true*/ full);
  } catch {
    return null;
  }
}

class LocalEvidenceStorage implements EvidenceStorage {
  readonly kind = "local" as const;

  async save(storagePath: string, data: Uint8Array): Promise<void> {
    const full = resolveLocalPath(storagePath);
    fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
    fs.writeFileSync(/*turbopackIgnore: true*/ full, data, { mode: 0o600 });
  }

  async get(storagePath: string): Promise<Uint8Array | null> {
    const bytes = readLocalEvidenceFile(storagePath);
    return bytes ? new Uint8Array(bytes) : null;
  }

  async createSignedUrl(storagePath: string, ttlSeconds: number): Promise<string> {
    resolveLocalPath(storagePath);
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = hmacHex(`${storagePath}:${exp}`, getSigningSecret());
    return `/api/evidence/file?path=${encodeURIComponent(storagePath)}&exp=${exp}&sig=${sig}`;
  }

  async delete(storagePath: string): Promise<void> {
    try {
      const full = resolveLocalPath(storagePath);
      fs.rmSync(/*turbopackIgnore: true*/ full, { force: true });
    } catch {
      /* ignore */
    }
  }

  async deletePrefix(prefix: string): Promise<void> {
    try {
      const full = resolveLocalPath(prefix.replace(/\/+$/, ""));
      fs.rmSync(/*turbopackIgnore: true*/ full, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

// ---------------------------------------------------------------------------
// Supabase Storage (private "evidence" bucket, server-side service role only)
// ---------------------------------------------------------------------------

const supabaseHolder = globalThis as unknown as { __ascendSupabaseAdmin?: SupabaseClient };

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!storageMode()) return null;
  if (supabaseHolder.__ascendSupabaseAdmin) return supabaseHolder.__ascendSupabaseAdmin;
  try {
    const client = createClient(supabaseUrl(), supabaseServiceKey(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    supabaseHolder.__ascendSupabaseAdmin = client;
    return client;
  } catch (error) {
    console.error("[ascend:storage] failed to init Supabase admin client", error instanceof Error ? error.message : error);
    return null;
  }
}

class SupabaseEvidenceStorage implements EvidenceStorage {
  readonly kind = "supabase" as const;

  private client(): SupabaseClient {
    const client = getSupabaseAdminClient();
    if (!client) throw new ApiError(503, "STORAGE_UNAVAILABLE", "Supabase Storage is not configured.");
    return client;
  }

  async save(storagePath: string, data: Uint8Array, contentType: string): Promise<void> {
    const { error } = await this.client()
      .storage.from(EVIDENCE_BUCKET)
      .upload(storagePath, Buffer.from(data), { contentType, upsert: false });
    if (error) {
      console.error("[ascend:storage] upload failed", error.message);
      throw new ApiError(502, "STORAGE_UPLOAD_FAILED", "Could not store the evidence file. Try again.");
    }
  }

  async get(storagePath: string): Promise<Uint8Array | null> {
    try {
      const { data, error } = await this.client().storage.from(EVIDENCE_BUCKET).download(storagePath);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    } catch {
      return null;
    }
  }

  async createSignedUrl(storagePath: string, ttlSeconds: number): Promise<string> {
    const { data, error } = await this.client().storage.from(EVIDENCE_BUCKET).createSignedUrl(storagePath, ttlSeconds);
    if (error || !data?.signedUrl) {
      console.error("[ascend:storage] signed url failed", error?.message);
      throw new ApiError(502, "STORAGE_SIGN_FAILED", "Could not create a secure link for this document.");
    }
    return data.signedUrl;
  }

  async delete(storagePath: string): Promise<void> {
    try {
      await this.client().storage.from(EVIDENCE_BUCKET).remove([storagePath]);
    } catch {
      /* ignore */
    }
  }

  async deletePrefix(prefix: string): Promise<void> {
    try {
      const client = this.client();
      const walk = async (dir: string): Promise<void> => {
        const { data, error } = await client.storage.from(EVIDENCE_BUCKET).list(dir, { limit: 1000 });
        if (error || !data) return;
        const files: string[] = [];
        for (const item of data) {
          const child = `${dir}/${item.name}`;
          if (item.id === null) await walk(child);
          else files.push(child);
        }
        if (files.length) await client.storage.from(EVIDENCE_BUCKET).remove(files);
      };
      await walk(prefix.replace(/\/+$/, ""));
    } catch {
      /* ignore */
    }
  }
}

let localSingleton: LocalEvidenceStorage | null = null;
let supabaseSingleton: SupabaseEvidenceStorage | null = null;

export function getEvidenceStorage(): EvidenceStorage {
  if (storageMode() === "supabase") {
    if (!supabaseSingleton) supabaseSingleton = new SupabaseEvidenceStorage();
    return supabaseSingleton;
  }
  if (!localSingleton) localSingleton = new LocalEvidenceStorage();
  return localSingleton;
}
