import type { AchievementType, Category, Mission } from "@/lib/types";
import { getDb } from "../db";
import { mapAchievementType, mapCategory, mapMission } from "../mappers";

export async function listCategories(includeInactive = false): Promise<Category[]> {
  const db = await getDb();
  const rows = await db.all(`SELECT * FROM categories ${includeInactive ? "" : "WHERE active = 1"} ORDER BY sort_order ASC, name ASC`);
  return rows.map(mapCategory);
}

export async function getCategory(id: string): Promise<Category | null> {
  const db = await getDb();
  const row = await db.get("SELECT * FROM categories WHERE id = ?", [id]);
  return row ? mapCategory(row) : null;
}

export async function listAchievementTypes(opts: { includeInactive?: boolean; categoryId?: string } = {}): Promise<AchievementType[]> {
  const db = await getDb();
  const where: string[] = [];
  const params: string[] = [];
  if (!opts.includeInactive) where.push("active = 1");
  if (opts.categoryId) {
    where.push("category_id = ?");
    params.push(opts.categoryId);
  }
  const rows = await db.all(
    `SELECT * FROM achievement_types ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY category_id ASC, sort_order ASC, name ASC`,
    params,
  );
  return rows.map(mapAchievementType);
}

export async function listMissions(includeInactive = false): Promise<Mission[]> {
  const db = await getDb();
  const rows = await db.all(`SELECT * FROM missions ${includeInactive ? "" : "WHERE active = 1"} ORDER BY kind ASC, sort_order ASC, id ASC`);
  return rows.map(mapMission);
}
