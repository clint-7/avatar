import { randomUUID } from "node:crypto";
import {
  DAILY_MISSIONS_PER_DAY,
  MAX_DAILY_MISSION_XP,
  MAX_WEEKLY_MISSION_XP,
  WEEKLY_MISSIONS_PER_WEEK,
} from "@/lib/constants";
import type { SessionUser, UserMission } from "@/lib/types";
import { dayKey, weekKey } from "@/lib/xp";
import { getDb } from "../db";
import type { SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import { sha256Hex } from "../crypto";
import { mapMission, n, s } from "../mappers";
import { createNotification } from "./notifications";
import { applyLedgerEntry } from "./xp";

export interface MissionBoard {
  daily: UserMission[];
  weekly: UserMission[];
  dailyEarned: number;
  dailyCap: number;
  dailyRemaining: number;
  weeklyEarned: number;
  weeklyCap: number;
  weeklyRemaining: number;
  periods: { day: string; week: string };
}

function pickDeterministic(userId: string, periodKey: string, missions: { id: string }[], count: number): string[] {
  return [...missions]
    .map((m) => ({ id: m.id, rank: sha256Hex(`${userId}:${periodKey}:${m.id}`) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id.localeCompare(b.id)))
    .slice(0, count)
    .map((m) => m.id);
}

async function ensureAssignments(tx: SqlExecutor, userId: string, level: number, day: string, week: string): Promise<void> {
  for (const kind of ["daily", "weekly"] as const) {
    const periodKey = kind === "daily" ? day : week;
    const count = kind === "daily" ? DAILY_MISSIONS_PER_DAY : WEEKLY_MISSIONS_PER_WEEK;
    const existing = await tx.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM user_missions WHERE user_id = ? AND period_key = ?",
      [userId, periodKey],
    );
    if (Number(existing?.c ?? 0) >= count) continue;
    const pool = await tx.all<{ id: string }>(
      "SELECT id FROM missions WHERE kind = ? AND active = 1 AND min_level <= ? ORDER BY sort_order ASC, id ASC",
      [kind, level],
    );
    const chosen = pickDeterministic(userId, periodKey, pool, count);
    const now = nowIso();
    for (const missionId of chosen) {
      await tx.run(
        `INSERT INTO user_missions (id, user_id, mission_id, period_key, status, xp_awarded, created_at)
         VALUES (?, ?, ?, ?, 'active', 0, ?)
         ON CONFLICT(user_id, mission_id, period_key) DO NOTHING`,
        [randomUUID(), userId, missionId, periodKey, now],
      );
    }
  }
}

const USER_MISSION_SELECT = `
  SELECT um.id AS um_id, um.user_id AS um_user_id, um.period_key AS um_period_key, um.status AS um_status,
         um.proof_note AS um_proof_note, um.proof_link AS um_proof_link, um.completed_at AS um_completed_at,
         um.xp_awarded AS um_xp_awarded, m.*
  FROM user_missions um JOIN missions m ON m.id = um.mission_id
`;

function mapUserMission(r: Record<string, unknown>): UserMission {
  return {
    id: s(r, "um_id"),
    periodKey: s(r, "um_period_key"),
    status: s(r, "um_status") === "completed" ? "completed" : "active",
    proofNote: r.um_proof_note === null || r.um_proof_note === undefined ? null : String(r.um_proof_note),
    proofLink: r.um_proof_link === null || r.um_proof_link === undefined ? null : String(r.um_proof_link),
    completedAt: r.um_completed_at === null || r.um_completed_at === undefined ? null : String(r.um_completed_at),
    xpAwarded: n(r, "um_xp_awarded"),
    mission: mapMission(r),
  };
}

async function earnedFor(tx: SqlExecutor, userId: string, periodKey: string): Promise<number> {
  const row = await tx.get<{ s: number }>(
    "SELECT CAST(COALESCE(SUM(xp_awarded), 0) AS INTEGER) AS s FROM user_missions WHERE user_id = ? AND period_key = ? AND status = 'completed'",
    [userId, periodKey],
  );
  return Number(row?.s ?? 0);
}

/** Ensure today's/this week's missions exist and return the full board with XP caps. */
export async function getMissionBoard(user: Pick<SessionUser, "id" | "level">, now: Date = new Date()): Promise<MissionBoard> {
  const db = await getDb();
  const day = dayKey(now);
  const week = weekKey(now);
  await db.transaction(async (tx) => {
    await ensureAssignments(tx, user.id, user.level, day, week);
  });
  const dailyRows = await db.all(`${USER_MISSION_SELECT} WHERE um.user_id = ? AND um.period_key = ? ORDER BY m.sort_order ASC, m.id ASC`, [
    user.id,
    day,
  ]);
  const weeklyRows = await db.all(`${USER_MISSION_SELECT} WHERE um.user_id = ? AND um.period_key = ? ORDER BY m.sort_order ASC, m.id ASC`, [
    user.id,
    week,
  ]);
  const dailyEarned = await earnedFor(db, user.id, day);
  const weeklyEarned = await earnedFor(db, user.id, week);
  const dailyRemaining = Math.max(0, MAX_DAILY_MISSION_XP - dailyEarned);
  const weeklyRemaining = Math.max(0, MAX_WEEKLY_MISSION_XP - weeklyEarned);
  return {
    daily: dailyRows.map(mapUserMission),
    weekly: weeklyRows.map(mapUserMission),
    dailyEarned,
    dailyCap: MAX_DAILY_MISSION_XP,
    dailyRemaining,
    weeklyEarned,
    weeklyCap: MAX_WEEKLY_MISSION_XP,
    weeklyRemaining,
    periods: { day, week },
  };
}

export interface CompleteMissionResult {
  userMissionId: string;
  xpAwarded: number;
  missionReward: number;
  capped: boolean;
  leveledUp: boolean;
  newLevel: number;
  message: string;
}

export async function completeMission(
  user: SessionUser,
  input: { userMissionId: string; proofNote?: string; proofLink?: string },
  now: Date = new Date(),
): Promise<CompleteMissionResult> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const row = await tx.get(
      `${USER_MISSION_SELECT} WHERE um.id = ? AND um.user_id = ?`,
      [input.userMissionId, user.id],
    );
    if (!row) throw new ApiError(404, "MISSION_NOT_FOUND", "Mission not found.");
    const mission = mapMission(row);
    const status = s(row, "um_status");
    const periodKey = s(row, "um_period_key");
    const currentPeriod = mission.kind === "daily" ? dayKey(now) : weekKey(now);
    if (status === "completed") throw new ApiError(409, "ALREADY_COMPLETED", "You already completed this mission.");
    if (periodKey !== currentPeriod) {
      throw new ApiError(409, "MISSION_EXPIRED", "This mission's window has closed. Fresh missions are waiting for you.");
    }
    if (mission.minLevel > user.level) {
      throw new ApiError(403, "LEVEL_TOO_LOW", `This mission unlocks at Level ${mission.minLevel}.`);
    }
    const proofNote = (input.proofNote ?? "").trim().slice(0, 1000);
    const proofLink = (input.proofLink ?? "").trim().slice(0, 600);
    if (proofLink && !/^https?:\/\//i.test(proofLink)) {
      throw new ApiError(422, "INVALID_PROOF_LINK", "Proof link must start with http:// or https://.");
    }
    if (mission.requiresProof && proofNote.length < 5 && !proofLink) {
      const message = "Add a short proof note (or link) describing what you did.";
      throw new ApiError(422, "PROOF_REQUIRED", message, { proofNote: [message] });
    }

    const cap = mission.kind === "daily" ? MAX_DAILY_MISSION_XP : MAX_WEEKLY_MISSION_XP;
    const earned = await earnedFor(tx, user.id, periodKey);
    const remaining = Math.max(0, cap - earned);
    if (remaining <= 0) {
      throw new ApiError(
        409,
        "MISSION_CAP_REACHED",
        mission.kind === "daily"
          ? `You've reached the daily mission XP cap (${cap} XP). Come back tomorrow for more.`
          : `You've reached the weekly mission XP cap (${cap} XP). More opens next week.`,
      );
    }
    const at = now.toISOString();
    const updated = await tx.run(
      `UPDATE user_missions SET status = 'completed', proof_note = ?, proof_link = ?, completed_at = ?, xp_awarded = ?
       WHERE id = ? AND user_id = ? AND status = 'active'`,
      [proofNote || null, proofLink || null, at, Math.min(mission.xpReward, remaining), input.userMissionId, user.id],
    );
    if (updated.changes !== 1) throw new ApiError(409, "ALREADY_COMPLETED", "You already completed this mission.");

    // Provisional reward: re-check inside the ledger step and clamp to the remaining cap.
    const xpAwarded = Math.min(mission.xpReward, remaining);
    const ledger = await applyLedgerEntry(tx, {
      userId: user.id,
      amount: xpAwarded,
      kind: "mission",
      sourceId: input.userMissionId,
      idempotencyKey: `mission:${input.userMissionId}`,
      verified: false,
      description: `Mission (${mission.kind}): ${mission.title}`,
      createdBy: null,
      at,
    });
    if (ledger.leveledUp) {
      await createNotification(tx, {
        userId: user.id,
        type: "level_up",
        title: `Level up! You reached Level ${ledger.newLevel}`,
        body: "A completed mission pushed you to the next level. Keep the streak alive.",
        link: "/dashboard",
        at,
      });
    }
    const capped = xpAwarded < mission.xpReward;
    return {
      userMissionId: input.userMissionId,
      xpAwarded,
      missionReward: mission.xpReward,
      capped,
      leveledUp: ledger.leveledUp,
      newLevel: ledger.newLevel,
      message: capped
        ? `Mission complete: +${xpAwarded} XP (capped at the ${mission.kind} limit).`
        : `Mission complete: +${xpAwarded} XP.`,
    };
  });
}

/** Total provisional (mission) XP a member has earned, used in dashboards. */
export async function getMissionXpTotal(userId: string): Promise<number> {
  const db = await getDb();
  const row = await db.get<{ s: number }>("SELECT CAST(COALESCE(SUM(amount), 0) AS INTEGER) AS s FROM xp_ledger WHERE user_id = ? AND kind = 'mission'", [
    userId,
  ]);
  return Number(row?.s ?? 0);
}
