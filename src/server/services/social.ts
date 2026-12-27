import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  REACTION_TYPES,
  STAFF_ROLES,
  MODERATOR_ROLES,
} from "@/lib/constants";
import type {
  AchievementComment,
  AchievementWithRelations,
  Category,
  ProfileSettings,
  PublicFigureSource,
  ReactionType,
  Report,
  ReportStatus,
  ReportTargetType,
  SessionUser,
  Skill,
} from "@/lib/types";
import type { reportSchema, reportUpdateSchema } from "@/lib/validation";
import { getDb } from "../db";
import type { SqlExecutor, SqlParam } from "../db/types";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import { b, mapCategory, mapComment, mapProfile, mapReport, n, s, sn, type Row } from "../mappers";
import { logAudit } from "./audit";
import { createNotification } from "./notifications";
import { getSettings, summarizeProfiles, type ProfileSummary } from "./profiles";

export type ReportInput = z.infer<typeof reportSchema>;
export type ReportUpdateInput = z.infer<typeof reportUpdateSchema>;

async function isBlockedEither(tx: SqlExecutor, a: string, bId: string): Promise<boolean> {
  const row = await tx.get(
    "SELECT 1 AS x FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)",
    [a, bId, bId, a],
  );
  return Boolean(row);
}

async function prefEnabled(tx: SqlExecutor, userId: string, column: "notify_follows" | "notify_reactions" | "notify_comments"): Promise<boolean> {
  const row = await tx.get<Record<string, unknown>>(`SELECT ${column} AS v FROM profile_settings WHERE profile_id = ?`, [userId]);
  if (!row) return true;
  return b(row, "v");
}

async function loadTargetProfile(tx: SqlExecutor, username: string): Promise<Row> {
  const row = await tx.get("SELECT * FROM profiles WHERE username = ?", [username.trim().toLowerCase()]);
  if (!row || b(row, "is_suspended")) throw new ApiError(404, "PROFILE_NOT_FOUND", "That member could not be found.");
  return row;
}

// ---------------------------------------------------------------------------
// Follows & blocks
// ---------------------------------------------------------------------------

export async function toggleFollow(
  viewer: SessionUser,
  targetUsername: string,
  meta: { ip?: string | null } = {},
): Promise<{ following: boolean; followersCount: number }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const target = await loadTargetProfile(tx, targetUsername);
    const targetId = s(target, "id");
    if (targetId === viewer.id) throw new ApiError(422, "SELF_FOLLOW", "You cannot follow yourself.");
    if (await isBlockedEither(tx, viewer.id, targetId)) {
      throw new ApiError(403, "BLOCKED", "You cannot follow this member.");
    }
    const existing = await tx.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [viewer.id, targetId]);
    if (existing) {
      await tx.run("DELETE FROM follows WHERE follower_id = ? AND following_id = ?", [viewer.id, targetId]);
      const count = await tx.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE following_id = ?", [targetId]);
      return { following: false, followersCount: Number(count?.c ?? 0) };
    }
    const settings = await getSettings(targetId, tx);
    if (!settings.allowFollows) {
      throw new ApiError(403, "FOLLOWS_DISABLED", "This member has turned off new followers.");
    }
    await tx.run("INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)", [viewer.id, targetId, nowIso()]);
    if (await prefEnabled(tx, targetId, "notify_follows")) {
      await createNotification(tx, {
        userId: targetId,
        type: "new_follower",
        title: `${viewer.displayName} started following you`,
        body: `@${viewer.username} is now following your journey.`,
        link: `/@${viewer.username}`,
        actorId: viewer.id,
      });
    }
    await logAudit(tx, {
      actor: { id: viewer.id, username: viewer.username, role: viewer.role },
      action: "social.follow",
      targetType: "profile",
      targetId,
      ip: meta.ip,
    });
    const count = await tx.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE following_id = ?", [targetId]);
    return { following: true, followersCount: Number(count?.c ?? 0) };
  });
}

export async function setBlock(
  viewer: SessionUser,
  targetUsername: string,
  action: "block" | "unblock",
): Promise<{ blocked: boolean }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const target = await loadTargetProfile(tx, targetUsername);
    const targetId = s(target, "id");
    if (targetId === viewer.id) throw new ApiError(422, "SELF_BLOCK", "You cannot block yourself.");
    if (action === "block") {
      const exists = await tx.get("SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?", [viewer.id, targetId]);
      if (!exists) {
        await tx.run("INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)", [viewer.id, targetId, nowIso()]);
      }
      await tx.run(
        "DELETE FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)",
        [viewer.id, targetId, targetId, viewer.id],
      );
      await logAudit(tx, {
        actor: { id: viewer.id, username: viewer.username, role: viewer.role },
        action: "social.block",
        targetType: "profile",
        targetId,
      });
      return { blocked: true };
    }
    await tx.run("DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?", [viewer.id, targetId]);
    return { blocked: false };
  });
}

export async function listConnections(
  username: string,
  viewer: SessionUser | null,
  kind: "followers" | "following",
  page = 1,
  pageSize = 30,
): Promise<{ items: ProfileSummary[]; total: number; hidden: boolean }> {
  const db = await getDb();
  const row = await db.get("SELECT * FROM profiles WHERE username = ?", [username.trim().toLowerCase()]);
  if (!row) throw new ApiError(404, "PROFILE_NOT_FOUND", "That member could not be found.");
  const ownerId = s(row, "id");
  const settings = await getSettings(ownerId);
  const isSelf = viewer?.id === ownerId;
  const isStaff = Boolean(viewer && (STAFF_ROLES as readonly string[]).includes(viewer.role));
  if (row && b(row, "is_suspended") && !isStaff) {
    return { items: [], total: 0, hidden: true };
  }
  if (!settings.showFollowers && !isSelf && !isStaff) return { items: [], total: 0, hidden: true };

  const p = Math.max(1, page);
  const size = Math.min(60, Math.max(1, pageSize));
  const offset = (p - 1) * size;
  const joinCol = kind === "followers" ? "f.follower_id" : "f.following_id";
  const whereCol = kind === "followers" ? "f.following_id" : "f.follower_id";
  const blockFilter = viewer
    ? `AND p.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?) AND p.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)`
    : "";
  const baseParams: SqlParam[] = viewer ? [ownerId, viewer.id, viewer.id] : [ownerId];
  const totalRow = await db.get<{ c: number }>(
    `SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows f JOIN profiles p ON p.id = ${joinCol} WHERE ${whereCol} = ? AND p.is_suspended = 0 ${blockFilter}`,
    baseParams,
  );
  const rows = await db.all(
    `SELECT p.* FROM follows f JOIN profiles p ON p.id = ${joinCol} WHERE ${whereCol} = ? AND p.is_suspended = 0 ${blockFilter} ORDER BY f.created_at DESC LIMIT ? OFFSET ?`,
    [...baseParams, size, offset],
  );
  const profiles = rows.map(mapProfile);
  return { items: await summarizeProfiles(profiles, viewer?.id ?? null), total: Number(totalRow?.c ?? 0), hidden: false };
}

// ---------------------------------------------------------------------------
// Reactions & comments
// ---------------------------------------------------------------------------

async function loadInteractableAchievement(tx: SqlExecutor, achievementId: string): Promise<Row> {
  const row = await tx.get(
    `SELECT a.*, p.is_suspended AS author_suspended FROM achievements a JOIN profiles p ON p.id = a.user_id WHERE a.id = ?`,
    [achievementId],
  );
  if (!row) throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
  const status = s(row, "status");
  if (status !== "approved" || !b(row, "is_public") || b(row, "author_suspended")) {
    throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
  }
  return row;
}

async function reactionCounts(tx: SqlExecutor, achievementId: string): Promise<Record<ReactionType, number>> {
  const rows = await tx.all<{ type: string; c: number }>(
    "SELECT type, CAST(COUNT(*) AS INTEGER) AS c FROM reactions WHERE achievement_id = ? GROUP BY type",
    [achievementId],
  );
  const counts: Record<ReactionType, number> = { respect: 0, inspired: 0, fire: 0, clap: 0 };
  for (const r of rows) if ((REACTION_TYPES as string[]).includes(r.type)) counts[r.type as ReactionType] = Number(r.c ?? 0);
  return counts;
}

export async function toggleReaction(
  viewer: SessionUser,
  achievementId: string,
  type: string,
): Promise<{ reactions: Record<ReactionType, number>; myReaction: ReactionType | null }> {
  if (!(REACTION_TYPES as string[]).includes(type)) throw new ApiError(422, "INVALID_REACTION", "Unknown reaction type.");
  const reaction = type as ReactionType;
  const db = await getDb();
  return db.transaction(async (tx) => {
    const achievement = await loadInteractableAchievement(tx, achievementId);
    const ownerId = s(achievement, "user_id");
    if (ownerId === viewer.id) throw new ApiError(422, "SELF_REACTION", "You cannot react to your own achievement.");
    if (await isBlockedEither(tx, viewer.id, ownerId)) {
      throw new ApiError(403, "BLOCKED", "You cannot interact with this member.");
    }
    const settings = await getSettings(ownerId, tx);
    if (!settings.allowReactions) throw new ApiError(403, "REACTIONS_DISABLED", "This member has turned off reactions.");

    const existing = await tx.get<{ id: string; type: string }>("SELECT id, type FROM reactions WHERE achievement_id = ? AND user_id = ?", [
      achievementId,
      viewer.id,
    ]);
    if (existing && existing.type === reaction) {
      await tx.run("DELETE FROM reactions WHERE id = ?", [existing.id]);
      return { reactions: await reactionCounts(tx, achievementId), myReaction: null };
    }
    if (existing) {
      await tx.run("UPDATE reactions SET type = ? WHERE id = ?", [reaction, existing.id]);
    } else {
      await tx.run("INSERT INTO reactions (id, achievement_id, user_id, type, created_at) VALUES (?, ?, ?, ?, ?)", [
        randomUUID(),
        achievementId,
        viewer.id,
        reaction,
        nowIso(),
      ]);
      if (await prefEnabled(tx, ownerId, "notify_reactions")) {
        await createNotification(tx, {
          userId: ownerId,
          type: "new_reaction",
          title: `${viewer.displayName} reacted to "${sn(achievement, "title") ?? "your achievement"}"`,
          body: `New reaction: ${reaction}.`,
          link: `/achievements/${achievementId}`,
          actorId: viewer.id,
        });
      }
    }
    return { reactions: await reactionCounts(tx, achievementId), myReaction: reaction };
  });
}

export async function addComment(
  viewer: SessionUser,
  achievementId: string,
  body: string,
  meta: { ip?: string | null } = {},
): Promise<AchievementComment> {
  const db = await getDb();
  const commentId = randomUUID();
  await db.transaction(async (tx) => {
    const achievement = await loadInteractableAchievement(tx, achievementId);
    const ownerId = s(achievement, "user_id");
    if (await isBlockedEither(tx, viewer.id, ownerId)) {
      throw new ApiError(403, "BLOCKED", "You cannot interact with this member.");
    }
    const settings = await getSettings(ownerId, tx);
    if (!settings.allowComments) throw new ApiError(403, "COMMENTS_DISABLED", "This member has turned off comments.");
    const now = nowIso();
    await tx.run(
      "INSERT INTO comments (id, achievement_id, user_id, body, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'visible', ?, ?)",
      [commentId, achievementId, viewer.id, body.trim(), now, now],
    );
    if (ownerId !== viewer.id && (await prefEnabled(tx, ownerId, "notify_comments"))) {
      await createNotification(tx, {
        userId: ownerId,
        type: "new_comment",
        title: `${viewer.displayName} commented on "${sn(achievement, "title") ?? "your achievement"}"`,
        body: body.trim().slice(0, 180),
        link: `/achievements/${achievementId}`,
        actorId: viewer.id,
        at: now,
      });
    }
    await logAudit(tx, {
      actor: { id: viewer.id, username: viewer.username, role: viewer.role },
      action: "social.comment",
      targetType: "achievement",
      targetId: achievementId,
      metadata: { commentId },
      ip: meta.ip,
      at: now,
    });
  });
  const row = await db.get(
    `SELECT cm.*, p.username AS author_username, p.display_name AS author_display_name, p.avatar_url AS author_avatar_url,
            p.level AS author_level, p.is_demo AS author_is_demo, p.role AS author_role
     FROM comments cm JOIN profiles p ON p.id = cm.user_id WHERE cm.id = ?`,
    [commentId],
  );
  return mapComment(row!);
}

export async function deleteComment(viewer: SessionUser, commentId: string): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const comment = await tx.get("SELECT * FROM comments WHERE id = ?", [commentId]);
    if (!comment || s(comment, "status") === "deleted") throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found.");
    const isAuthor = s(comment, "user_id") === viewer.id;
    const isModerator = (MODERATOR_ROLES as readonly string[]).includes(viewer.role);
    if (!isAuthor && !isModerator) throw new ApiError(403, "FORBIDDEN", "You cannot delete this comment.");
    await tx.run("UPDATE comments SET status = 'deleted', updated_at = ? WHERE id = ?", [nowIso(), commentId]);
    if (!isAuthor) {
      await logAudit(tx, {
        actor: { id: viewer.id, username: viewer.username, role: viewer.role },
        action: "moderation.comment_delete",
        targetType: "comment",
        targetId: commentId,
        metadata: { achievementId: s(comment, "achievement_id"), authorId: s(comment, "user_id") },
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Reports & moderation
// ---------------------------------------------------------------------------

const REPORT_SELECT = `
  SELECT r.*, p.username AS reporter_username
  FROM reports r LEFT JOIN profiles p ON p.id = r.reporter_id
`;

async function previewFor(tx: SqlExecutor, targetType: ReportTargetType, targetId: string): Promise<string> {
  if (targetType === "achievement") {
    const row = await tx.get<{ title: string }>("SELECT title FROM achievements WHERE id = ?", [targetId]);
    return row ? `Achievement: ${row.title}` : "Achievement (deleted)";
  }
  if (targetType === "comment") {
    const row = await tx.get<{ body: string }>("SELECT body FROM comments WHERE id = ?", [targetId]);
    return row ? `Comment: ${row.body.slice(0, 120)}` : "Comment (deleted)";
  }
  if (targetType === "profile") {
    const row = await tx.get<{ username: string }>("SELECT username FROM profiles WHERE id = ?", [targetId]);
    return row ? `Profile: @${row.username}` : "Profile (deleted)";
  }
  if (targetType === "public_figure_claim") {
    const row = await tx.get<{ name: string }>(
      "SELECT f.name AS name FROM public_figure_claims c JOIN public_figures f ON f.id = c.public_figure_id WHERE c.id = ?",
      [targetId],
    );
    return row ? `Claim: ${row.name}` : "Claim (deleted)";
  }
  return "";
}

async function assertReportTargetExists(tx: SqlExecutor, targetType: ReportTargetType, targetId: string): Promise<string | null> {
  if (targetType === "achievement") {
    const row = await tx.get<{ user_id: string }>("SELECT user_id FROM achievements WHERE id = ?", [targetId]);
    if (!row) throw new ApiError(404, "TARGET_NOT_FOUND", "The achievement you tried to report no longer exists.");
    return row.user_id;
  }
  if (targetType === "comment") {
    const row = await tx.get<{ user_id: string; status: string }>("SELECT user_id, status FROM comments WHERE id = ?", [targetId]);
    if (!row || row.status === "deleted") throw new ApiError(404, "TARGET_NOT_FOUND", "The comment you tried to report no longer exists.");
    return row.user_id;
  }
  if (targetType === "profile") {
    const row = await tx.get<{ id: string }>("SELECT id FROM profiles WHERE id = ?", [targetId]);
    if (!row) throw new ApiError(404, "TARGET_NOT_FOUND", "The profile you tried to report no longer exists.");
    return row.id;
  }
  const row = await tx.get<{ user_id: string }>("SELECT user_id FROM public_figure_claims WHERE id = ?", [targetId]);
  if (!row) throw new ApiError(404, "TARGET_NOT_FOUND", "The claim you tried to report no longer exists.");
  return row.user_id;
}

export async function createReport(
  reporter: SessionUser,
  input: ReportInput,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<{ id: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const ownerId = await assertReportTargetExists(tx, input.targetType, input.targetId);
    if (ownerId === reporter.id) throw new ApiError(422, "SELF_REPORT", "You cannot report your own content.");
    const duplicate = await tx.get(
      "SELECT id FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status IN ('open','reviewing')",
      [reporter.id, input.targetType, input.targetId],
    );
    if (duplicate) throw new ApiError(409, "ALREADY_REPORTED", "You have already reported this. Our moderators are on it.");
    const id = randomUUID();
    const now = nowIso();
    await tx.run(
      `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [id, reporter.id, input.targetType, input.targetId, input.reason, input.details.trim().slice(0, 1000), now, now],
    );
    await logAudit(tx, {
      actor: { id: reporter.id, username: reporter.username, role: reporter.role },
      action: "report.create",
      targetType: input.targetType,
      targetId: input.targetId,
      metadata: { reportId: id, reason: input.reason },
      ip: meta.ip,
      userAgent: meta.userAgent,
      at: now,
    });
    return { id };
  });
}

export async function listReports(opts: { status?: ReportStatus | "all" | "active"; page?: number; pageSize?: number } = {}): Promise<{ items: Report[]; total: number }> {
  const db = await getDb();
  const where: string[] = ["1 = 1"];
  const params: SqlParam[] = [];
  if (opts.status === "active") where.push("r.status IN ('open','reviewing')");
  else if (opts.status && opts.status !== "all") {
    where.push("r.status = ?");
    params.push(opts.status);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 20));
  const totalRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM reports r ${whereSql}`, params);
  const rows = await db.all(`${REPORT_SELECT} ${whereSql} ORDER BY CASE WHEN r.status IN ('open','reviewing') THEN 0 ELSE 1 END, r.created_at DESC LIMIT ? OFFSET ?`, [
    ...params,
    pageSize,
    (page - 1) * pageSize,
  ]);
  const items: Report[] = [];
  for (const row of rows) {
    const report = mapReport(row);
    report.preview = await previewFor(db, report.targetType, report.targetId);
    items.push(report);
  }
  return { items, total: Number(totalRow?.c ?? 0) };
}

export async function updateReport(
  moderator: SessionUser,
  reportId: string,
  input: ReportUpdateInput,
  meta: { ip?: string | null } = {},
): Promise<Report> {
  // Defence in depth: routes already require a moderator/admin role, but the
  // service refuses to run for anyone else too.
  if (!(MODERATOR_ROLES as readonly string[]).includes(moderator.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to moderate reports.");
  }
  const db = await getDb();
  const report = await db.transaction(async (tx) => {
    const row = await tx.get("SELECT * FROM reports WHERE id = ?", [reportId]);
    if (!row) throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
    const now = nowIso();
    const resolved = input.status === "resolved" || input.status === "dismissed";
    await tx.run(
      `UPDATE reports SET status = ?, resolution_notes = ?, resolved_by = ?, updated_at = ? WHERE id = ?`,
      [input.status, input.resolutionNotes.trim().slice(0, 1000), resolved ? moderator.id : null, now, reportId],
    );
    if (input.hideComment && s(row, "target_type") === "comment") {
      await tx.run("UPDATE comments SET status = 'hidden', updated_at = ? WHERE id = ? AND status = 'visible'", [now, s(row, "target_id")]);
    }
    if (input.status === "resolved" && s(row, "target_type") === "achievement" && input.resolutionNotes.trim()) {
      // Moderators may note why an achievement was actioned; reviewer workflow still owns achievement status.
    }
    await logAudit(tx, {
      actor: { id: moderator.id, username: moderator.username, role: moderator.role },
      action: "moderation.report_update",
      targetType: "report",
      targetId: reportId,
      metadata: {
        status: input.status,
        previousStatus: s(row, "status"),
        hideComment: Boolean(input.hideComment),
        targetType: s(row, "target_type"),
        targetId: s(row, "target_id"),
      },
      ip: meta.ip,
      at: now,
    });
    const updated = await tx.get(`${REPORT_SELECT} WHERE r.id = ?`, [reportId]);
    const mapped = mapReport(updated!);
    mapped.preview = await previewFor(tx, mapped.targetType, mapped.targetId);
    return mapped;
  });
  return report;
}

// ---------------------------------------------------------------------------
// Discover, search, compare
// ---------------------------------------------------------------------------

export interface DiscoverOptions {
  q?: string;
  categoryId?: string;
  countryCode?: string;
  skillId?: string;
  sort?: "xp" | "new" | "rising";
  page?: number;
  pageSize?: number;
}

export async function discoverPeople(
  viewerId: string | null,
  opts: DiscoverOptions = {},
): Promise<{ items: ProfileSummary[]; total: number; page: number; pageSize: number }> {
  const db = await getDb();
  const where: string[] = [
    "p.is_public = 1",
    "p.is_suspended = 0",
    "p.onboarding_completed = 1",
    "COALESCE(ps.discoverable, 1) = 1",
  ];
  const params: SqlParam[] = [];
  if (viewerId) {
    where.push("p.id <> ?");
    params.push(viewerId);
    where.push(
      "p.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?) AND p.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)",
    );
    params.push(viewerId, viewerId);
  }
  const q = (opts.q ?? "").trim().toLowerCase();
  if (q) {
    const like = `%${q.replace(/%/g, "")}%`;
    where.push("(LOWER(p.username) LIKE ? OR LOWER(p.display_name) LIKE ? OR LOWER(p.bio) LIKE ?)");
    params.push(like, like, like);
  }
  if (opts.countryCode) {
    where.push("p.country_code = ?");
    params.push(opts.countryCode.toUpperCase());
  }
  if (opts.categoryId) {
    where.push("EXISTS (SELECT 1 FROM achievements a WHERE a.user_id = p.id AND a.status = 'approved' AND a.is_public = 1 AND a.category_id = ?)");
    params.push(opts.categoryId);
  }
  if (opts.skillId) {
    where.push("EXISTS (SELECT 1 FROM user_skills us WHERE us.user_id = p.id AND us.skill_id = ? AND us.xp > 0)");
    params.push(opts.skillId);
  }
  const from = `FROM profiles p LEFT JOIN profile_settings ps ON ps.profile_id = p.id WHERE ${where.join(" AND ")}`;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, opts.pageSize ?? 12));

  const countRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c ${from}`, params);

  let order = "p.verified_xp DESC, p.level DESC, p.created_at ASC";
  const orderParams: SqlParam[] = [];
  if (opts.sort === "new") order = "p.created_at DESC";
  else if (opts.sort === "rising") {
    order =
      "COALESCE((SELECT CAST(SUM(l.amount) AS INTEGER) FROM xp_ledger l WHERE l.user_id = p.id AND l.verified = 1 AND l.created_at >= ?), 0) DESC, p.verified_xp DESC";
    orderParams.push(new Date(Date.now() - 14 * 86_400_000).toISOString());
  }
  const rows = await db.all(`SELECT p.* ${from} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, ...orderParams, pageSize, (page - 1) * pageSize]);
  const profiles = rows.map(mapProfile);
  return {
    items: await summarizeProfiles(profiles, viewerId),
    total: Number(countRow?.c ?? 0),
    page,
    pageSize,
  };
}

export async function suggestedPeople(viewerId: string, limit = 6): Promise<ProfileSummary[]> {
  const result = await discoverPeople(viewerId, { sort: "xp", page: 1, pageSize: limit * 2 });
  const filtered = result.items.filter((p) => !p.isFollowing).slice(0, limit);
  return filtered;
}

export interface SearchPayload {
  query: string;
  people: ProfileSummary[];
  achievements: AchievementWithRelations[];
  figures: { id: string; slug: string; name: string; headline: string; category: string; avatarColor: string; estimatedXp: number; countryCode: string | null }[];
  categories: Category[];
  skills: Skill[];
}

export async function searchEverything(query: string, viewerId: string | null): Promise<SearchPayload> {
  const db = await getDb();
  const q = query.trim().toLowerCase();
  const empty: SearchPayload = { query: query.trim(), people: [], achievements: [], figures: [], categories: [], skills: [] };
  if (q.length < 2) return empty;
  const like = `%${q.replace(/%/g, "")}%`;

  const { searchPublicAchievements } = await import("./achievements");
  const achievementResults = await searchPublicAchievements(q, 6);

  const peopleRows = await db.all(
    `SELECT p.* FROM profiles p LEFT JOIN profile_settings ps ON ps.profile_id = p.id
     WHERE p.is_public = 1 AND p.is_suspended = 0 AND COALESCE(ps.discoverable, 1) = 1
       AND (LOWER(p.username) LIKE ? OR LOWER(p.display_name) LIKE ? OR LOWER(p.bio) LIKE ?)
     ORDER BY p.verified_xp DESC LIMIT 6`,
    [like, like, like],
  );
  const people = await summarizeProfiles(peopleRows.map(mapProfile), viewerId);

  const figureRows = await db.all(
    `SELECT f.*, COALESCE((SELECT CAST(SUM(m.estimated_xp) AS INTEGER) FROM public_figure_milestones m WHERE m.public_figure_id = f.id), 0) AS estimated_xp
     FROM public_figures f
     WHERE LOWER(f.name) LIKE ? OR LOWER(f.headline) LIKE ? OR LOWER(f.category) LIKE ?
     ORDER BY f.is_featured DESC, f.name ASC LIMIT 6`,
    [like, like, like],
  );

  const categoryRows = await db.all(
    "SELECT * FROM categories WHERE active = 1 AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(id) LIKE ?) ORDER BY sort_order ASC LIMIT 6",
    [like, like, like],
  );
  const skillRows = await db.all(
    "SELECT * FROM skills WHERE active = 1 AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ?) ORDER BY sort_order ASC LIMIT 6",
    [like, like],
  );

  return {
    query: query.trim(),
    people,
    achievements: achievementResults.achievements,
    figures: figureRows.map((r) => ({
      id: s(r, "id"),
      slug: s(r, "slug"),
      name: s(r, "name"),
      headline: s(r, "headline"),
      category: s(r, "category"),
      avatarColor: s(r, "avatar_color"),
      estimatedXp: n(r, "estimated_xp"),
      countryCode: sn(r, "country_code"),
    })),
    categories: categoryRows.map(mapCategory),
    skills: skillRows.map((r) => ({
      id: s(r, "id"),
      name: s(r, "name"),
      description: s(r, "description"),
      icon: s(r, "icon"),
      color: s(r, "color"),
      branch: s(r, "branch"),
      sortOrder: n(r, "sort_order"),
      active: b(r, "active"),
    })),
  };
}

export interface CompareSide {
  profile: ReturnType<typeof mapProfile>;
  canView: boolean;
  isSelf: boolean;
  isFollowing: boolean;
  followersCount: number;
  followingCount: number;
  reactionsReceived: number;
  approvedAchievements: number;
  projectCount: number;
  skills: { id: string; name: string; color: string; branch: string; level: number; xp: number }[];
  categoryXp: { categoryId: string; name: string; color: string; xp: number; achievements: number }[];
  topAchievements: AchievementWithRelations[];
}

async function buildCompareSide(viewer: SessionUser | null, username: string): Promise<CompareSide> {
  const db = await getDb();
  const row = await db.get("SELECT * FROM profiles WHERE username = ?", [username.trim().toLowerCase()]);
  if (!row) throw new ApiError(404, "PROFILE_NOT_FOUND", `No member found with username @${username}.`);
  const profile = mapProfile(row);
  const settings = await getSettings(profile.id);
  const isSelf = viewer?.id === profile.id;
  const isStaff = Boolean(viewer && (STAFF_ROLES as readonly string[]).includes(viewer.role));
  let isFollowing = false;
  if (viewer && !isSelf) {
    isFollowing = Boolean(await db.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [viewer.id, profile.id]));
  }
  let canView = true;
  if (!isSelf && !isStaff) {
    if (profile.isSuspended) canView = false;
    else if (viewer && (await isBlockedEither(db, viewer.id, profile.id))) canView = false;
    else if (settings.profileVisibility === "private") canView = false;
    else if (settings.profileVisibility === "followers" && !isFollowing) canView = false;
  }
  const followers = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE following_id = ?", [profile.id]);
  const following = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE follower_id = ?", [profile.id]);

  if (!canView) {
    return {
      profile,
      canView,
      isSelf,
      isFollowing,
      followersCount: settings.showFollowers ? Number(followers?.c ?? 0) : 0,
      followingCount: 0,
      reactionsReceived: 0,
      approvedAchievements: 0,
      projectCount: 0,
      skills: [],
      categoryXp: [],
      topAchievements: [],
    };
  }

  const reactions = await db.get<{ c: number }>(
    "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM reactions r JOIN achievements a ON a.id = r.achievement_id WHERE a.user_id = ? AND a.status = 'approved' AND a.is_public = 1",
    [profile.id],
  );
  const skillsRow = settings.showSkills
    ? await db.all(
        `SELECT s.id, s.name, s.color, s.branch, us.level, us.xp FROM user_skills us JOIN skills s ON s.id = us.skill_id WHERE us.user_id = ? AND us.xp > 0 ORDER BY us.xp DESC LIMIT 12`,
        [profile.id],
      )
    : [];
  const catRows = await db.all(
    `SELECT a.category_id AS category_id, c.name AS name, c.color AS color,
            CAST(COALESCE(SUM(l.amount), 0) AS INTEGER) AS xp, CAST(COUNT(DISTINCT a.id) AS INTEGER) AS c
     FROM achievements a JOIN categories c ON c.id = a.category_id
     LEFT JOIN xp_ledger l ON l.source_id = a.id AND l.kind = 'achievement' AND l.verified = 1
     WHERE a.user_id = ? AND a.status = 'approved' AND a.is_public = 1
     GROUP BY a.category_id, c.name, c.color ORDER BY xp DESC`,
    [profile.id],
  );
  const { listAchievementsByUser } = await import("./achievements");
  const all = await listAchievementsByUser(profile.id, viewer?.id ?? null, { publicOnly: !isSelf, limit: 100 });
  const approved = all.filter((a) => a.status === "approved");

  return {
    profile,
    canView: true,
    isSelf,
    isFollowing,
    followersCount: settings.showFollowers ? Number(followers?.c ?? 0) : 0,
    followingCount: Number(following?.c ?? 0),
    reactionsReceived: Number(reactions?.c ?? 0),
    approvedAchievements: approved.length,
    projectCount: approved.filter((a) => a.isProject).length,
    skills: skillsRow.map((r) => ({
      id: s(r, "id"),
      name: s(r, "name"),
      color: s(r, "color"),
      branch: s(r, "branch"),
      level: n(r, "level"),
      xp: n(r, "xp"),
    })),
    categoryXp: catRows.map((r) => ({
      categoryId: s(r, "category_id"),
      name: s(r, "name"),
      color: s(r, "color"),
      xp: n(r, "xp"),
      achievements: n(r, "c"),
    })),
    topAchievements: approved.slice(0, 3),
  };
}

export async function compareUsers(viewer: SessionUser | null, usernameA: string, usernameB: string): Promise<{ a: CompareSide; b: CompareSide }> {
  const [a, b] = await Promise.all([buildCompareSide(viewer, usernameA), buildCompareSide(viewer, usernameB)]);
  return { a, b };
}

export { mapProfile, type ProfileSettings, type PublicFigureSource, nowIso };
