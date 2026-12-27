import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb, withTransaction } from "@/server/db";
import { applyLedgerEntry, adjustXp, listXpEntries } from "@/server/services/xp";
import { ApiError } from "@/server/errors";
import { createTestUser, resetTestDb } from "./helpers";
import type { SessionUser } from "@/lib/types";

async function expectApiError(promise: Promise<unknown>, status: number, code?: string) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    const api = error as ApiError;
    expect(api.status).toBe(status);
    if (code) expect(api.code).toBe(code);
    return api;
  }
  throw new Error(`Expected ApiError ${status}${code ? ` ${code}` : ""} but the call succeeded`);
}

describe("XP ledger", () => {
  let user: SessionUser;
  let admin: SessionUser;

  beforeAll(async () => {
    await resetTestDb();
    user = await createTestUser({ username: "ledger_user" });
    admin = await createTestUser({ username: "ledger_admin", role: "admin" });
  });

  afterAll(async () => {
    await closeDb();
  });

  it("appends an entry, updates totals and recalculates the level in one transaction", async () => {
    const result = await withTransaction((tx) =>
      applyLedgerEntry(tx, {
        userId: user.id,
        amount: 100,
        kind: "achievement",
        sourceId: "ach-1",
        idempotencyKey: "achievement:ach-1",
        verified: true,
        description: "First approval",
      }),
    );
    expect(result.duplicate).toBe(false);
    expect(result.entry.amount).toBe(100);
    expect(result.entry.verified).toBe(true);
    expect(result.entry.kind).toBe("achievement");
    expect(result.oldLevel).toBe(1);
    expect(result.newLevel).toBe(2); // 100 XP is the Level 2 threshold
    expect(result.leveledUp).toBe(true);
    expect(result.newTotalXp).toBe(100);
    expect(result.newVerifiedXp).toBe(100);

    const db = await getDb();
    const profile = await db.get<{ total_xp: number; verified_xp: number; level: number }>(
      "SELECT total_xp, verified_xp, level FROM profiles WHERE id = ?",
      [user.id],
    );
    expect(profile).toMatchObject({ total_xp: 100, verified_xp: 100, level: 2 });
  });

  it("is idempotent on the idempotency key — a duplicate never double-awards", async () => {
    const again = await withTransaction((tx) =>
      applyLedgerEntry(tx, {
        userId: user.id,
        amount: 100,
        kind: "achievement",
        sourceId: "ach-1",
        idempotencyKey: "achievement:ach-1",
        verified: true,
      }),
    );
    expect(again.duplicate).toBe(true);
    expect(again.newTotalXp).toBe(100);
    expect(again.newVerifiedXp).toBe(100);
    expect(again.leveledUp).toBe(false);

    const db = await getDb();
    const rows = await db.all("SELECT id FROM xp_ledger WHERE idempotency_key = ?", ["achievement:ach-1"]);
    expect(rows).toHaveLength(1);
    const profile = await db.get<{ total_xp: number }>("SELECT total_xp FROM profiles WHERE id = ?", [user.id]);
    expect(Number(profile?.total_xp)).toBe(100);
  });

  it("keeps unverified XP (missions/adjustments) separate from verified XP", async () => {
    const result = await withTransaction((tx) =>
      applyLedgerEntry(tx, {
        userId: user.id,
        amount: 40,
        kind: "mission",
        sourceId: "mission-1",
        idempotencyKey: "mission:mission-1",
        verified: false,
      }),
    );
    expect(result.newTotalXp).toBe(140);
    expect(result.newVerifiedXp).toBe(100);
    expect(result.entry.verified).toBe(false);
    expect(result.newLevel).toBe(2); // 140 XP is still below the 250 XP Level 3 threshold
  });

  it("rejects entries that would make totals inconsistent", async () => {
    // Verified XP can never go negative.
    await expectApiError(
      withTransaction((tx) =>
        applyLedgerEntry(tx, {
          userId: user.id,
          amount: -500,
          kind: "achievement",
          idempotencyKey: "achievement:negative",
          verified: true,
        }),
      ),
      409,
      "XP_FLOW_INVALID",
    );
    // Unverified XP cannot be removed below the verified floor (140 total, 100 verified → −50 leaves 90 < 100).
    await expectApiError(
      withTransaction((tx) =>
        applyLedgerEntry(tx, {
          userId: user.id,
          amount: -50,
          kind: "admin_adjustment",
          idempotencyKey: "adjust:too-negative",
          verified: false,
        }),
      ),
      409,
      "XP_FLOW_INVALID",
    );
    // Zero amounts are rejected.
    await expectApiError(
      withTransaction((tx) =>
        applyLedgerEntry(tx, {
          userId: user.id,
          amount: 0,
          kind: "mission",
          idempotencyKey: "mission:zero",
          verified: false,
        }),
      ),
      422,
      "INVALID_XP_AMOUNT",
    );
    const db = await getDb();
    const profile = await db.get<{ total_xp: number; verified_xp: number }>("SELECT total_xp, verified_xp FROM profiles WHERE id = ?", [user.id]);
    expect(profile).toMatchObject({ total_xp: 140, verified_xp: 100 });
  });

  it("blocks UPDATE and DELETE on the ledger (append-only trigger)", async () => {
    const db = await getDb();
    await expect(db.run("UPDATE xp_ledger SET amount = 9999 WHERE idempotency_key = ?", ["achievement:ach-1"])).rejects.toThrow(/append-only/);
    await expect(db.run("DELETE FROM xp_ledger WHERE idempotency_key = ?", ["achievement:ach-1"])).rejects.toThrow(/append-only/);
    const row = await db.get<{ amount: number }>("SELECT amount FROM xp_ledger WHERE idempotency_key = ?", ["achievement:ach-1"]);
    expect(Number(row?.amount)).toBe(100);
  });

  it("allows deletion only while the internal account-deletion guard is set", async () => {
    const db = await getDb();
    const temp = await createTestUser({ username: "ledger_guard_user" });
    await withTransaction((tx) =>
      applyLedgerEntry(tx, { userId: temp.id, amount: 25, kind: "mission", idempotencyKey: "mission:guard-test", verified: false }),
    );
    await db.run("INSERT INTO ledger_delete_guard (id) VALUES (1)");
    try {
      await db.run("DELETE FROM xp_ledger WHERE user_id = ?", [temp.id]);
    } finally {
      await db.run("DELETE FROM ledger_delete_guard");
    }
    const remaining = await db.all("SELECT id FROM xp_ledger WHERE user_id = ?", [temp.id]);
    expect(remaining).toHaveLength(0);
    // Guard removed → deletes are blocked again.
    await expect(db.run("DELETE FROM xp_ledger WHERE idempotency_key = ?", ["achievement:ach-1"])).rejects.toThrow(/append-only/);
  });

  it("admin adjustments are unverified, bounded, audited and notified", async () => {
    const before = await getDb();
    const start = await before.get<{ total_xp: number; verified_xp: number }>("SELECT total_xp, verified_xp FROM profiles WHERE id = ?", [user.id]);

    const up = await adjustXp({ admin, userId: user.id, amount: 60, reason: "Community contribution bonus" });
    expect(up.newTotalXp).toBe(Number(start?.total_xp) + 60);
    expect(up.entry.verified).toBe(false);
    expect(up.entry.kind).toBe("admin_adjustment");
    expect(up.entry.description).toBe("Community contribution bonus");

    const afterUp = await before.get<{ total_xp: number; verified_xp: number }>("SELECT total_xp, verified_xp FROM profiles WHERE id = ?", [user.id]);
    expect(Number(afterUp?.verified_xp)).toBe(Number(start?.verified_xp)); // verified XP untouched

    // Cannot push total below verified XP.
    await expectApiError(adjustXp({ admin, userId: user.id, amount: -150, reason: "Too large a clawback" }), 409, "XP_FLOW_INVALID");
    // Bounds and reason validation.
    await expectApiError(adjustXp({ admin, userId: user.id, amount: 0, reason: "Zero is not allowed" }), 422, "INVALID_ADJUSTMENT");
    await expectApiError(adjustXp({ admin, userId: user.id, amount: 10001, reason: "Over the cap" }), 422, "INVALID_ADJUSTMENT");
    await expectApiError(adjustXp({ admin, userId: user.id, amount: 10, reason: "no" }), 422, "REASON_REQUIRED");
    await expectApiError(adjustXp({ admin, userId: "missing-user", amount: 10, reason: "Valid reason here" }), 404, "PROFILE_NOT_FOUND");

    const audit = await before.get<{ action: string; metadata: string }>(
      "SELECT action, metadata FROM audit_logs WHERE action = 'xp.adjust' AND target_id = ? ORDER BY created_at DESC LIMIT 1",
      [user.id],
    );
    expect(audit?.action).toBe("xp.adjust");
    expect(JSON.parse(String(audit?.metadata))).toMatchObject({ amount: 60, reason: "Community contribution bonus" });

    const notification = await before.get("SELECT id FROM notifications WHERE user_id = ? AND type = 'admin_adjustment'", [user.id]);
    expect(notification).toBeTruthy();
  });

  it("lists ledger entries newest first", async () => {
    const entries = await listXpEntries(user.id, 50);
    expect(entries.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < entries.length; i++) {
      expect(entries[i - 1].createdAt >= entries[i].createdAt).toBe(true);
    }
  });

  it("keeps audit_logs append-only", async () => {
    const db = await getDb();
    const row = await db.get<{ id: string }>("SELECT id FROM audit_logs LIMIT 1");
    expect(row).toBeTruthy();
    await expect(db.run("UPDATE audit_logs SET action = 'tampered' WHERE id = ?", [row!.id])).rejects.toThrow(/append-only/);
    await expect(db.run("DELETE FROM audit_logs WHERE id = ?", [row!.id])).rejects.toThrow(/append-only/);
  });
});
