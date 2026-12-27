import { afterAll, beforeAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Every test file runs against an isolated in-memory SQLite database with the
// local auth/storage adapters, demo data off unless a test opts in, and a fixed
// evidence signing secret. Explicit empty values are important: they stop a
// developer's .env.local from pointing tests at a real Supabase/Postgres project.
let tempStorage = "";

beforeAll(() => {
  tempStorage = mkdtempSync(path.join(tmpdir(), "ascend-test-evidence-"));
  process.env.ASCEND_DB_PATH = ":memory:";
  process.env.SEED_DEMO_DATA = "false";
  process.env.EVIDENCE_SIGNING_SECRET = "test-signing-secret-for-ascend-unit-tests";
  process.env.ASCEND_STORAGE_DIR = tempStorage;
  process.env.DATABASE_URL = "";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  process.env.OPENAI_API_KEY = "";
  process.env.RESEND_API_KEY = "";
  process.env.CRON_SECRET = "";
});

afterAll(() => {
  delete process.env.ASCEND_STORAGE_DIR;
  if (tempStorage) {
    try {
      rmSync(tempStorage, { recursive: true, force: true });
    } catch {
      /* best-effort cleanup on Windows (file handles) */
    }
  }
});
