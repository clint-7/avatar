import { randomUUID } from "node:crypto";
import {
  ACTIVE_REVIEW_STATUSES,
  EVIDENCE_MAX_FILES,
  EVIDENCE_MAX_LINKS,
  MAX_SKILLS_PER_ACHIEVEMENT,
  REVIEWER_ROLES,
} from "@/lib/constants";
import type {
  AchievementComment,
  AchievementDetail,
  AchievementEvidence,
  AchievementReview,
  AchievementStatus,
  AchievementType,
  AchievementWithRelations,
  Category,
  FraudIndicator,
  ReactionType,
  ReviewAction,
  Skill,
  UserRole,
} from "@/lib/types";
import { parseJson, type SqlExecutor } from "../db/types";
import { getDb } from "../db";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import {
  b,
  mapAchievement,
  mapCategory,
  mapComment,
  mapEvidence,
  mapReview,
  n,
  nn,
  s,
  sn,
  type Row,
} from "../mappers";
import { validateEvidenceFile } from "../evidence-files";
import { getEvidenceStorage } from "../storage";
import { assessAchievement, recordAiAssessment } from "./assessment";
import { logAudit, type AuditActor } from "./audit";
import { achievementFingerprint } from "./profiles";
import { getPlatformSettings } from "./settings";
import type { SessionUser } from "@/lib/types";

const ACHIEVEMENT_SELECT = `
  SELECT a.*,
    c.name AS category_name, c.description AS category_description, c.icon AS category_icon, c.color AS category_color,
    c.sort_order AS category_sort_order, c.active AS category_active,
    t.name AS type_name, t.slug AS type_slug, t.description AS type_description, t.base_xp AS type_base_xp,
    t.category_id AS type_category_id, t.active AS type_active, t.sort_order AS type_sort_order,
    p.username AS author_username, p.display_name AS author_display_name, p.avatar_url AS author_avatar_url,
    p.level AS author_level, p.country_code AS author_country_code, p.region AS author_region,
    p.is_demo AS author_is_demo, p.role AS author_role, p.is_suspended AS author_suspended,
    (SELECT CAST(COUNT(*) AS INTEGER) FROM reactions r WHERE r.achievement_id = a.id) AS reaction_count,
    (SELECT CAST(COUNT(*) AS INTEGER) FROM comments cm WHERE cm.achievement_id = a.id AND cm.status = 'visible') AS comment_count,
    (SELECT CAST(COUNT(DISTINCT rv.reviewer_id) AS INTEGER) FROM achievement_reviews rv
       WHERE rv.achievement_id = a.id AND rv.reviewer_type = 'human' AND rv.action IN ('under_review','approved','rejected','more_evidence_requested','note')) AS review_count
  FROM achievements a
  JOIN categories c ON c.id = a.category_id
  JOIN achievement_types t ON t.id = a.achievement_type_id
  JOIN profiles p ON p.id = a.user_id
`;

function mapCategoryFromRow(r: Row): Category {
  return {
    id: s(r, "category_id"),
    name: s(r, "category_name"),
    description: s(r, "category_description"),
    icon: s(r, "category_icon"),
    color: s(r, "category_color"),
    sortOrder: n(r, "category_sort_order"),
    active: b(r, "category_active"),
  };
}

function mapTypeFromRow(r: Row): AchievementType {
  return {
    id: s(r, "achievement_type_id"),
    categoryId: s(r, "type_category_id"),
    slug: s(r, "type_slug"),
    name: s(r, "type_name"),
    description: s(r, "type_description"),
    baseXp: n(r, "type_base_xp"),
    active: b(r, "type_active"),
    sortOrder: n(r, "type_sort_order"),
  };
}

async function hydrateAchievements(
  exec: SqlExecutor,
  rows: Row[],
  opts: { evidenceFor?: Set<string> } = {},
): Promise<AchievementWithRelations[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => s(r, "id"));
  const placeholders = ids.map(() => "?").join(",");
  const skillRows = await exec.all(
    `SELECT ats.achievement_id, sk.* FROM achievement_skills ats JOIN skills sk ON sk.id = ats.skill_id WHERE ats.achievement_id IN (${placeholders})`,
    ids,
  );
  const skillsByAchievement = new Map<string, Skill[]>();
  for (const r of skillRows) {
    const aid = s(r, "achievement_id");
    const list = skillsByAchievement.get(aid) ?? [];
    list.push({
      id: s(r, "id"),
      name: s(r, "name"),
      description: s(r, "description"),
      icon: s(r, "icon"),
      color: s(r, "color"),
      branch: s(r, "branch"),
      sortOrder: n(r, "sort_order"),
      active: b(r, "active"),
    });
    skillsByAchievement.set(aid, list);
  }

  const evidenceByAchievement = new Map<string, AchievementEvidence[]>();
  const evidenceIds = opts.evidenceFor ? ids.filter((id) => opts.evidenceFor!.has(id)) : [];
  if (evidenceIds.length) {
    const evRows = await exec.all(
      `SELECT * FROM achievement_evidence WHERE achievement_id IN (${evidenceIds.map(() => "?").join(",")}) ORDER BY created_at ASC`,
      evidenceIds,
    );
    for (const r of evRows) {
      const aid = s(r, "achievement_id");
      const list = evidenceByAchievement.get(aid) ?? [];
      list.push(mapEvidence(r));
      evidenceByAchievement.set(aid, list);
    }
  }

  return rows.map((r) => {
    const id = s(r, "id");
    return {
      ...mapAchievement(r),
      author: {
        id: s(r, "user_id"),
        username: s(r, "author_username"),
        displayName: s(r, "author_display_name"),
        avatarUrl: s(r, "author_avatar_url"),
        level: n(r, "author_level"),
        countryCode: sn(r, "author_country_code"),
        region: sn(r, "author_region"),
        isDemo: b(r, "author_is_demo"),
        role: s(r, "author_role") as UserRole,
      },
      category: mapCategoryFromRow(r),
      achievementType: mapTypeFromRow(r),
      skills: skillsByAchievement.get(id) ?? [],
      evidence: evidenceByAchievement.get(id) ?? [],
      reviewCount: n(r, "review_count"),
      reactionCount: n(r, "reaction_count"),
      commentCount: n(r, "comment_count"),
    };
  });
}

export interface ListOptions {
  publicOnly?: boolean;
  statuses?: AchievementStatus[];
  limit?: number;
  offset?: number;
  includeEvidence?: boolean;
}

/** Achievements for a member's profile/history. Non-owners only ever see approved, public entries. */
export async function listAchievementsByUser(
  userId: string,
  viewerId: string | null,
  opts: ListOptions = {},
): Promise<AchievementWithRelations[]> {
  const db = await getDb();
  const where: string[] = ["a.user_id = ?"];
  const params: (string | number)[] = [userId];
  if (opts.publicOnly || viewerId !== userId) {
    where.push("a.status = 'approved'", "a.is_public = 1");
  }
  if (opts.statuses?.length) {
    where.push(`a.status IN (${opts.statuses.map(() => "?").join(",")})`);
    params.push(...opts.statuses);
  }
  const limit = Math.min(200, Math.max(1, opts.limit ?? 100));
  const offset = Math.max(0, opts.offset ?? 0);
  const rows = await db.all(
    `${ACHIEVEMENT_SELECT} WHERE ${where.join(" AND ")} ORDER BY COALESCE(a.approved_at, a.submitted_at) DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  const evidenceFor = opts.includeEvidence ? new Set(rows.map((r) => s(r, "id"))) : new Set<string>();
  return hydrateAchievements(db, rows, { evidenceFor });
}

/** Every achievement regardless of visibility — for the owner's history page. */
export async function listOwnAchievements(userId: string): Promise<AchievementWithRelations[]> {
  return listAchievementsByUser(userId, userId, { limit: 200, includeEvidence: true });
}

export async function getAchievementDetail(id: string, viewer: SessionUser | null): Promise<AchievementDetail | null> {
  const db = await getDb();
  const row = await db.get(`${ACHIEVEMENT_SELECT} WHERE a.id = ?`, [id]);
  if (!row) return null;
  const ownerId = s(row, "user_id");
  const isOwner = viewer?.id === ownerId;
  const isStaff = Boolean(viewer && (REVIEWER_ROLES as readonly string[]).includes(viewer.role));
  const isMod = Boolean(viewer && (viewer.role === "moderator" || viewer.role === "admin"));
  const status = s(row, "status") as AchievementStatus;
  const publiclyVisible = status === "approved" && b(row, "is_public") && !b(row, "author_suspended");

  if (!isOwner && !isStaff && !isMod && !publiclyVisible) {
    return null;
  }

  // Blocked users cannot interact with or view each other's achievements.
  if (viewer && !isOwner && !isStaff) {
    const blocked = await db.get(
      `SELECT 1 AS x FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`,
      [viewer.id, ownerId, ownerId, viewer.id],
    );
    if (blocked) return null;
  }

  const canViewEvidence = isOwner || isStaff || isMod;
  const [base] = await hydrateAchievements(db, [row], { evidenceFor: canViewEvidence ? new Set([id]) : new Set() });

  const reviewRows = await db.all(
    `SELECT rv.*, p.display_name AS reviewer_name, p.username AS reviewer_username
     FROM achievement_reviews rv LEFT JOIN profiles p ON p.id = rv.reviewer_id
     WHERE rv.achievement_id = ? ORDER BY rv.created_at ASC`,
    [id],
  );
  const reviews: AchievementReview[] = reviewRows
    .map(mapReview)
    .filter((rv) => {
      if (isStaff || isMod) return true;
      if (rv.reviewerType === "ai") return true;
      // Owners see decisions and requests; internal reviewer notes stay private.
      return ["approved", "rejected", "more_evidence_requested", "withdrawn", "resubmitted"].includes(rv.action);
    });

  const reactionRows = await db.all<{ type: string; c: number }>(
    "SELECT type, CAST(COUNT(*) AS INTEGER) AS c FROM reactions WHERE achievement_id = ? GROUP BY type",
    [id],
  );
  const reactions: Record<ReactionType, number> = { respect: 0, inspired: 0, fire: 0, clap: 0 };
  for (const r of reactionRows) {
    if (r.type in reactions) reactions[r.type as ReactionType] = Number(r.c ?? 0);
  }
  let myReaction: ReactionType | null = null;
  if (viewer) {
    const mine = await db.get<{ type: string }>("SELECT type FROM reactions WHERE achievement_id = ? AND user_id = ?", [id, viewer.id]);
    myReaction = (mine?.type as ReactionType | undefined) ?? null;
  }

  const commentRows = await db.all(
    `SELECT cm.*, p.username AS author_username, p.display_name AS author_display_name, p.avatar_url AS author_avatar_url,
            p.level AS author_level, p.is_demo AS author_is_demo, p.role AS author_role
     FROM comments cm JOIN profiles p ON p.id = cm.user_id
     WHERE cm.achievement_id = ? ${isMod ? "" : "AND cm.status = 'visible'"} ORDER BY cm.created_at ASC`,
    [id],
  );
  const comments: AchievementComment[] = commentRows.map(mapComment);

  return {
    ...base,
    reviews,
    reactions,
    myReaction,
    comments,
    canViewEvidence,
    canReview: Boolean(isStaff && !isOwner && (ACTIVE_REVIEW_STATUSES as readonly string[]).includes(status)),
    canEdit: Boolean(isOwner && ["submitted", "more_evidence_requested"].includes(status)),
  };
}

// ---------------------------------------------------------------------------
// Creation & edits
// ---------------------------------------------------------------------------

export interface CreateAchievementInput {
  title: string;
  categoryId: string;
  achievementTypeId: string;
  description: string;
  completionDate: string;
  skillIds: string[];
  isProject?: boolean;
  links: { url: string; label?: string }[];
}

/** Run and store the AI-assisted pre-assessment. Never throws into the caller's flow. */
export async function refreshAiAssessment(achievementId: string): Promise<void> {
  try {
    const db = await getDb();
    const settings = await getPlatformSettings(db);
    const result = await assessAchievement(db, achievementId, settings.xpWeights);
    if (!result) return;
    await db.transaction(async (tx) => {
      await recordAiAssessment(tx, achievementId, result);
    });
  } catch (error) {
    console.error("[ascend:ai] pre-assessment failed", error instanceof Error ? error.message : error);
  }
}

export async function createAchievement(user: SessionUser, input: CreateAchievementInput): Promise<{ id: string }> {
  const db = await getDb();
  const now = nowIso();
  const id = randomUUID();
  const fingerprint = achievementFingerprint(input.title, input.categoryId);

  await db.transaction(async (tx) => {
    const category = await tx.get("SELECT id FROM categories WHERE id = ? AND active = 1", [input.categoryId]);
    if (!category) throw new ApiError(422, "INVALID_CATEGORY", "Choose an active achievement category.");
    const type = await tx.get<{ id: string; base_xp: number }>(
      "SELECT id, base_xp FROM achievement_types WHERE id = ? AND category_id = ? AND active = 1",
      [input.achievementTypeId, input.categoryId],
    );
    if (!type) throw new ApiError(422, "INVALID_TYPE", "Choose an achievement type that belongs to the selected category.");

    const duplicate = await tx.get(
      "SELECT id FROM achievements WHERE user_id = ? AND fingerprint = ? AND status NOT IN ('rejected','withdrawn')",
      [user.id, fingerprint],
    );
    if (duplicate) {
      const message = "You already have an active or approved submission with this title in this category. Track it in your history instead.";
      throw new ApiError(409, "DUPLICATE_ACHIEVEMENT", message, { title: [message] });
    }

    const skillIds = [...new Set(input.skillIds)].slice(0, MAX_SKILLS_PER_ACHIEVEMENT);
    const validSkillIds: string[] = [];
    for (const skillId of skillIds) {
      const skill = await tx.get("SELECT id FROM skills WHERE id = ? AND active = 1", [skillId]);
      if (skill) validSkillIds.push(skillId);
    }

    await tx.run(
      `INSERT INTO achievements (id, user_id, category_id, achievement_type_id, title, description, completion_date, status, is_public, is_project, fingerprint, submitted_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', 1, ?, ?, ?, ?)`,
      [
        id,
        user.id,
        input.categoryId,
        input.achievementTypeId,
        input.title.trim(),
        input.description.trim(),
        input.completionDate,
        input.isProject ? 1 : 0,
        fingerprint,
        now,
        now,
      ],
    );
    for (const skillId of validSkillIds) {
      await tx.run("INSERT INTO achievement_skills (achievement_id, skill_id) VALUES (?, ?)", [id, skillId]);
    }
    for (const link of input.links.slice(0, EVIDENCE_MAX_LINKS)) {
      await tx.run(
        `INSERT INTO achievement_evidence (id, achievement_id, uploaded_by, kind, label, link_url, created_at)
         VALUES (?, ?, ?, 'link', ?, ?, ?)`,
        [randomUUID(), id, user.id, (link.label ?? "").trim().slice(0, 80), link.url.trim(), now],
      );
    }
  });

  await refreshAiAssessment(id);
  return { id };
}

async function loadOwnedAchievement(tx: SqlExecutor, userId: string, achievementId: string): Promise<Row> {
  const row = await tx.get("SELECT * FROM achievements WHERE id = ?", [achievementId]);
  if (!row) throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
  if (String(row.user_id) !== userId) throw new ApiError(403, "FORBIDDEN", "You can only change your own submissions.");
  return row;
}

function assertEditable(row: Row): void {
  const status = String(row.status);
  if (status === "submitted" || status === "more_evidence_requested") return;
  if (status === "under_review") {
    throw new ApiError(409, "UNDER_REVIEW_LOCKED", "This submission is under review and is locked. Wait for the reviewer's decision.");
  }
  throw new ApiError(409, "NOT_EDITABLE", "This submission can no longer be changed.");
}

export async function addEvidenceFile(
  user: SessionUser,
  achievementId: string,
  upload: { name: string; declaredType: string; bytes: Uint8Array },
  meta: { ip?: string | null } = {},
): Promise<AchievementEvidence> {
  const validation = validateEvidenceFile(upload);
  if (!validation.ok) {
    throw new ApiError(422, "INVALID_EVIDENCE_FILE", validation.error, { file: [validation.error] });
  }
  const file = validation.file;
  const db = await getDb();
  const evidenceId = randomUUID();
  const storagePath = `evidence/${user.id}/${achievementId}/${evidenceId}.${file.ext}`;

  await db.transaction(async (tx) => {
    const row = await loadOwnedAchievement(tx, user.id, achievementId);
    assertEditable(row);
    const count = await tx.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievement_evidence WHERE achievement_id = ? AND kind = 'file'",
      [achievementId],
    );
    if (Number(count?.c ?? 0) >= EVIDENCE_MAX_FILES) {
      throw new ApiError(422, "TOO_MANY_FILES", `You can attach up to ${EVIDENCE_MAX_FILES} files per achievement.`);
    }
    // Store the bytes before recording the row; remove them again if the insert fails.
    await getEvidenceStorage().save(storagePath, upload.bytes, file.mime);
    await tx.run(
      `INSERT INTO achievement_evidence (id, achievement_id, uploaded_by, kind, label, file_name, storage_path, mime_type, size_bytes, sha256, created_at)
       VALUES (?, ?, ?, 'file', ?, ?, ?, ?, ?, ?, ?)`,
      [evidenceId, achievementId, user.id, file.safeName.slice(0, 60), file.safeName, storagePath, file.mime, file.size, file.sha256, nowIso()],
    );
    await tx.run("UPDATE achievements SET updated_at = ? WHERE id = ?", [nowIso(), achievementId]);
  }).catch(async (error) => {
    await getEvidenceStorage().delete(storagePath).catch(() => undefined);
    throw error;
  });

  await logAudit(db, {
    actor: { id: user.id, username: user.username, role: user.role },
    action: "evidence.upload",
    targetType: "achievement",
    targetId: achievementId,
    metadata: { evidenceId, mime: file.mime, size: file.size },
    ip: meta.ip,
  });
  await refreshAiAssessment(achievementId);
  const row = await db.get("SELECT * FROM achievement_evidence WHERE id = ?", [evidenceId]);
  return mapEvidence(row!);
}

export async function addEvidenceLink(
  user: SessionUser,
  achievementId: string,
  link: { url: string; label?: string },
): Promise<AchievementEvidence> {
  const db = await getDb();
  const evidenceId = randomUUID();
  await db.transaction(async (tx) => {
    const row = await loadOwnedAchievement(tx, user.id, achievementId);
    assertEditable(row);
    const count = await tx.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievement_evidence WHERE achievement_id = ? AND kind = 'link'",
      [achievementId],
    );
    if (Number(count?.c ?? 0) >= EVIDENCE_MAX_LINKS) {
      throw new ApiError(422, "TOO_MANY_LINKS", `You can attach up to ${EVIDENCE_MAX_LINKS} links per achievement.`);
    }
    await tx.run(
      `INSERT INTO achievement_evidence (id, achievement_id, uploaded_by, kind, label, link_url, created_at)
       VALUES (?, ?, ?, 'link', ?, ?, ?)`,
      [evidenceId, achievementId, user.id, (link.label ?? "").trim().slice(0, 80), link.url.trim(), nowIso()],
    );
    await tx.run("UPDATE achievements SET updated_at = ? WHERE id = ?", [nowIso(), achievementId]);
  });
  await refreshAiAssessment(achievementId);
  const row = await db.get("SELECT * FROM achievement_evidence WHERE id = ?", [evidenceId]);
  return mapEvidence(row!);
}

export async function removeEvidence(user: SessionUser, achievementId: string, evidenceId: string): Promise<void> {
  const db = await getDb();
  let storagePath: string | null = null;
  await db.transaction(async (tx) => {
    const row = await loadOwnedAchievement(tx, user.id, achievementId);
    assertEditable(row);
    const ev = await tx.get("SELECT * FROM achievement_evidence WHERE id = ? AND achievement_id = ?", [evidenceId, achievementId]);
    if (!ev) throw new ApiError(404, "EVIDENCE_NOT_FOUND", "Evidence not found.");
    storagePath = sn(ev, "storage_path");
    await tx.run("DELETE FROM achievement_evidence WHERE id = ?", [evidenceId]);
    await tx.run("UPDATE achievements SET updated_at = ? WHERE id = ?", [nowIso(), achievementId]);
  });
  if (storagePath) await getEvidenceStorage().delete(storagePath).catch(() => undefined);
  await refreshAiAssessment(achievementId);
}

async function insertSystemReview(
  tx: SqlExecutor,
  achievementId: string,
  actorId: string,
  action: ReviewAction,
  notes: string,
): Promise<void> {
  await tx.run(
    `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, notes, created_at)
     VALUES (?, ?, ?, 'system', ?, ?, ?)`,
    [randomUUID(), achievementId, actorId, action, notes, nowIso()],
  );
}

export async function withdrawAchievement(user: SessionUser, achievementId: string): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const row = await loadOwnedAchievement(tx, user.id, achievementId);
    if (!(ACTIVE_REVIEW_STATUSES as readonly string[]).includes(String(row.status))) {
      throw new ApiError(409, "NOT_WITHDRAWABLE", "Only submissions awaiting a decision can be withdrawn.");
    }
    const now = nowIso();
    await tx.run("UPDATE achievements SET status = 'withdrawn', withdrawn_at = ?, updated_at = ? WHERE id = ?", [now, now, achievementId]);
    await insertSystemReview(tx, achievementId, user.id, "withdrawn", "Withdrawn by the member.");
    await logAudit(tx, {
      actor: { id: user.id, username: user.username, role: user.role },
      action: "achievement.withdraw",
      targetType: "achievement",
      targetId: achievementId,
      at: now,
    });
  });
}

export async function resubmitAchievement(user: SessionUser, achievementId: string): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const row = await loadOwnedAchievement(tx, user.id, achievementId);
    if (String(row.status) !== "more_evidence_requested") {
      throw new ApiError(409, "NOT_RESUBMITTABLE", "Only submissions with an evidence request can be resubmitted.");
    }
    const counts = await tx.get<{ files: number; links: number }>(
      `SELECT CAST(COALESCE(SUM(CASE WHEN kind = 'file' THEN 1 ELSE 0 END), 0) AS INTEGER) AS files,
              CAST(COALESCE(SUM(CASE WHEN kind = 'link' THEN 1 ELSE 0 END), 0) AS INTEGER) AS links
       FROM achievement_evidence WHERE achievement_id = ?`,
      [achievementId],
    );
    if (Number(counts?.files ?? 0) + Number(counts?.links ?? 0) === 0) {
      const message = "Attach at least one piece of evidence before resubmitting.";
      throw new ApiError(422, "EVIDENCE_REQUIRED", message, { evidence: [message] });
    }
    const now = nowIso();
    await tx.run(
      "UPDATE achievements SET status = 'submitted', submitted_at = ?, under_review_at = NULL, updated_at = ? WHERE id = ?",
      [now, now, achievementId],
    );
    await insertSystemReview(tx, achievementId, user.id, "resubmitted", "Additional evidence provided — resubmitted for review.");
  });
  await refreshAiAssessment(achievementId);
}

export async function toggleProject(user: SessionUser, achievementId: string): Promise<{ isProject: boolean }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const row = await loadOwnedAchievement(tx, user.id, achievementId);
    if (String(row.status) !== "approved") {
      throw new ApiError(409, "NOT_APPROVED", "Only approved achievements can be featured as projects.");
    }
    const next = !b(row, "is_project");
    await tx.run("UPDATE achievements SET is_project = ?, updated_at = ? WHERE id = ?", [next ? 1 : 0, nowIso(), achievementId]);
    return { isProject: next };
  });
}

// ---------------------------------------------------------------------------
// Feeds, search, review queue
// ---------------------------------------------------------------------------

export async function listPublicFeed(opts: {
  limit?: number;
  offset?: number;
  categoryId?: string | null;
  viewerId?: string | null;
  followingOnly?: boolean;
  username?: string | null;
}): Promise<{ items: AchievementWithRelations[]; total: number }> {
  const db = await getDb();
  const where: string[] = ["a.status = 'approved'", "a.is_public = 1", "p.is_suspended = 0", "p.is_public = 1"];
  const params: (string | number)[] = [];
  if (opts.categoryId) {
    where.push("a.category_id = ?");
    params.push(opts.categoryId);
  }
  if (opts.username) {
    where.push("p.username = ?");
    params.push(opts.username.toLowerCase());
  }
  if (opts.viewerId) {
    if (opts.followingOnly) {
      where.push("(a.user_id = ? OR a.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?))");
      params.push(opts.viewerId, opts.viewerId);
    }
    where.push(
      "a.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?) AND a.user_id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)",
    );
    params.push(opts.viewerId, opts.viewerId);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const totalRow = await db.get<{ c: number }>(
    `SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements a JOIN profiles p ON p.id = a.user_id ${whereSql}`,
    params,
  );
  const limit = Math.min(50, Math.max(1, opts.limit ?? 12));
  const offset = Math.max(0, opts.offset ?? 0);
  const rows = await db.all(
    `${ACHIEVEMENT_SELECT} ${whereSql} ORDER BY COALESCE(a.approved_at, a.submitted_at) DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return { items: await hydrateAchievements(db, rows), total: Number(totalRow?.c ?? 0) };
}

export interface ReviewQueueOptions {
  bucket?: "pending" | "awaiting_user" | "decided" | "all" | AchievementStatus;
  categoryId?: string | null;
  sort?: "oldest" | "newest" | "ai" | "highest";
  limit?: number;
  offset?: number;
  excludeUserId?: string | null;
}

export async function listReviewQueue(opts: ReviewQueueOptions = {}): Promise<{ items: AchievementWithRelations[]; total: number }> {
  const db = await getDb();
  const where: string[] = ["1 = 1"];
  const params: (string | number)[] = [];
  const bucket = opts.bucket ?? "pending";
  if (bucket === "pending") where.push("a.status IN ('submitted','under_review')");
  else if (bucket === "awaiting_user") where.push("a.status = 'more_evidence_requested'");
  else if (bucket === "decided") where.push("a.status IN ('approved','rejected','withdrawn')");
  else if (bucket !== "all") {
    where.push("a.status = ?");
    params.push(bucket);
  }
  if (opts.categoryId) {
    where.push("a.category_id = ?");
    params.push(opts.categoryId);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const totalRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements a ${whereSql}`, params);
  let order = "a.submitted_at ASC";
  if (opts.sort === "newest") order = "a.submitted_at DESC";
  else if (opts.sort === "ai") order = "a.ai_score DESC NULLS LAST, a.submitted_at ASC";
  else if (opts.sort === "highest") order = "a.status = 'under_review' DESC, a.submitted_at ASC";
  const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
  const offset = Math.max(0, opts.offset ?? 0);
  const rows = await db.all(`${ACHIEVEMENT_SELECT} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, limit, offset]);
  // Reviewers may inspect evidence metadata for every queued item.
  const evidenceFor = new Set(rows.map((r) => s(r, "id")));
  return { items: await hydrateAchievements(db, rows, { evidenceFor }), total: Number(totalRow?.c ?? 0) };
}

/** JSON payload we return to clients for an achievement detail (strips internal fields). */
export function toPublicAchievementDetail(detail: AchievementDetail): AchievementDetail {
  return detail;
}

export interface SearchResults {
  achievements: AchievementWithRelations[];
  total: number;
}

export async function searchPublicAchievements(query: string, limit = 12): Promise<SearchResults> {
  const db = await getDb();
  const q = query.trim().toLowerCase();
  if (!q) return { achievements: [], total: 0 };
  const terms = q.split(/\s+/).filter(Boolean).slice(0, 5);
  const where = ["a.status = 'approved'", "a.is_public = 1", "p.is_suspended = 0", "p.is_public = 1"];
  const params: (string | number)[] = [];
  for (const term of terms) {
    where.push("(LOWER(a.title) LIKE ? OR LOWER(a.description) LIKE ? OR LOWER(p.username) LIKE ? OR LOWER(p.display_name) LIKE ? OR LOWER(a.category_id) LIKE ?)");
    const like = `%${term.replace(/%/g, "")}%`;
    params.push(like, like, like, like, like);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const totalRow = await db.get<{ c: number }>(
    `SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements a JOIN profiles p ON p.id = a.user_id ${whereSql}`,
    params,
  );
  const rows = await db.all(`${ACHIEVEMENT_SELECT} ${whereSql} ORDER BY a.approved_at DESC LIMIT ?`, [...params, limit]);
  return { achievements: await hydrateAchievements(db, rows), total: Number(totalRow?.c ?? 0) };
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export function isReviewerRole(role: string): boolean {
  return (REVIEWER_ROLES as readonly string[]).includes(role);
}

export function rowFraudIndicators(row: Row): FraudIndicator[] {
  return parseJson<FraudIndicator[]>(row.fraud_indicators, []);
}

export { mapReview, mapComment, mapCategory, nn, type AuditActor };
