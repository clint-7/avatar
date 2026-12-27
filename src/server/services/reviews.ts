import { randomUUID } from "node:crypto";
import { ACTIVE_REVIEW_STATUSES } from "@/lib/constants";
import type { SessionUser } from "@/lib/types";
import { calculateXp, weightedScore, type AssessmentScores } from "@/lib/xp";
import { getDb } from "../db";
import type { SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import { logAudit } from "./audit";
import { refreshAiAssessment } from "./achievements";
import { createNotification } from "./notifications";
import { getPlatformSettings } from "./settings";
import { awardAchievementXp } from "./xp";

export interface ReviewMeta {
  ip?: string | null;
  userAgent?: string | null;
}

interface LoadedAchievement {
  id: string;
  user_id: string;
  title: string;
  status: string;
  base_xp: number;
  owner_notify_reviews: number | null;
}

async function loadAchievementForReview(tx: SqlExecutor, achievementId: string): Promise<LoadedAchievement> {
  const row = await tx.get<Record<string, unknown>>(
    `SELECT a.id, a.user_id, a.title, a.status, t.base_xp AS base_xp, ps.notify_reviews AS owner_notify_reviews
     FROM achievements a
     JOIN achievement_types t ON t.id = a.achievement_type_id
     LEFT JOIN profile_settings ps ON ps.profile_id = a.user_id
     WHERE a.id = ?`,
    [achievementId],
  );
  if (!row) throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title),
    status: String(row.status),
    base_xp: Number(row.base_xp),
    owner_notify_reviews: row.owner_notify_reviews === null || row.owner_notify_reviews === undefined ? null : Number(row.owner_notify_reviews),
  };
}

function forbidSelfReview(reviewerId: string, achievement: LoadedAchievement): void {
  if (achievement.user_id === reviewerId) {
    throw new ApiError(403, "SELF_REVIEW_FORBIDDEN", "You cannot review or approve your own achievement.");
  }
}

function actorOf(user: SessionUser) {
  return { id: user.id, username: user.username, role: user.role };
}

async function insertHumanReview(
  tx: SqlExecutor,
  input: {
    achievementId: string;
    reviewerId: string;
    action: string;
    scores?: AssessmentScores | null;
    weightedScore?: number | null;
    notes?: string;
    at?: string;
  },
): Promise<void> {
  await tx.run(
    `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, scores, weighted_score, recommendation, confidence, missing_evidence, fraud_indicators, notes, created_at)
     VALUES (?, ?, ?, 'human', ?, ?, ?, NULL, NULL, '[]', '[]', ?, ?)`,
    [
      randomUUID(),
      input.achievementId,
      input.reviewerId,
      input.action,
      input.scores ? JSON.stringify(input.scores) : null,
      input.weightedScore ?? null,
      (input.notes ?? "").slice(0, 2000),
      input.at ?? nowIso(),
    ],
  );
}

/** Claim a queued submission for review: submitted → under_review. Idempotent for the same status. */
export async function startReview(reviewer: SessionUser, achievementId: string, meta: ReviewMeta = {}): Promise<{ status: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const achievement = await loadAchievementForReview(tx, achievementId);
    forbidSelfReview(reviewer.id, achievement);
    if (achievement.status === "under_review") return { status: "under_review" };
    if (achievement.status !== "submitted") {
      throw new ApiError(409, "INVALID_STATE", `A submission that is ${achievement.status.replace(/_/g, " ")} cannot be started again.`);
    }
    const now = nowIso();
    await tx.run(
      "UPDATE achievements SET status = 'under_review', under_review_at = ?, updated_at = ? WHERE id = ? AND status = 'submitted'",
      [now, now, achievementId],
    );
    await insertHumanReview(tx, { achievementId, reviewerId: reviewer.id, action: "under_review", notes: "Review started.", at: now });
    await logAudit(tx, {
      actor: actorOf(reviewer),
      action: "review.start",
      targetType: "achievement",
      targetId: achievementId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      at: now,
    });
    return { status: "under_review" };
  });
}

export interface DecisionInput {
  action: "approve" | "reject" | "request_evidence" | "rerun_ai" | "note";
  scores?: AssessmentScores;
  notes?: string;
}

export interface DecisionResult {
  status: string;
  message: string;
  xpAwarded?: number;
  weightedScore?: number;
  leveledUp?: boolean;
  newLevel?: number;
}

export async function submitReviewDecision(
  reviewer: SessionUser,
  achievementId: string,
  input: DecisionInput,
  meta: ReviewMeta = {},
): Promise<DecisionResult> {
  if (input.action === "rerun_ai") {
    const db = await getDb();
    const row = await db.get<{ user_id: string }>("SELECT user_id FROM achievements WHERE id = ?", [achievementId]);
    if (!row) throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
    if (row.user_id === reviewer.id) {
      throw new ApiError(403, "SELF_REVIEW_FORBIDDEN", "You cannot run a review action on your own achievement.");
    }
    await refreshAiAssessment(achievementId);
    await logAudit(db, {
      actor: actorOf(reviewer),
      action: "review.rerun_ai",
      targetType: "achievement",
      targetId: achievementId,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { status: "unchanged", message: "AI pre-assessment refreshed." };
  }

  const notes = (input.notes ?? "").trim();

  if (input.action === "note") {
    if (notes.length < 2) throw new ApiError(422, "NOTES_REQUIRED", "Write a short internal note first.");
    const db = await getDb();
    const result = await db.transaction(async (tx) => {
      const achievement = await loadAchievementForReview(tx, achievementId);
      forbidSelfReview(reviewer.id, achievement);
      await insertHumanReview(tx, { achievementId, reviewerId: reviewer.id, action: "note", notes });
      return { status: achievement.status, message: "Internal note saved." };
    });
    return result;
  }

  if (input.action === "approve") {
    if (!input.scores) {
      throw new ApiError(422, "SCORES_REQUIRED", "Score all five dimensions before approving.");
    }
    const scores = input.scores;
    const db = await getDb();
    const result = await db.transaction(async (tx) => {
      const achievement = await loadAchievementForReview(tx, achievementId);
      forbidSelfReview(reviewer.id, achievement);
      if (!(ACTIVE_REVIEW_STATUSES as readonly string[]).includes(achievement.status)) {
        throw new ApiError(409, "ALREADY_DECIDED", `This submission is already ${achievement.status.replace(/_/g, " ")}.`);
      }
      const now = nowIso();
      const settings = await getPlatformSettings(tx);
      const weighted = weightedScore(scores, settings.xpWeights);
      const xpPreview = calculateXp(achievement.base_xp, weighted);
      if (xpPreview <= 0) {
        throw new ApiError(422, "ZERO_XP", "These scores produce 0 XP. Adjust the scores before approving.");
      }

      const updated = await tx.run(
        `UPDATE achievements SET status = 'approved', approved_at = ?, under_review_at = COALESCE(under_review_at, ?), updated_at = ?
         WHERE id = ? AND status IN ('submitted','under_review','more_evidence_requested')`,
        [now, now, now, achievementId],
      );
      if (updated.changes !== 1) {
        throw new ApiError(409, "ALREADY_DECIDED", "This submission was decided by someone else a moment ago.");
      }
      await insertHumanReview(tx, {
        achievementId,
        reviewerId: reviewer.id,
        action: "approved",
        scores,
        weightedScore: weighted,
        notes,
        at: now,
      });

      const award = await awardAchievementXp(tx, {
        achievementId,
        reviewerId: reviewer.id,
        scores,
        weights: settings.xpWeights,
        at: now,
      });

      await logAudit(tx, {
        actor: actorOf(reviewer),
        action: "review.approve",
        targetType: "achievement",
        targetId: achievementId,
        metadata: {
          scores,
          weightedScore: weighted,
          baseXp: achievement.base_xp,
          xpAwarded: award.xpAwarded,
          duplicateLedgerEntry: award.duplicate,
          ownerId: achievement.user_id,
          leveledUp: award.leveledUp,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
        at: now,
      });

      return {
        status: "approved",
        message: `Approved. ${award.xpAwarded} verified XP added to ${achievement.title}.`,
        xpAwarded: award.xpAwarded,
        weightedScore: weighted,
        leveledUp: award.leveledUp,
        newLevel: award.newLevel,
      } satisfies DecisionResult;
    });
    return result;
  }

  // Reject or request more evidence — both require an explanation for the member.
  if (notes.length < 5) {
    throw new ApiError(422, "NOTES_REQUIRED", "Explain your decision so the member knows what to improve (at least 5 characters).", {
      notes: ["Add a short explanation for the member."],
    });
  }
  const db = await getDb();
  return db.transaction(async (tx) => {
    const achievement = await loadAchievementForReview(tx, achievementId);
    forbidSelfReview(reviewer.id, achievement);
    if (!(ACTIVE_REVIEW_STATUSES as readonly string[]).includes(achievement.status)) {
      throw new ApiError(409, "ALREADY_DECIDED", `This submission is already ${achievement.status.replace(/_/g, " ")}.`);
    }
    const now = nowIso();
    const settings = await getPlatformSettings(tx);
    const weighted = input.scores ? weightedScore(input.scores, settings.xpWeights) : null;

    if (input.action === "reject") {
      const updated = await tx.run(
        `UPDATE achievements SET status = 'rejected', rejected_at = ?, under_review_at = COALESCE(under_review_at, ?), updated_at = ?
         WHERE id = ? AND status IN ('submitted','under_review','more_evidence_requested')`,
        [now, now, now, achievementId],
      );
      if (updated.changes !== 1) throw new ApiError(409, "ALREADY_DECIDED", "This submission was decided a moment ago.");
      await insertHumanReview(tx, {
        achievementId,
        reviewerId: reviewer.id,
        action: "rejected",
        scores: input.scores ?? null,
        weightedScore: weighted,
        notes,
        at: now,
      });
      await createNotification(tx, {
        userId: achievement.user_id,
        type: "achievement_rejected",
        title: `Achievement not approved: ${achievement.title}`,
        body: notes,
        link: `/achievements/${achievementId}`,
        actorId: reviewer.id,
        at: now,
      });
      await logAudit(tx, {
        actor: actorOf(reviewer),
        action: "review.reject",
        targetType: "achievement",
        targetId: achievementId,
        metadata: { weightedScore: weighted, ownerId: achievement.user_id },
        ip: meta.ip,
        userAgent: meta.userAgent,
        at: now,
      });
      return { status: "rejected", message: "Submission rejected. No XP was awarded.", weightedScore: weighted ?? undefined };
    }

    // request_evidence
    const updated = await tx.run(
      `UPDATE achievements SET status = 'more_evidence_requested', under_review_at = COALESCE(under_review_at, ?), updated_at = ?
       WHERE id = ? AND status IN ('submitted','under_review','more_evidence_requested')`,
      [now, now, achievementId],
    );
    if (updated.changes !== 1) throw new ApiError(409, "ALREADY_DECIDED", "This submission was decided a moment ago.");
    await insertHumanReview(tx, {
      achievementId,
      reviewerId: reviewer.id,
      action: "more_evidence_requested",
      scores: input.scores ?? null,
      weightedScore: weighted,
      notes,
      at: now,
    });
    await createNotification(tx, {
      userId: achievement.user_id,
      type: "more_evidence_requested",
      title: `More evidence requested: ${achievement.title}`,
      body: notes,
      link: `/achievements/${achievementId}`,
      actorId: reviewer.id,
      at: now,
    });
    await logAudit(tx, {
      actor: actorOf(reviewer),
      action: "review.request_evidence",
      targetType: "achievement",
      targetId: achievementId,
      metadata: { ownerId: achievement.user_id },
      ip: meta.ip,
      userAgent: meta.userAgent,
      at: now,
    });
    return { status: "more_evidence_requested", message: "More evidence requested from the member.", weightedScore: weighted ?? undefined };
  });
}

export interface ReviewerStats {
  pending: number;
  awaitingUser: number;
  approvedByMe7d: number;
  rejectedByMe7d: number;
  approvedByMeTotal: number;
  approvalsToday: number;
}

export async function getReviewerStats(reviewerId: string): Promise<ReviewerStats> {
  const db = await getDb();
  const pending = await db.get<{ c: number }>(
    "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE status IN ('submitted','under_review') AND user_id <> ?",
    [reviewerId],
  );
  const awaiting = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE status = 'more_evidence_requested'");
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const dayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const mine = await db.all<{ action: string; c: number; since7: number; today: number }>(
    `SELECT action, CAST(COUNT(*) AS INTEGER) AS c,
            CAST(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS INTEGER) AS since7,
            CAST(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS INTEGER) AS today
     FROM achievement_reviews WHERE reviewer_type = 'human' AND reviewer_id = ? AND action IN ('approved','rejected') GROUP BY action`,
    [since, dayStart, reviewerId],
  );
  const byAction = new Map(mine.map((m) => [m.action, m]));
  return {
    pending: Number(pending?.c ?? 0),
    awaitingUser: Number(awaiting?.c ?? 0),
    approvedByMe7d: Number(byAction.get("approved")?.since7 ?? 0),
    rejectedByMe7d: Number(byAction.get("rejected")?.since7 ?? 0),
    approvedByMeTotal: Number(byAction.get("approved")?.c ?? 0),
    approvalsToday: Number(byAction.get("approved")?.today ?? 0),
  };
}
