import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type {
  ClaimDecision,
  PublicFigure,
  PublicFigureClaim,
  PublicFigureMilestone,
  PublicFigureSource,
  SessionUser,
} from "@/lib/types";
import type { claimSchema } from "@/lib/validation";
import { getDb } from "../db";
import type { SqlExecutor, SqlParam } from "../db/types";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import { b, mapClaim, mapMilestone, mapPublicFigureBase, mapSource, n, s, sn } from "../mappers";
import { logAudit } from "./audit";
import { createNotification } from "./notifications";

export type ClaimInput = z.infer<typeof claimSchema>;

export interface PublicFigureSummary {
  id: string;
  slug: string;
  name: string;
  headline: string;
  category: string;
  countryCode: string | null;
  avatarColor: string;
  estimatedXp: number;
  claimStatus: PublicFigure["claimStatus"];
  isFeatured: boolean;
  milestoneCount: number;
  sourceCount: number;
  skills: { name: string; level: number }[];
}

export async function listPublicFigures(
  opts: { q?: string; category?: string; featuredOnly?: boolean; limit?: number; offset?: number } = {},
): Promise<{ items: PublicFigureSummary[]; total: number; categories: string[] }> {
  const db = await getDb();
  const where: string[] = ["1 = 1"];
  const params: SqlParam[] = [];
  if (opts.q?.trim()) {
    const like = `%${opts.q.trim().toLowerCase().replace(/%/g, "")}%`;
    where.push("(LOWER(f.name) LIKE ? OR LOWER(f.slug) LIKE ? OR LOWER(f.headline) LIKE ? OR LOWER(f.category) LIKE ? OR LOWER(f.bio) LIKE ?)");
    params.push(like, like, like, like, like);
  }
  if (opts.category) {
    where.push("f.category = ?");
    params.push(opts.category);
  }
  if (opts.featuredOnly) where.push("f.is_featured = 1");
  const whereSql = where.join(" AND ");
  const totalRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM public_figures f WHERE ${whereSql}`, params);
  const limit = Math.min(60, Math.max(1, opts.limit ?? 24));
  const offset = Math.max(0, opts.offset ?? 0);
  const rows = await db.all(
    `SELECT f.*,
            COALESCE((SELECT CAST(SUM(m.estimated_xp) AS INTEGER) FROM public_figure_milestones m WHERE m.public_figure_id = f.id), 0) AS estimated_xp,
            (SELECT CAST(COUNT(*) AS INTEGER) FROM public_figure_milestones m WHERE m.public_figure_id = f.id) AS milestone_count,
            (SELECT CAST(COUNT(*) AS INTEGER) FROM public_figure_sources src WHERE src.public_figure_id = f.id) AS source_count
     FROM public_figures f WHERE ${whereSql}
     ORDER BY f.is_featured DESC, estimated_xp DESC, f.name ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  const categoriesRows = await db.all<{ category: string }>("SELECT DISTINCT category FROM public_figures ORDER BY category ASC");
  return {
    items: rows.map((r) => {
      const base = mapPublicFigureBase(r);
      return {
        id: base.id,
        slug: base.slug,
        name: base.name,
        headline: base.headline,
        category: base.category,
        countryCode: base.countryCode,
        avatarColor: base.avatarColor,
        estimatedXp: n(r, "estimated_xp"),
        claimStatus: base.claimStatus,
        isFeatured: base.isFeatured,
        milestoneCount: n(r, "milestone_count"),
        sourceCount: n(r, "source_count"),
        skills: base.skills,
      };
    }),
    total: Number(totalRow?.c ?? 0),
    categories: categoriesRows.map((c) => String(c.category)),
  };
}

export async function getPublicFigureBySlug(slug: string, exec?: SqlExecutor): Promise<PublicFigure | null> {
  const db = exec ?? (await getDb());
  const row = await db.get(
    `SELECT f.*, p.username AS claimed_by_username
     FROM public_figures f LEFT JOIN profiles p ON p.id = f.claimed_by
     WHERE f.slug = ?`,
    [slug],
  );
  if (!row) return null;
  const base = mapPublicFigureBase(row);
  const milestones = (await db.all("SELECT * FROM public_figure_milestones WHERE public_figure_id = ? ORDER BY sort_order ASC, id ASC", [base.id])).map(
    mapMilestone,
  );
  const sources = (await db.all("SELECT * FROM public_figure_sources WHERE public_figure_id = ? ORDER BY created_at ASC, id ASC", [base.id])).map(
    mapSource,
  );
  return {
    ...base,
    estimatedXp: milestones.reduce((sum, m) => sum + m.estimatedXp, 0),
    milestones,
    sources,
  };
}

export async function listFeaturedFigures(limit = 4): Promise<PublicFigure[]> {
  const db = await getDb();
  const rows = await db.all("SELECT slug FROM public_figures ORDER BY is_featured DESC, name ASC LIMIT ?", [limit]);
  const out: PublicFigure[] = [];
  for (const r of rows) {
    const f = await getPublicFigureBySlug(String(r.slug));
    if (f) out.push(f);
  }
  return out;
}

export interface MyClaim {
  id: string;
  verificationStatus: ClaimDecision;
  createdAt: string;
  adminNotes: string;
}

export async function getMyClaims(userId: string): Promise<Record<string, MyClaim>> {
  const db = await getDb();
  const rows = await db.all("SELECT * FROM public_figure_claims WHERE user_id = ? ORDER BY created_at DESC", [userId]);
  const out: Record<string, MyClaim> = {};
  for (const r of rows) {
    const figureId = s(r, "public_figure_id");
    if (!out[figureId]) {
      out[figureId] = {
        id: s(r, "id"),
        verificationStatus: s(r, "verification_status") as ClaimDecision,
        createdAt: s(r, "created_at"),
        adminNotes: s(r, "admin_notes"),
      };
    }
  }
  return out;
}

export async function submitClaim(
  user: SessionUser,
  slug: string,
  input: ClaimInput,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const figure = await tx.get("SELECT * FROM public_figures WHERE slug = ?", [slug]);
    if (!figure) throw new ApiError(404, "FIGURE_NOT_FOUND", "That public figure profile does not exist.");
    const figureId = s(figure, "id");
    if (s(figure, "claim_status") === "claimed_verified") {
      throw new ApiError(409, "ALREADY_CLAIMED", "This profile has already been verified and claimed.");
    }
    const pending = await tx.get(
      "SELECT id FROM public_figure_claims WHERE public_figure_id = ? AND user_id = ? AND verification_status = 'pending'",
      [figureId, user.id],
    );
    if (pending) throw new ApiError(409, "CLAIM_PENDING", "You already have a claim under review for this profile.");

    const id = randomUUID();
    const now = nowIso();
    await tx.run(
      `INSERT INTO public_figure_claims (id, public_figure_id, user_id, relationship, statement, contact_email, verification_status, admin_notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', '', ?)`,
      [id, figureId, user.id, input.relationship, input.statement.trim(), input.contactEmail.trim().toLowerCase(), now],
    );
    await tx.run("UPDATE public_figures SET claim_status = 'claim_pending', updated_at = ? WHERE id = ? AND claim_status = 'unclaimed'", [now, figureId]);
    await logAudit(tx, {
      actor: { id: user.id, username: user.username, role: user.role },
      action: "claim.submit",
      targetType: "public_figure_claim",
      targetId: id,
      metadata: { figureId, slug, relationship: input.relationship },
      ip: meta.ip,
      at: now,
    });
    const admins = await tx.all<{ id: string }>("SELECT id FROM profiles WHERE role = 'admin' AND is_suspended = 0");
    for (const a of admins) {
      if (a.id === user.id) continue;
      await createNotification(tx, {
        userId: a.id,
        type: "claim_submitted",
        title: `New profile claim: ${s(figure, "name")}`,
        body: `@${user.username} submitted a claim (${input.relationship.replace("_", " ")}). Review it in the admin console.`,
        link: "/admin/claims",
        actorId: user.id,
        at: now,
      });
    }
    return { id };
  });
}

const CLAIM_SELECT = `
  SELECT c.*, f.name AS public_figure_name, f.slug AS public_figure_slug, p.username AS username, p.display_name AS display_name
  FROM public_figure_claims c
  JOIN public_figures f ON f.id = c.public_figure_id
  LEFT JOIN profiles p ON p.id = c.user_id
`;

export async function listClaims(status: "all" | ClaimDecision = "all"): Promise<PublicFigureClaim[]> {
  const db = await getDb();
  const rows =
    status === "all"
      ? await db.all(`${CLAIM_SELECT} ORDER BY CASE WHEN c.verification_status = 'pending' THEN 0 ELSE 1 END, c.created_at DESC LIMIT 200`)
      : await db.all(`${CLAIM_SELECT} WHERE c.verification_status = ? ORDER BY c.created_at DESC LIMIT 200`, [status]);
  return rows.map(mapClaim);
}

export async function decideClaim(
  admin: SessionUser,
  claimId: string,
  input: { decision: "approved" | "rejected"; adminNotes?: string },
  meta: { ip?: string | null } = {},
): Promise<PublicFigureClaim> {
  // Defence in depth: the admin route already enforces this, the service does too.
  if (admin.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Only administrators can decide profile claims.");
  const db = await getDb();
  return db.transaction(async (tx) => {
    const claim = await tx.get(`${CLAIM_SELECT} WHERE c.id = ?`, [claimId]);
    if (!claim) throw new ApiError(404, "CLAIM_NOT_FOUND", "Claim not found.");
    if (s(claim, "verification_status") !== "pending") {
      throw new ApiError(409, "ALREADY_DECIDED", "This claim has already been decided.");
    }
    const figureId = s(claim, "public_figure_id");
    const now = nowIso();
    const notes = (input.adminNotes ?? "").trim().slice(0, 1000);
    const figure = await tx.get<{ name: string; claim_status: string }>("SELECT name, claim_status FROM public_figures WHERE id = ?", [figureId]);

    if (input.decision === "approved") {
      await tx.run(
        "UPDATE public_figure_claims SET verification_status = 'approved', reviewed_by = ?, reviewed_at = ?, admin_notes = ? WHERE id = ?",
        [admin.id, now, notes, claimId],
      );
      await tx.run("UPDATE public_figures SET claimed_by = ?, claim_status = 'claimed_verified', updated_at = ? WHERE id = ?", [
        s(claim, "user_id"),
        now,
        figureId,
      ]);
      await tx.run(
        `UPDATE public_figure_claims SET verification_status = 'rejected', reviewed_by = ?, reviewed_at = ?,
           admin_notes = CASE WHEN admin_notes = '' THEN 'Another claim for this profile was verified first.' ELSE admin_notes END
         WHERE public_figure_id = ? AND verification_status = 'pending' AND id <> ?`,
        [admin.id, now, figureId, claimId],
      );
      await createNotification(tx, {
        userId: s(claim, "user_id"),
        type: "claim_decision",
        title: `Profile claim approved: ${figure?.name ?? "Public figure"}`,
        body: notes || "Your claim was verified. The profile now shows your verified link.",
        link: `/people/${s(claim, "public_figure_slug")}`,
        actorId: admin.id,
        at: now,
      });
    } else {
      await tx.run(
        "UPDATE public_figure_claims SET verification_status = 'rejected', reviewed_by = ?, reviewed_at = ?, admin_notes = ? WHERE id = ?",
        [admin.id, now, notes, claimId],
      );
      const others = await tx.get<{ c: number }>(
        "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM public_figure_claims WHERE public_figure_id = ? AND verification_status = 'pending'",
        [figureId],
      );
      const current = await tx.get<{ claim_status: string }>("SELECT claim_status FROM public_figures WHERE id = ?", [figureId]);
      if (Number(others?.c ?? 0) === 0 && current?.claim_status === "claim_pending") {
        await tx.run("UPDATE public_figures SET claim_status = 'unclaimed', updated_at = ? WHERE id = ?", [now, figureId]);
      }
      await createNotification(tx, {
        userId: s(claim, "user_id"),
        type: "claim_decision",
        title: `Profile claim not approved: ${figure?.name ?? "Public figure"}`,
        body: notes || "We could not verify this claim with the information provided.",
        link: `/people/${s(claim, "public_figure_slug")}`,
        actorId: admin.id,
        at: now,
      });
    }

    await logAudit(tx, {
      actor: { id: admin.id, username: admin.username, role: admin.role },
      action: `claim.${input.decision}`,
      targetType: "public_figure_claim",
      targetId: claimId,
      metadata: { figureId, figureName: figure?.name, userId: s(claim, "user_id") },
      ip: meta.ip,
      at: now,
    });
    const updated = await tx.get(`${CLAIM_SELECT} WHERE c.id = ?`, [claimId]);
    return mapClaim(updated!);
  });
}

export { b, sn, type PublicFigureMilestone, type PublicFigureSource };
