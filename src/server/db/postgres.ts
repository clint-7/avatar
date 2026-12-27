import { Pool, type PoolClient } from "pg";
import type { Db, SqlExecutor, SqlParam } from "./types";

/** Convert `?` placeholders to Postgres `$1..$n` positional parameters. */
export function toPgPlaceholders(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}

function makeExecutor(client: Pool | PoolClient): SqlExecutor {
  return {
    async all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]> {
      const result = await client.query(toPgPlaceholders(sql), params ?? []);
      return result.rows.map((row) => normalizeRow(row) as T);
    },
    async get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined> {
      const result = await client.query(toPgPlaceholders(sql), params ?? []);
      return result.rows[0] ? (normalizeRow(result.rows[0]) as T) : undefined;
    },
    async run(sql: string, params?: SqlParam[]): Promise<{ changes: number }> {
      const result = await client.query(toPgPlaceholders(sql), params ?? []);
      return { changes: result.rowCount ?? 0 };
    },
  };
}

/** Postgres-backed Db used when DATABASE_URL points at Supabase Postgres. */
export class PostgresDb implements Db {
  readonly dialect = "postgres" as const;
  private readonly pool: Pool;

  constructor(connectionString: string) {
    const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
    this.pool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    this.pool.on("error", (err) => {
      console.error("[ascend:pg] idle client error", err.message);
    });
  }

  private get base(): SqlExecutor {
    return makeExecutor(this.pool);
  }

  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]> {
    return this.base.all<T>(sql, params);
  }

  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined> {
    return this.base.get<T>(sql, params);
  }

  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }> {
    return this.base.run(sql, params);
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(makeExecutor(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* ignore rollback errors */
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
