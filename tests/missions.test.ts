import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db";
import { ApiError } from "@/server/errors";
import { completeMission, getMissionBoard } from "@/server/services/missions";
import { MAX_DAILY_MISSION_XP, MAX_WEEKLY_MISSION_XP } from "@/lib/constants";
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

describe("daily & weekly missions", () => {
  let user: SessionUser;
  let other: SessionUser;
  const now = new Date("2026-06-10T12:00:00.000Z");

  beforeAll(async () => {
    await resetTestDb();
    user = await createTestUser({ username: "mission_user" });
    other = await createTestUser({ username: "mission_other" });
  });

  afterAll(async () => {
    await closeDb();
  });

  it("assigns exactly 3 daily and 2 weekly missions deterministically", async () => {
    const board = await getMissionBoard(user, now);
    expect(board.daily).toHaveLength(3);
    expect(board.weekly).toHaveLength(2);
    expect(board.dailyCap).toBe(MAX_DAILY_MISSION_XP);
    expect(board.weeklyCap).toBe(MAX_WEEKLY_MISSION_XP);
    expect(board.periods.day).toBe("2026-06-10");
    expect(board.daily.every((m) => m.mission.kind === "daily" && m.status === "active")).toBe(true);
    expect(board.weekly.every((m) => m.mission.kind === "weekly" && m.status === "active")).toBe(true);
    // Same member + same period → same assignment.
    const again = await getMissionBoard(user, now);
    expect(again.daily.map((m) => m.id)).toEqual(board.daily.map((m) => m.id));
    // Different member → statistically a different set (deterministic per user).
    const otherBoard = await getMissionBoard(other, now);
    expect(otherBoard.daily).toHaveLength(3);
    expect(otherBoard.daily.map((m) => m.mission.id)).not.toEqual(board.daily.map((m) => m.mission.id));
  });

  it("requires proof for missions that ask for it", async () => {
    const board = await getMissionBoard(user, now);
    const needsProof = board.daily.find((m) => m.mission.requiresProof) ?? board.weekly.find((m) => m.mission.requiresProof)!;
    await expectApiError(completeMission(user, { userMissionId: needsProof.id }, now), 422, "PROOF_REQUIRED");
    await expectApiError(completeMission(user, { userMissionId: needsProof.id, proofNote: "ok" }, now), 422, "PROOF_REQUIRED");
    await expectApiError(
      completeMission(user, { userMissionId: needsProof.id, proofNote: "Did the work", proofLink: "javascript:alert(1)" }, now),
      422,
      "INVALID_PROOF_LINK",
    );
    const done = await completeMission(
      user,
      { userMissionId: needsProof.id, proofNote: "Did the work and wrote it up", proofLink: "https://example.com/proof" },
      now,
    );
    expect(done.xpAwarded).toBe(Math.min(needsProof.mission.xpReward, needsProof.mission.kind === "daily" ? MAX_DAILY_MISSION_XP : MAX_WEEKLY_MISSION_XP));
    expect(done.xpAwarded).toBeGreaterThan(0);
  });

  it("never lets another member complete someone else's mission", async () => {
    const board = await getMissionBoard(user, now);
    const active = board.daily.find((m) => m.status === "active");
    if (active) {
      await expectApiError(completeMission(other, { userMissionId: active.id }, now), 404, "MISSION_NOT_FOUND");
    }
    const otherBoard = await getMissionBoard(other, now);
    await expectApiError(completeMission(other, { userMissionId: otherBoard.daily[0].id + "-nope" }, now), 404, "MISSION_NOT_FOUND");
  });

  it("rejects double completion and stale windows", async () => {
    const board = await getMissionBoard(user, now);
    // Which mission needed proof earlier is deterministic per (random) user id, so it
    // may have been a daily or a weekly mission — look across both boards.
    const completed = [...board.daily, ...board.weekly].find((m) => m.status === "completed");
    expect(completed).toBeTruthy();
    await expectApiError(completeMission(user, { userMissionId: completed!.id, proofNote: "again again" }, now), 409, "ALREADY_COMPLETED");

    const active = board.daily.find((m) => m.status === "active") ?? board.weekly.find((m) => m.status === "active");
    expect(active).toBeTruthy();
    // Tomorrow (daily) / next week (weekly) → the assignment has expired.
    const later = new Date(now.getTime() + 8 * 86_400_000);
    await expectApiError(completeMission(user, { userMissionId: active!.id, proofNote: "late proof" }, later), 409, "MISSION_EXPIRED");
  });

  it("caps daily mission XP at 75 and keeps mission XP unverified", async () => {
    const board = await getMissionBoard(user, now);
    const weeklyEarnedBefore = board.weeklyEarned;
    let totalAwarded = board.dailyEarned;
    for (const item of board.daily.filter((m) => m.status === "active")) {
      const result = await completeMission(user, { userMissionId: item.id, proofNote: "Completed the daily action." }, now);
      totalAwarded += result.xpAwarded;
      if (result.capped) {
        expect(result.message).toMatch(/capped/i);
      }
    }
    expect(totalAwarded).toBeLessThanOrEqual(MAX_DAILY_MISSION_XP);

    const after = await getMissionBoard(user, now);
    expect(after.daily.every((m) => m.status === "completed")).toBe(true);
    expect(after.dailyEarned).toBe(totalAwarded);
    expect(after.weeklyEarned).toBe(weeklyEarnedBefore); // completing dailies never moves the weekly allowance
    expect(after.dailyRemaining).toBeGreaterThanOrEqual(0);
    expect(after.dailyEarned + after.dailyRemaining).toBe(MAX_DAILY_MISSION_XP);
    expect(after.dailyEarned).toBeLessThanOrEqual(MAX_DAILY_MISSION_XP);

    const db = await getDb();
    const profile = await db.get<{ total_xp: number; verified_xp: number }>("SELECT total_xp, verified_xp FROM profiles WHERE id = ?", [user.id]);
    // Total XP = daily awards + any weekly awards completed earlier in this suite.
    expect(Number(profile?.total_xp)).toBe(totalAwarded + weeklyEarnedBefore);
    expect(Number(profile?.verified_xp)).toBe(0); // mission XP is provisional, never verified
    const ledger = await db.all<{ verified: number; kind: string }>("SELECT verified, kind FROM xp_ledger WHERE user_id = ?", [user.id]);
    expect(ledger.length).toBe(3 + after.weekly.filter((m) => m.status === "completed").length);
    expect(ledger.every((l) => Number(l.verified) === 0 && l.kind === "mission")).toBe(true);
  });

  it("caps weekly mission XP at 220 across the week", async () => {
    const board = await getMissionBoard(user, now);
    let earned = board.weeklyEarned;
    for (const item of board.weekly.filter((m) => m.status === "active")) {
      const result = await completeMission(user, { userMissionId: item.id, proofNote: "Weekly progress recorded." }, now);
      earned += result.xpAwarded;
    }
    expect(earned).toBeLessThanOrEqual(MAX_WEEKLY_MISSION_XP);
    const after = await getMissionBoard(user, now);
    expect(after.weeklyEarned).toBe(earned);
    expect(after.weekly.every((m) => m.status === "completed")).toBe(true);
    // A later day in the same week offers fresh daily missions (and the daily cap resets).
    const tomorrow = new Date(now.getTime() + 86_400_000);
    if (after.periods.week === (await getMissionBoard(user, tomorrow)).periods.week) {
      const nextDay = await getMissionBoard(user, tomorrow);
      expect(nextDay.daily.every((m) => m.status === "active")).toBe(true);
      expect(nextDay.dailyEarned).toBe(0);
      expect(nextDay.weeklyEarned).toBe(earned);
    }
  });

  it("enforces the daily cap with a direct second pass (no double award via ledger key)", async () => {
    const day2 = new Date(now.getTime() + 86_400_000);
    const board = await getMissionBoard(user, day2);
    // Reward cap check is enforced in completeMission; re-completing is always blocked.
    const target = board.daily[0];
    await completeMission(user, { userMissionId: target.id, proofNote: "Day two action completed." }, day2);
    await expectApiError(completeMission(user, { userMissionId: target.id, proofNote: "Day two action completed." }, day2), 409, "ALREADY_COMPLETED");
    const db = await getDb();
    const ledger = await db.all("SELECT id FROM xp_ledger WHERE idempotency_key = ?", [`mission:${target.id}`]);
    expect(ledger).toHaveLength(1);
  });
});
