import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db";
import { seedDemoData } from "@/server/seed/demo";

describe("demo seed", () => {
  let counts: Record<string, number> = {};

  beforeAll(async () => {
    process.env.SEED_DEMO_DATA = "true";
    await closeDb();
    const db = await getDb();
    counts = {
      profiles: Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles"))?.c ?? 0),
      achievements: Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements"))?.c ?? 0),
      ledger: Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM xp_ledger"))?.c ?? 0),
      follows: Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows"))?.c ?? 0),
      reactions: Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM reactions"))?.c ?? 0),
      comments: Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM comments"))?.c ?? 0),
    };
  });

  afterAll(async () => {
    process.env.SEED_DEMO_DATA = "false";
    await closeDb();
  });

  it("creates clearly-labelled demo members, achievements and social content", () => {
    expect(counts.profiles).toBeGreaterThanOrEqual(14);
    expect(counts.achievements).toBeGreaterThanOrEqual(35);
    expect(counts.ledger).toBeGreaterThanOrEqual(30);
    expect(counts.follows).toBeGreaterThan(10);
    expect(counts.reactions).toBeGreaterThan(30);
    expect(counts.comments).toBeGreaterThan(20);
  });

  it("marks every seeded profile and awarded ledger entry consistently", async () => {
    const db = await getDb();
    const nonDemo = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles WHERE is_demo = 0");
    expect(Number(nonDemo?.c ?? 0)).toBe(0);
    const mismatch = await db.get<{ c: number }>(
      `SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles p
       WHERE p.verified_xp <> COALESCE((SELECT SUM(l.amount) FROM xp_ledger l WHERE l.user_id = p.id AND l.verified = 1), 0)
          OR p.total_xp <> COALESCE((SELECT SUM(l.amount) FROM xp_ledger l WHERE l.user_id = p.id), 0)`,
    );
    expect(Number(mismatch?.c ?? 0)).toBe(0);
    const manualAwards = await db.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE status = 'approved' AND xp_awarded = 0",
    );
    expect(Number(manualAwards?.c ?? 0)).toBe(0);
  });

  it("is idempotent when run again", async () => {
    const db = await getDb();
    const before = Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles"))?.c ?? 0);
    await seedDemoData(db);
    const after = Number((await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles"))?.c ?? 0);
    expect(after).toBe(before);
  });
});
