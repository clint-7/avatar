import { randomUUID } from "node:crypto";
import { generateLevelThresholds } from "@/lib/levels";
import { DEFAULT_XP_WEIGHTS } from "@/lib/xp";
import type { Db } from "../db/types";
import { nowIso } from "../db/types";
import contentData from "./content.json";

export function shouldSeedDemo(): boolean {
  return process.env.SEED_DEMO_DATA !== "false";
}

/**
 * Seeds reference content (categories, achievement types, skills, level
 * thresholds, missions, platform settings and public figures) into SQLite when
 * the database is empty. In Postgres mode the same content is seeded by
 * supabase/migrations/0002_seed_content.sql.
 */
export async function seedContent(db: Db): Promise<void> {
  const existing = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM categories");
  if ((existing?.c ?? 0) > 0) return;

  const now = nowIso();
  await db.transaction(async (tx) => {
    for (const c of contentData.categories) {
      await tx.run(
        `INSERT INTO categories (id, name, description, icon, color, sort_order, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [c.id, c.name, c.description, c.icon, c.color, c.sortOrder, now, now],
      );
    }

    for (const t of contentData.achievementTypes) {
      await tx.run(
        `INSERT INTO achievement_types (id, category_id, slug, name, description, base_xp, active, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [t.id, t.categoryId, t.id, t.name, t.description, t.baseXp, t.sortOrder, now, now],
      );
    }

    for (const s of contentData.skills) {
      await tx.run(
        `INSERT INTO skills (id, name, description, icon, color, branch, sort_order, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [s.id, s.name, s.description, "sparkles", s.color, s.branch, s.sortOrder, now],
      );
    }

    for (const t of generateLevelThresholds()) {
      await tx.run("INSERT INTO level_thresholds (level, xp_required) VALUES (?, ?)", [t.level, t.xpRequired]);
    }

    await tx.run(
      "INSERT INTO platform_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
      ["xp_weights", JSON.stringify(DEFAULT_XP_WEIGHTS), now, null],
    );
    await tx.run("INSERT INTO platform_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)", [
      "seed_version",
      "1",
      now,
      null,
    ]);

    for (const m of contentData.missions) {
      await tx.run(
        `INSERT INTO missions (id, slug, title, description, kind, category, xp_reward, requires_proof, proof_hint, min_level, active, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          m.id,
          m.slug,
          m.title,
          m.description,
          m.kind,
          m.category,
          m.xpReward,
          m.requiresProof ? 1 : 0,
          m.proofHint,
          m.minLevel,
          m.active ? 1 : 0,
          m.sortOrder,
          now,
        ],
      );
    }

    for (const f of contentData.publicFigures) {
      const figureId = randomUUID();
      await tx.run(
        `INSERT INTO public_figures (id, slug, name, headline, category, country_code, bio, avatar_color, skills, claim_status, is_featured, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unclaimed', ?, ?, ?)`,
        [
          figureId,
          f.slug,
          f.name,
          f.headline,
          f.category,
          f.countryCode || null,
          f.bio,
          f.avatarColor,
          JSON.stringify(f.skills),
          f.isFeatured ? 1 : 0,
          now,
          now,
        ],
      );
      let order = 0;
      for (const m of f.milestones) {
        order += 1;
        await tx.run(
          `INSERT INTO public_figure_milestones (id, public_figure_id, title, description, period_label, category_id, estimated_xp, sort_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [randomUUID(), figureId, m.title, m.description, m.periodLabel, m.categoryId ?? null, m.estimatedXp, order, now],
        );
      }
      for (const s of f.sources) {
        await tx.run(
          `INSERT INTO public_figure_sources (id, public_figure_id, title, url, publisher, published_label, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [randomUUID(), figureId, s.title, s.url, s.publisher, s.publishedLabel, now],
        );
      }
    }
  });
}
