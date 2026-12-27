import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  DEFAULT_XP_WEIGHTS,
  validateWeights,
  type XpWeights,
} from "@/lib/xp";
import type {
  AdminStats,
  AuditLog,
  Profile,
  SessionUser,
  UserRole,
} from "@/lib/types";
import type {
  achievementTypeCreateSchema,
  achievementTypeUpdateSchema,
  categoryUpdateSchema,
  missionUpsertSchema,
  publicFigureUpsertSchema,
  skillUpsertSchema,
} from "@/lib/validation";
import { dataBackend } from "../env";
import { getDb } from "../db";
import type { SqlExecutor, SqlParam } from "../db/types";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import { mapAuditLog, mapProfile } from "../mappers";
import { logAudit } from "./audit";
import { replaceThresholds } from "./levels";
import { createNotification } from "./notifications";
import { saveSetting, getPlatformSettings } from "./settings";

export interface AdminMeta {
  ip?: string | null;
  userAgent?: string | null;
}

function actorOf(admin: SessionUser) {
  return { id: admin.id, username: admin.username, role: admin.role };
}

function kebab(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export async function getAdminStats(): Promise<AdminStats> {
  const db = await getDb();
  const since7 = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const one = async (sql: string, params: SqlParam[] = []) => Number((await db.get<{ c: number }>(sql, params))?.c ?? 0);
  return {
    users: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles"),
    newUsers7d: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles WHERE created_at >= ?", [since7]),
    approvedAchievements: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE status = 'approved'"),
    pendingReviews: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE status IN ('submitted','under_review')"),
    verifiedXpAwarded: await one("SELECT CAST(COALESCE(SUM(amount), 0) AS INTEGER) AS c FROM xp_ledger WHERE verified = 1"),
    missionXpAwarded: await one("SELECT CAST(COALESCE(SUM(amount), 0) AS INTEGER) AS c FROM xp_ledger WHERE kind = 'mission'"),
    openReports: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM reports WHERE status IN ('open','reviewing')"),
    publicFigures: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM public_figures"),
    pendingClaims: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM public_figure_claims WHERE verification_status = 'pending'"),
    approvals7d: await one("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE status = 'approved' AND approved_at >= ?", [since7]),
  };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export interface AdminUserRow extends Profile {
  email: string | null;
  approvedAchievements: number;
  pendingAchievements: number;
  adminAdjustmentXp: number;
  followersCount: number;
}

export async function listUsers(opts: { q?: string; role?: UserRole | "all"; page?: number; pageSize?: number } = {}): Promise<{ items: AdminUserRow[]; total: number }> {
  const db = await getDb();
  const where: string[] = ["1 = 1"];
  const params: SqlParam[] = [];
  if (opts.q?.trim()) {
    const like = `%${opts.q.trim().toLowerCase().replace(/%/g, "")}%`;
    where.push("(LOWER(p.username) LIKE ? OR LOWER(p.display_name) LIKE ?)");
    params.push(like, like);
  }
  if (opts.role && opts.role !== "all") {
    where.push("p.role = ?");
    params.push(opts.role);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 25));
  const totalRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles p ${whereSql}`, params);
  const rows = await db.all(
    `SELECT p.*,
            (SELECT CAST(COUNT(*) AS INTEGER) FROM achievements a WHERE a.user_id = p.id AND a.status = 'approved') AS approved_c,
            (SELECT CAST(COUNT(*) AS INTEGER) FROM achievements a WHERE a.user_id = p.id AND a.status IN ('submitted','under_review')) AS pending_c,
            (SELECT CAST(COALESCE(SUM(l.amount), 0) AS INTEGER) FROM xp_ledger l WHERE l.user_id = p.id AND l.kind = 'admin_adjustment') AS adj_sum,
            (SELECT CAST(COUNT(*) AS INTEGER) FROM follows f WHERE f.following_id = p.id) AS followers_c
     FROM profiles p ${whereSql}
     ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  const emails = new Map<string, string>();
  if (dataBackend() === "sqlite" && rows.length) {
    const ids = rows.map((r) => String(r.id));
    const placeholders = ids.map(() => "?").join(",");
    try {
      const emailRows = await db.all<{ id: string; email: string }>(`SELECT id, email FROM local_users WHERE id IN (${placeholders})`, ids);
      for (const e of emailRows) emails.set(e.id, e.email);
    } catch {
      /* local_users only exists in the SQLite backend */
    }
  }

  return {
    items: rows.map((r) => ({
      ...mapProfile(r),
      email: emails.get(String(r.id)) ?? null,
      approvedAchievements: Number(r.approved_c ?? 0),
      pendingAchievements: Number(r.pending_c ?? 0),
      adminAdjustmentXp: Number(r.adj_sum ?? 0),
      followersCount: Number(r.followers_c ?? 0),
    })),
    total: Number(totalRow?.c ?? 0),
  };
}

export async function adminUpdateUser(
  admin: SessionUser,
  targetId: string,
  input: { role?: UserRole; suspended?: boolean },
  meta: AdminMeta = {},
): Promise<Profile> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const target = await tx.get("SELECT * FROM profiles WHERE id = ?", [targetId]);
    if (!target) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    const currentRole = String(target.role) as UserRole;
    const currentSuspended = Number(target.is_suspended ?? 0) === 1;
    if (targetId === admin.id) {
      throw new ApiError(422, "SELF_MODIFICATION", "You cannot change your own role or suspend your own account.");
    }
    const nextRole = input.role ?? currentRole;
    const nextSuspended = input.suspended ?? currentSuspended;
    const demotingAdmin = currentRole === "admin" && (nextRole !== "admin" || nextSuspended);
    if (demotingAdmin) {
      const otherAdmins = await tx.get<{ c: number }>(
        "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles WHERE role = 'admin' AND is_suspended = 0 AND id <> ?",
        [targetId],
      );
      if (Number(otherAdmins?.c ?? 0) === 0) {
        throw new ApiError(409, "LAST_ADMIN", "At least one active administrator must remain.");
      }
    }
    const now = nowIso();
    await tx.run("UPDATE profiles SET role = ?, is_suspended = ?, updated_at = ? WHERE id = ?", [
      nextRole,
      nextSuspended ? 1 : 0,
      now,
      targetId,
    ]);
    if (nextSuspended && dataBackend() === "sqlite") {
      try {
        await tx.run("DELETE FROM local_sessions WHERE user_id = ?", [targetId]);
      } catch {
        /* ignore */
      }
    }
    if (nextSuspended && !currentSuspended) {
      // Invalidate stored sessions for the account so a suspension takes effect immediately.
    }
    if (nextRole !== currentRole || nextSuspended !== currentSuspended) {
      await createNotification(tx, {
        userId: targetId,
        type: "account_update",
        title: nextSuspended ? "Your account has been suspended" : "Your account was updated",
        body: nextSuspended
          ? "An administrator suspended your account. Contact support if you believe this is a mistake."
          : `Your role is now ${nextRole}.`,
        link: "/settings",
        at: now,
      });
    }
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.user_update",
      targetType: "profile",
      targetId,
      metadata: {
        previousRole: currentRole,
        role: nextRole,
        previousSuspended: currentSuspended,
        suspended: nextSuspended,
        targetUsername: String(target.username),
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
      at: now,
    });
    const row = await tx.get("SELECT * FROM profiles WHERE id = ?", [targetId]);
    return mapProfile(row!);
  });
}

// ---------------------------------------------------------------------------
// Audit logs
// ---------------------------------------------------------------------------

export async function listAuditLogs(opts: { q?: string; action?: string; page?: number; pageSize?: number } = {}): Promise<{ items: AuditLog[]; total: number }> {
  const db = await getDb();
  const where: string[] = ["1 = 1"];
  const params: SqlParam[] = [];
  if (opts.q?.trim()) {
    const like = `%${opts.q.trim().toLowerCase().replace(/%/g, "")}%`;
    where.push("(LOWER(action) LIKE ? OR LOWER(COALESCE(actor_username, '')) LIKE ? OR LOWER(COALESCE(target_id, '')) LIKE ?)");
    params.push(like, like, like);
  }
  if (opts.action?.trim()) {
    where.push("action LIKE ?");
    params.push(`${opts.action.trim()}%`);
  }
  const whereSql = `WHERE ${where.join(" AND ")}`;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 40));
  const totalRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM audit_logs ${whereSql}`, params);
  const rows = await db.all(`SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [
    ...params,
    pageSize,
    (page - 1) * pageSize,
  ]);
  return { items: rows.map(mapAuditLog), total: Number(totalRow?.c ?? 0) };
}

// ---------------------------------------------------------------------------
// XP configuration & level thresholds
// ---------------------------------------------------------------------------

export async function updateXpConfig(admin: SessionUser, weights: XpWeights, meta: AdminMeta = {}): Promise<{ xpWeights: XpWeights }> {
  const problem = validateWeights(weights);
  if (problem) throw new ApiError(422, "INVALID_WEIGHTS", problem);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const previous = await getPlatformSettings(tx);
    const clean: XpWeights = {
      difficulty: weights.difficulty,
      impact: weights.impact,
      consistency: weights.consistency,
      originality: weights.originality,
      evidence_quality: weights.evidence_quality,
    };
    await saveSetting(tx, "xp_weights", JSON.stringify(clean), admin.id);
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.xp_config",
      targetType: "platform_settings",
      targetId: "xp_weights",
      metadata: { previous: previous.xpWeights, next: clean },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { xpWeights: clean };
  });
}

export async function updateLevelThresholds(
  admin: SessionUser,
  thresholds: { level: number; xpRequired: number }[],
  meta: AdminMeta = {},
): Promise<{ changedProfiles: number }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const changedProfiles = await replaceThresholds(tx, thresholds);
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.level_thresholds",
      targetType: "level_thresholds",
      targetId: "all",
      metadata: { changedProfiles, sample: thresholds.filter((t) => [1, 2, 3, 5, 10, 20, 30, 50, 75, 100].includes(t.level)) },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { changedProfiles };
  });
}

// ---------------------------------------------------------------------------
// Taxonomy & content administration
// ---------------------------------------------------------------------------

async function ensureUnique(kind: "figure" | "mission" | "type", base: string, tx: SqlExecutor, excludeId?: string): Promise<string> {
  const table = kind === "figure" ? "public_figures" : kind === "mission" ? "missions" : "achievement_types";
  let candidate = base || `${kind}-${randomUUID().slice(0, 6)}`;
  for (let i = 2; i < 50; i++) {
    const row = await tx.get<{ id: string }>(`SELECT id FROM ${table} WHERE slug = ?`, [candidate]);
    if (!row || row.id === excludeId) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${randomUUID().slice(0, 6)}`;
}

export async function updateCategory(admin: SessionUser, id: string, input: z.infer<typeof categoryUpdateSchema>, meta: AdminMeta = {}): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const existing = await tx.get("SELECT * FROM categories WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "CATEGORY_NOT_FOUND", "Category not found.");
    const sets: string[] = [];
    const params: SqlParam[] = [];
    if (input.name !== undefined) {
      sets.push("name = ?");
      params.push(input.name);
    }
    if (input.description !== undefined) {
      sets.push("description = ?");
      params.push(input.description);
    }
    if (input.color !== undefined) {
      sets.push("color = ?");
      params.push(input.color);
    }
    if (input.icon !== undefined) {
      sets.push("icon = ?");
      params.push(input.icon);
    }
    if (input.active !== undefined) {
      sets.push("active = ?");
      params.push(input.active ? 1 : 0);
    }
    if (input.sortOrder !== undefined) {
      sets.push("sort_order = ?");
      params.push(input.sortOrder);
    }
    if (!sets.length) return;
    sets.push("updated_at = ?");
    params.push(nowIso());
    await tx.run(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?`, [...params, id]);
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.category_update",
      targetType: "category",
      targetId: id,
      metadata: { changes: input },
      ip: meta.ip,
      at: params[params.length - 1] as string,
    });
  });
}

export async function createAchievementType(
  admin: SessionUser,
  input: z.infer<typeof achievementTypeCreateSchema>,
  meta: AdminMeta = {},
): Promise<{ id: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const category = await tx.get("SELECT id FROM categories WHERE id = ?", [input.categoryId]);
    if (!category) throw new ApiError(422, "INVALID_CATEGORY", "Category not found.");
    const slug = await ensureUnique("type", kebab(input.name) || "type", tx);
    const now = nowIso();
    const maxRow = await tx.get<{ m: number }>("SELECT CAST(COALESCE(MAX(sort_order), 0) AS INTEGER) AS m FROM achievement_types WHERE category_id = ?", [
      input.categoryId,
    ]);
    await tx.run(
      `INSERT INTO achievement_types (id, category_id, slug, name, description, base_xp, active, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [slug, input.categoryId, slug, input.name, input.description ?? "", input.baseXp, Number(maxRow?.m ?? 0) + 1, now, now],
    );
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.type_create",
      targetType: "achievement_type",
      targetId: slug,
      metadata: { name: input.name, categoryId: input.categoryId, baseXp: input.baseXp },
      ip: meta.ip,
      at: now,
    });
    return { id: slug };
  });
}

export async function updateAchievementType(
  admin: SessionUser,
  id: string,
  input: z.infer<typeof achievementTypeUpdateSchema>,
  meta: AdminMeta = {},
): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const existing = await tx.get("SELECT * FROM achievement_types WHERE id = ?", [id]);
    if (!existing) throw new ApiError(404, "TYPE_NOT_FOUND", "Achievement type not found.");
    const sets: string[] = [];
    const params: SqlParam[] = [];
    if (input.name !== undefined) {
      sets.push("name = ?");
      params.push(input.name);
    }
    if (input.description !== undefined) {
      sets.push("description = ?");
      params.push(input.description);
    }
    if (input.baseXp !== undefined) {
      sets.push("base_xp = ?");
      params.push(input.baseXp);
    }
    if (input.active !== undefined) {
      sets.push("active = ?");
      params.push(input.active ? 1 : 0);
    }
    if (!sets.length) return;
    sets.push("updated_at = ?");
    params.push(nowIso());
    await tx.run(`UPDATE achievement_types SET ${sets.join(", ")} WHERE id = ?`, [...params, id]);
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.type_update",
      targetType: "achievement_type",
      targetId: id,
      metadata: { previousBaseXp: Number(existing.base_xp), changes: input },
      ip: meta.ip,
      at: params[params.length - 1] as string,
    });
  });
}

export async function upsertSkill(admin: SessionUser, input: z.infer<typeof skillUpsertSchema>, meta: AdminMeta = {}): Promise<{ id: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const id = input.id ?? kebab(input.name);
    if (!id) throw new ApiError(422, "INVALID_SKILL", "Skill name is invalid.");
    const existing = await tx.get("SELECT * FROM skills WHERE id = ?", [id]);
    const now = nowIso();
    // Defaults mirror the zod schema so direct service calls (tests, scripts) are safe too.
    const description = input.description ?? "";
    const color = input.color ?? "#a78bfa";
    const branch = input.branch ?? "general";
    const active = input.active ?? true;
    const sortOrder = input.sortOrder ?? 0;
    if (existing) {
      await tx.run("UPDATE skills SET name = ?, description = ?, color = ?, branch = ?, active = ?, sort_order = ? WHERE id = ?", [
        input.name,
        description,
        color,
        branch,
        active ? 1 : 0,
        sortOrder,
        id,
      ]);
    } else {
      await tx.run(
        "INSERT INTO skills (id, name, description, icon, color, branch, sort_order, active, created_at) VALUES (?, ?, ?, 'sparkles', ?, ?, ?, ?, ?)",
        [id, input.name, description, color, branch, sortOrder, active ? 1 : 0, now],
      );
    }
    await logAudit(tx, {
      actor: actorOf(admin),
      action: existing ? "admin.skill_update" : "admin.skill_create",
      targetType: "skill",
      targetId: id,
      metadata: { name: input.name, branch: input.branch, active: input.active },
      ip: meta.ip,
      at: now,
    });
    return { id };
  });
}

export async function upsertMission(admin: SessionUser, input: z.infer<typeof missionUpsertSchema>, meta: AdminMeta = {}): Promise<{ id: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const now = nowIso();
    if (input.id) {
      const existing = await tx.get("SELECT * FROM missions WHERE id = ?", [input.id]);
      if (!existing) throw new ApiError(404, "MISSION_NOT_FOUND", "Mission not found.");
      const slug = input.slug && input.slug !== String(existing.slug) ? await ensureUnique("mission", input.slug, tx, input.id) : String(existing.slug);
      await tx.run(
        `UPDATE missions SET slug = ?, title = ?, description = ?, kind = ?, category = ?, xp_reward = ?, requires_proof = ?, proof_hint = ?, min_level = ?, active = ?, sort_order = ? WHERE id = ?`,
        [
          slug,
          input.title,
          input.description,
          input.kind,
          input.category,
          input.xpReward,
          input.requiresProof ? 1 : 0,
          input.proofHint,
          input.minLevel,
          input.active ? 1 : 0,
          input.sortOrder,
          input.id,
        ],
      );
      await logAudit(tx, {
        actor: actorOf(admin),
        action: "admin.mission_update",
        targetType: "mission",
        targetId: input.id,
        metadata: { title: input.title, xpReward: input.xpReward, active: input.active },
        ip: meta.ip,
        at: now,
      });
      return { id: input.id };
    }
    const slug = await ensureUnique("mission", input.slug || kebab(input.title) || "mission", tx);
    const id = randomUUID();
    await tx.run(
      `INSERT INTO missions (id, slug, title, description, kind, category, xp_reward, requires_proof, proof_hint, min_level, active, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        slug,
        input.title,
        input.description,
        input.kind,
        input.category,
        input.xpReward,
        input.requiresProof ? 1 : 0,
        input.proofHint,
        input.minLevel,
        input.active ? 1 : 0,
        input.sortOrder,
        now,
      ],
    );
    await logAudit(tx, {
      actor: actorOf(admin),
      action: "admin.mission_create",
      targetType: "mission",
      targetId: id,
      metadata: { title: input.title, xpReward: input.xpReward },
      ip: meta.ip,
      at: now,
    });
    return { id };
  });
}

export async function upsertPublicFigure(
  admin: SessionUser,
  input: z.infer<typeof publicFigureUpsertSchema>,
  figureId?: string,
  meta: AdminMeta = {},
): Promise<{ id: string; slug: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const now = nowIso();
    let id = figureId ?? "";
    let slug = "";
    const existing = figureId ? await tx.get("SELECT * FROM public_figures WHERE id = ?", [figureId]) : undefined;
    if (figureId && !existing) throw new ApiError(404, "FIGURE_NOT_FOUND", "Public figure not found.");
    // The headline estimate is always derived as SUM(milestones.estimated_xp) at read time.
    if (existing) {
      slug = input.slug && input.slug !== String(existing.slug) ? await ensureUnique("figure", input.slug, tx, figureId) : String(existing.slug);
      await tx.run(
        `UPDATE public_figures SET slug = ?, name = ?, headline = ?, category = ?, country_code = ?, bio = ?, avatar_color = ?, skills = ?, is_featured = ?, updated_at = ? WHERE id = ?`,
        [
          slug,
          input.name,
          input.headline,
          input.category,
          input.countryCode ? input.countryCode.toUpperCase() : null,
          input.bio,
          input.avatarColor,
          JSON.stringify(input.skills ?? []),
          input.isFeatured ? 1 : 0,
          now,
          id,
        ],
      );
      await tx.run("DELETE FROM public_figure_milestones WHERE public_figure_id = ?", [id]);
      await tx.run("DELETE FROM public_figure_sources WHERE public_figure_id = ?", [id]);
    } else {
      id = randomUUID();
      slug = await ensureUnique("figure", input.slug || kebab(input.name) || "figure", tx);
      await tx.run(
        `INSERT INTO public_figures (id, slug, name, headline, category, country_code, bio, avatar_color, skills, claim_status, is_featured, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unclaimed', ?, ?, ?)`,
        [
          id,
          slug,
          input.name,
          input.headline,
          input.category,
          input.countryCode ? input.countryCode.toUpperCase() : null,
          input.bio,
          input.avatarColor,
          JSON.stringify(input.skills ?? []),
          input.isFeatured ? 1 : 0,
          now,
          now,
        ],
      );
    }
    let order = 0;
    for (const m of input.milestones ?? []) {
      order += 1;
      await tx.run(
        `INSERT INTO public_figure_milestones (id, public_figure_id, title, description, period_label, category_id, estimated_xp, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), id, m.title, m.description, m.periodLabel, m.categoryId || null, m.estimatedXp, order, now],
      );
    }
    for (const src of input.sources ?? []) {
      await tx.run(
        `INSERT INTO public_figure_sources (id, public_figure_id, title, url, publisher, published_label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), id, src.title, src.url, src.publisher ?? "", src.publishedLabel ?? "", now],
      );
    }
    await logAudit(tx, {
      actor: actorOf(admin),
      action: existing ? "admin.figure_update" : "admin.figure_create",
      targetType: "public_figure",
      targetId: id,
      metadata: { name: input.name, slug, milestones: input.milestones?.length ?? 0, sources: input.sources?.length ?? 0 },
      ip: meta.ip,
      at: now,
    });
    return { id, slug };
  });
}

export { DEFAULT_XP_WEIGHTS };
