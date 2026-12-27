import { randomUUID } from "node:crypto";
import { levelTitle, levelForXp, skillLevelForXp } from "@/lib/levels";
import type { XpEntry, XpKind } from "@/lib/types";
import { calculateXp, weightedScore, type AssessmentScores, type XpWeights } from "@/lib/xp";
import { MAX_ADMIN_ADJUSTMENT } from "@/lib/constants";
import { getDb, withTransaction } from "../db";
import type { SqlExecutor } from "../db/types";
import { nowIso, parseJson } from "../db/types";
import { ApiError } from "../errors";
import { mapXpEntry } from "../mappers";
import { logAudit } from "./audit";
import { getThresholds } from "./levels";
import { createNotification } from "./notifications";
import { getPlatformSettings, seasonFor } from "./settings";

export interface LedgerInput {
  userId: string;
  amount: number;
  kind: XpKind;
  sourceId?: string | null;
  idempotencyKey: string;
  verified?: boolean;
  description?: string;
  createdBy?: string | null;
  at?: string;
}

export interface LedgerResult {
  entry: XpEntry;
  duplicate: boolean;
  oldLevel: number;
  newLevel: number;
  newTotalXp: number;
  newVerifiedXp: number;
  leveledUp: boolean;
}

interface ProfileXpRow {
  id: string;
  total_xp: number;
  verified_xp: number;
  level: number;
}

/**
 * Append a single entry to the immutable XP ledger and update the denormalised
 * profile totals + level. MUST be called inside a transaction. Idempotent on
 * idempotencyKey: a repeated key returns the existing entry and touches nothing.
 */
export async function applyLedgerEntry(tx: SqlExecutor, input: LedgerInput): Promise<LedgerResult> {
  const existingRow = await tx.get("SELECT * FROM xp_ledger WHERE idempotency_key = ?", [input.idempotencyKey]);
  if (existingRow) {
    const profile = await tx.get<ProfileXpRow>("SELECT id, total_xp, verified_xp, level FROM profiles WHERE id = ?", [
      input.userId,
    ]);
    const level = Number(profile?.level ?? 1);
    return {
      entry: mapXpEntry(existingRow),
      duplicate: true,
      oldLevel: level,
      newLevel: level,
      newTotalXp: Number(profile?.total_xp ?? 0),
      newVerifiedXp: Number(profile?.verified_xp ?? 0),
      leveledUp: false,
    };
  }

  const amount = Math.trunc(input.amount);
  if (!Number.isFinite(amount) || amount === 0) {
    throw new ApiError(422, "INVALID_XP_AMOUNT", "XP amount must be a non-zero whole number.");
  }

  const profile = await tx.get<ProfileXpRow>("SELECT id, total_xp, verified_xp, level FROM profiles WHERE id = ?", [
    input.userId,
  ]);
  if (!profile) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profile not found.");

  const verified = Boolean(input.verified);
  const oldTotal = Number(profile.total_xp);
  const oldVerified = Number(profile.verified_xp);
  const newTotal = oldTotal + amount;
  const newVerified = verified ? oldVerified + amount : oldVerified;

  if (newTotal < 0 || newVerified < 0 || newVerified > newTotal) {
    throw new ApiError(
      409,
      "XP_FLOW_INVALID",
      "This entry would make XP totals inconsistent (verified XP can never exceed total XP or drop below zero).",
    );
  }

  const at = input.at ?? nowIso();
  const settings = await getPlatformSettings(tx);
  const thresholds = await getThresholds(tx);
  const oldLevel = Number(profile.level);
  const newLevel = levelForXp(newTotal, thresholds);
  const season = seasonFor(settings, new Date(at));
  const entryId = randomUUID();

  await tx.run(
    `INSERT INTO xp_ledger (id, user_id, amount, kind, source_id, idempotency_key, verified, season, description, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entryId,
      input.userId,
      amount,
      input.kind,
      input.sourceId ?? null,
      input.idempotencyKey,
      verified ? 1 : 0,
      season,
      input.description ?? "",
      input.createdBy ?? null,
      at,
    ],
  );

  await tx.run("UPDATE profiles SET total_xp = ?, verified_xp = ?, level = ?, updated_at = ? WHERE id = ?", [
    newTotal,
    newVerified,
    newLevel,
    nowIso(),
    input.userId,
  ]);

  const entryRow = await tx.get("SELECT * FROM xp_ledger WHERE id = ?", [entryId]);
  return {
    entry: mapXpEntry(entryRow!),
    duplicate: false,
    oldLevel,
    newLevel,
    newTotalXp: newTotal,
    newVerifiedXp: newVerified,
    leveledUp: newLevel > oldLevel,
  };
}

export interface AwardAchievementInput {
  achievementId: string;
  reviewerId: string | null;
  scores: AssessmentScores;
  weights?: XpWeights;
  baseXp?: number;
  at?: string;
}

export interface AwardAchievementResult {
  duplicate: boolean;
  xpAwarded: number;
  weighted: number;
  baseXp: number;
  entry: XpEntry | null;
  leveledUp: boolean;
  newLevel: number;
  oldLevel: number;
}

/**
 * Award XP for an APPROVED achievement. Runs inside the approver's transaction.
 * - Idempotent via ledger key `achievement:<id>` (no repeated rewards / duplicates).
 * - Computes XP = base XP × weighted score / 100 server-side.
 * - Credits related skills (separate skill XP curve) and notifies the member.
 */
export async function awardAchievementXp(
  tx: SqlExecutor,
  input: AwardAchievementInput,
  alreadyLoaded?: { row: Record<string, unknown>; baseXp: number },
): Promise<AwardAchievementResult> {
  const key = `achievement:${input.achievementId}`;
  const existing = await tx.get<{ amount: number }>("SELECT amount FROM xp_ledger WHERE idempotency_key = ?", [key]);
  if (existing) {
    const userId = alreadyLoaded
      ? String(alreadyLoaded.row.user_id)
      : String((await tx.get<{ user_id: string }>("SELECT user_id FROM achievements WHERE id = ?", [input.achievementId]))?.user_id ?? "");
    const profile = userId
      ? await tx.get<ProfileXpRow>("SELECT id, total_xp, verified_xp, level FROM profiles WHERE id = ?", [userId])
      : undefined;
    return {
      duplicate: true,
      xpAwarded: Number(existing.amount),
      weighted: 0,
      baseXp: alreadyLoaded?.baseXp ?? 0,
      entry: null,
      leveledUp: false,
      newLevel: Number(profile?.level ?? 1),
      oldLevel: Number(profile?.level ?? 1),
    };
  }

  let achievementRow = alreadyLoaded?.row;
  let baseXp = alreadyLoaded?.baseXp;
  if (!achievementRow) {
    achievementRow = await tx.get(
      `SELECT a.*, t.base_xp AS type_base_xp
       FROM achievements a JOIN achievement_types t ON t.id = a.achievement_type_id
       WHERE a.id = ?`,
      [input.achievementId],
    );
    if (!achievementRow) throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
    baseXp = Number(achievementRow.type_base_xp);
  }
  if (!baseXp) throw new ApiError(422, "XP_CONFIG_MISSING", "The achievement type has no base XP configured.");
  if (String(achievementRow.status) !== "approved") {
    throw new ApiError(409, "NOT_APPROVED", "XP can only be awarded to approved achievements.");
  }

  const weights = input.weights ?? (await getPlatformSettings(tx)).xpWeights;
  const weighted = weightedScore(input.scores, weights);
  const xpAwarded = calculateXp(baseXp, weighted);
  if (xpAwarded <= 0) {
    throw new ApiError(422, "ZERO_XP", "The weighted assessment score produces 0 XP. Adjust the scores before approving.");
  }

  const achievementId = String(achievementRow.id);
  const userId = String(achievementRow.user_id);
  const at = input.at ?? nowIso();

  const result = await applyLedgerEntry(tx, {
    userId,
    amount: xpAwarded,
    kind: "achievement",
    sourceId: achievementId,
    idempotencyKey: key,
    verified: true,
    description: `Approved achievement: ${String(achievementRow.title)}`,
    createdBy: input.reviewerId,
    at,
  });

  await tx.run("UPDATE achievements SET xp_awarded = ?, updated_at = ? WHERE id = ?", [xpAwarded, nowIso(), achievementId]);

  // Credit related skills (total XP of the award goes to each tagged skill, capped at 4 tags at submission).
  const skillRows = await tx.all<{ skill_id: string }>(
    "SELECT skill_id FROM achievement_skills WHERE achievement_id = ?",
    [achievementId],
  );
  for (const { skill_id: skillId } of skillRows) {
    const current = await tx.get<{ xp: number; level: number }>(
      "SELECT xp, level FROM user_skills WHERE user_id = ? AND skill_id = ?",
      [userId, skillId],
    );
    const newXp = Number(current?.xp ?? 0) + xpAwarded;
    const newSkillLevel = skillLevelForXp(newXp);
    if (current) {
      await tx.run("UPDATE user_skills SET xp = ?, level = ?, updated_at = ? WHERE user_id = ? AND skill_id = ?", [
        newXp,
        newSkillLevel,
        nowIso(),
        userId,
        skillId,
      ]);
    } else {
      await tx.run(
        "INSERT INTO user_skills (user_id, skill_id, xp, level, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        [userId, skillId, newXp, newSkillLevel, at, nowIso()],
      );
    }
  }

  await createNotification(tx, {
    userId,
    type: "achievement_approved",
    title: `Achievement approved: +${xpAwarded} XP`,
    body: `"${String(achievementRow.title)}" was verified by a reviewer. ${xpAwarded} verified XP has been added to your ledger.`,
    link: `/achievements/${achievementId}`,
    actorId: input.reviewerId,
    at,
  });

  if (result.leveledUp) {
    await createNotification(tx, {
      userId,
      type: "level_up",
      title: `Level up! You reached Level ${result.newLevel}`,
      body: `Your new rank is ${levelTitle(result.newLevel)}. Keep building.`,
      link: "/dashboard",
      at,
    });
  }

  return {
    duplicate: false,
    xpAwarded,
    weighted,
    baseXp,
    entry: result.entry,
    leveledUp: result.leveledUp,
    newLevel: result.newLevel,
    oldLevel: result.oldLevel,
  };
}

export interface AdjustXpInput {
  userId: string;
  amount: number;
  reason: string;
  admin: { id: string; username: string; role: string };
  ip?: string | null;
  userAgent?: string | null;
}

/** Administrative XP adjustment. Not "verified" XP; append-only and audited. */
export async function adjustXp(input: AdjustXpInput): Promise<{ entry: XpEntry; newLevel: number; newTotalXp: number }> {
  if (!Number.isInteger(input.amount) || input.amount === 0 || Math.abs(input.amount) > MAX_ADMIN_ADJUSTMENT) {
    throw new ApiError(422, "INVALID_ADJUSTMENT", `Adjustment must be a non-zero whole number within ±${MAX_ADMIN_ADJUSTMENT}.`);
  }
  const reason = input.reason.trim();
  if (reason.length < 5) throw new ApiError(422, "REASON_REQUIRED", "A clear reason is required for the audit record.");

  return withTransaction(async (tx) => {
    const profile = await tx.get<{ id: string; username: string }>("SELECT id, username FROM profiles WHERE id = ?", [
      input.userId,
    ]);
    if (!profile) throw new ApiError(404, "PROFILE_NOT_FOUND", "User not found.");

    const at = nowIso();
    const result = await applyLedgerEntry(tx, {
      userId: input.userId,
      amount: input.amount,
      kind: "admin_adjustment",
      sourceId: null,
      idempotencyKey: `adjust:${randomUUID()}`,
      verified: false,
      description: reason,
      createdBy: input.admin.id,
      at,
    });

    await createNotification(tx, {
      userId: input.userId,
      type: "admin_adjustment",
      title: "XP adjustment applied",
      body: `${input.amount > 0 ? "+" : ""}${input.amount} XP — ${reason}`,
      link: "/achievements",
      at,
    });

    await logAudit(tx, {
      actor: input.admin,
      action: "xp.adjust",
      targetType: "profile",
      targetId: input.userId,
      metadata: {
        amount: input.amount,
        reason,
        newTotalXp: result.newTotalXp,
        newLevel: result.newLevel,
        ledgerEntryId: result.entry.id,
      },
      ip: input.ip,
      userAgent: input.userAgent,
      at,
    });

    return { entry: result.entry, newLevel: result.newLevel, newTotalXp: result.newTotalXp };
  });
}

/** Most recent immutable ledger lines for a member (newest first). */
export async function listXpEntries(userId: string, limit = 20): Promise<XpEntry[]> {
  const db = await getDb();
  const rows = await db.all(
    "SELECT * FROM xp_ledger WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?",
    [userId, Math.min(100, Math.max(1, limit))],
  );
  return rows.map(mapXpEntry);
}

/** Load an achievement + its latest human approval scores for testing/recalculation helpers. */
export async function latestHumanApprovalScores(tx: SqlExecutor, achievementId: string): Promise<AssessmentScores | null> {
  const row = await tx.get<{ scores: string }>(
    `SELECT scores FROM achievement_reviews WHERE achievement_id = ? AND reviewer_type = 'human' AND action = 'approved' ORDER BY created_at DESC LIMIT 1`,
    [achievementId],
  );
  if (!row) return null;
  return parseJson<AssessmentScores | null>(row.scores, null);
}
