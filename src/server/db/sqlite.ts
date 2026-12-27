import type { Db, SqlExecutor, SqlParam } from "./types";

interface SqliteStatement {
  all(...params: SqlParam[]): Record<string, unknown>[];
  get(...params: SqlParam[]): Record<string, unknown> | undefined;
  run(...params: SqlParam[]): { changes: number | bigint };
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

interface SqliteModule {
  DatabaseSync: new (path: string) => SqliteDatabase;
}

function loadSqlite(): SqliteModule {
  const loader = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
  const mod = typeof loader === "function" ? (loader("node:sqlite") as SqliteModule | undefined) : undefined;
  if (!mod?.DatabaseSync) {
    throw new Error("Local mode requires the built-in node:sqlite module (Node.js 22.13+ / 24+ recommended).");
  }
  return mod;
}

function cleanParams(params: SqlParam[] | undefined): SqlParam[] {
  return (params ?? []).map((p) => (p === undefined ? null : p));
}

function plain<T>(row: Record<string, unknown> | undefined): T | undefined {
  return row ? ({ ...row } as T) : undefined;
}

/**
 * SQLite-backed Db with a serialized async queue so multi-statement
 * transactions are never interleaved with other requests' statements.
 */
export class SqliteDb implements Db {
  readonly dialect = "sqlite" as const;
  private readonly db: SqliteDatabase;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(path: string) {
    const { DatabaseSync } = loadSqlite();
    this.db = new DatabaseSync(path);
    if (path !== ":memory:") {
      try {
        this.db.exec("PRAGMA journal_mode = WAL;");
      } catch {
        /* non-fatal */
      }
    }
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
  }

  private enqueue<T>(work: () => Promise<T> | T): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private rawAll<T>(sql: string, params?: SqlParam[]): T[] {
    return this.db.prepare(sql).all(...cleanParams(params)) as unknown as T[];
  }

  private rawGet<T>(sql: string, params?: SqlParam[]): T | undefined {
    return plain<T>(this.db.prepare(sql).get(...cleanParams(params)));
  }

  private rawRun(sql: string, params?: SqlParam[]): { changes: number } {
    const result = this.db.prepare(sql).run(...cleanParams(params));
    return { changes: Number(result.changes ?? 0) };
  }

  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]> {
    return this.enqueue(() => this.rawAll<T>(sql, params));
  }

  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined> {
    return this.enqueue(() => this.rawGet<T>(sql, params));
  }

  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }> {
    return this.enqueue(() => this.rawRun(sql, params));
  }

  exec(sql: string): Promise<void> {
    return this.enqueue(() => {
      this.db.exec(sql);
    });
  }

  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      this.db.exec("BEGIN IMMEDIATE");
      const tx: SqlExecutor = {
        all: async (sql, params) => this.rawAll(sql, params),
        get: async (sql, params) => this.rawGet(sql, params),
        run: async (sql, params) => this.rawRun(sql, params),
      };
      try {
        const result = await fn(tx);
        this.db.exec("COMMIT");
        return result;
      } catch (error) {
        try {
          this.db.exec("ROLLBACK");
        } catch {
          /* ignore rollback errors */
        }
        throw error;
      }
    });
  }

  async close(): Promise<void> {
    await this.enqueue(() => {
      this.db.close();
    });
  }
}
