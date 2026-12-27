#!/usr/bin/env node
/**
 * Resets the zero-config local backend:
 *   - deletes the SQLite database (data/ascend.db + WAL/SHM sidecars)
 *   - deletes locally stored private evidence files (data/private-evidence)
 *
 * The next `npm run dev` / `npm start` recreates the schema, reference content
 * and (unless SEED_DEMO_DATA=false) the clearly-labelled demo accounts.
 *
 * Usage:
 *   npm run db:reset                 # wipe database + local evidence
 *   npm run db:reset -- --keep-evidence
 *
 * Refuses to run when DATABASE_URL is set (that would be Postgres/Supabase —
 * use `supabase db reset` or your own migration tooling instead).
 */
import { existsSync, rmSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const keepEvidence = process.argv.includes("--keep-evidence");

if (process.env.DATABASE_URL) {
  console.error("[db:reset] DATABASE_URL is set — refusing to touch Postgres/Supabase from this script.");
  console.error("           Use `supabase db reset` (local Supabase) or re-run your migrations instead.");
  process.exit(1);
}

const dbPath = process.env.ASCEND_DB_PATH || resolve(root, "data", "ascend.db");
const evidenceDir = process.env.ASCEND_STORAGE_DIR || resolve(root, "data", "private-evidence");

function removeFile(file) {
  if (!existsSync(file)) return false;
  rmSync(file, { force: true });
  return true;
}

let removed = 0;
for (const suffix of ["", "-wal", "-shm", "-journal"]) {
  if (removeFile(`${dbPath}${suffix}`)) removed += 1;
}
console.log(removed > 0 ? `[db:reset] Removed local database ${dbPath} (${removed} file${removed === 1 ? "" : "s"}).` : `[db:reset] No local database at ${dbPath} — nothing to remove.`);

if (keepEvidence) {
  console.log("[db:reset] Kept local evidence files (--keep-evidence).");
} else if (existsSync(evidenceDir)) {
  const count = readdirSync(evidenceDir, { recursive: true }).length;
  rmSync(evidenceDir, { recursive: true, force: true });
  console.log(`[db:reset] Removed local evidence directory ${evidenceDir}.`);
  void count;
} else {
  console.log(`[db:reset] No local evidence directory at ${evidenceDir}.`);
}

console.log("[db:reset] Done. Start the app (npm run dev) to recreate the schema, reference content and demo data.");
