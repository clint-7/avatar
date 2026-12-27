import fs from "node:fs";
import path from "node:path";
import { PostgresDb } from "./postgres";
import { SQLITE_SCHEMA } from "./schema-sqlite";
import { SqliteDb } from "./sqlite";
import type { Db, SqlExecutor } from "./types";

interface DbHolder {
  db?: Db;
  promise?: Promise<Db>;
}

const globalHolder = globalThis as unknown as { __ascendDbHolder?: DbHolder };

function holder(): DbHolder {
  if (!globalHolder.__ascendDbHolder) globalHolder.__ascendDbHolder = {};
  return globalHolder.__ascendDbHolder;
}

async function initDb(): Promise<Db> {
  const h = holder();
  if (process.env.DATABASE_URL) {
    const db = new PostgresDb(process.env.DATABASE_URL);
    try {
      const row = await db.get<{ t: string | null }>("SELECT to_regclass('public.profiles') AS t");
      if (!row?.t) {
        throw new Error(
          "Postgres is reachable but the AVATAR schema is missing. Apply supabase/migrations/*.sql first (see README › Supabase setup).",
        );
      }
    } catch (error) {
      await db.close().catch(() => undefined);
      throw error;
    }
    h.db = db;
    return db;
  }

  const dbPath = process.env.ASCEND_DB_PATH || path.join(process.cwd(), "data", "ascend.db");
  if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new SqliteDb(dbPath);
  await db.exec(SQLITE_SCHEMA);

  const { seedContent } = await import("../seed/content");
  await seedContent(db);

  const { shouldSeedDemo, seedDemoData } = await import("../seed/demo");
  if (shouldSeedDemo()) await seedDemoData(db);

  h.db = db;
  return db;
}

/** Returns the singleton database handle, initialising schema + seed data on first use. */
export async function getDb(): Promise<Db> {
  const h = holder();
  if (h.db) return h.db;
  if (!h.promise) {
    h.promise = initDb().catch((error) => {
      h.promise = undefined;
      throw error;
    });
  }
  return h.promise;
}

export async function withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(fn);
}

export function getDbIfReady(): Db | undefined {
  return holder().db;
}

export async function closeDb(): Promise<void> {
  const h = holder();
  let db = h.db;
  if (!db && h.promise) {
    db = await h.promise.catch(() => undefined);
  }
  h.db = undefined;
  h.promise = undefined;
  if (db) await db.close();
}

/** Test helper: drops the connection (and, for :memory:, the data) so the next call re-initialises. */
export async function __resetDbForTests(): Promise<void> {
  await closeDb();
}
