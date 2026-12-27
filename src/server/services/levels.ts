import {
  generateLevelThresholds,
  levelForXp,
  validateThresholds,
  type LevelThreshold,
} from "@/lib/levels";
import { ApiError } from "../errors";
import type { SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";

export async function getThresholds(tx: SqlExecutor): Promise<LevelThreshold[]> {
  const rows = await tx.all<{ level: number; xp_required: number }>(
    "SELECT level, xp_required FROM level_thresholds ORDER BY level ASC",
  );
  if (!rows.length) return generateLevelThresholds();
  return rows.map((r) => ({ level: Number(r.level), xpRequired: Number(r.xp_required) }));
}

/**
 * Replace the whole 1–100 table (admin only, inside a transaction) and
 * recalculate every profile's stored level so leaderboards stay consistent.
 * Returns the number of profiles whose level changed.
 */
export async function replaceThresholds(tx: SqlExecutor, rows: LevelThreshold[]): Promise<number> {
  const problem = validateThresholds(rows);
  if (problem) throw new ApiError(422, "INVALID_THRESHOLDS", problem);

  const sorted = [...rows].sort((a, b) => a.level - b.level);
  await tx.run("DELETE FROM level_thresholds");
  for (const row of sorted) {
    await tx.run("INSERT INTO level_thresholds (level, xp_required) VALUES (?, ?)", [row.level, row.xpRequired]);
  }

  const profiles = await tx.all<{ id: string; total_xp: number; level: number }>(
    "SELECT id, total_xp, level FROM profiles",
  );
  const now = nowIso();
  let changed = 0;
  for (const p of profiles) {
    const newLevel = levelForXp(Number(p.total_xp), sorted);
    if (newLevel !== Number(p.level)) {
      await tx.run("UPDATE profiles SET level = ?, updated_at = ? WHERE id = ?", [newLevel, now, p.id]);
      changed += 1;
    }
  }
  return changed;
}
