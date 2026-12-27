import type { PlatformSettings } from "@/lib/types";
import { sanitizeWeights, type XpWeights } from "@/lib/xp";
import { seasonKey } from "@/lib/xp";
import type { SqlExecutor } from "../db/types";
import { parseJson } from "../db/types";
import { nowIso } from "../db/types";

export async function getPlatformSettings(tx: SqlExecutor): Promise<PlatformSettings> {
  const rows = await tx.all<{ key: string; value: string }>(
    "SELECT key, value FROM platform_settings WHERE key IN ('xp_weights','season_override')",
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const xpWeights = sanitizeWeights(parseJson<Partial<XpWeights>>(map.get("xp_weights"), {}));
  const override = (map.get("season_override") ?? "").trim();
  return { xpWeights, seasonOverride: override || null };
}

/** Current season key; an administrator can pin an override to force a season boundary. */
export function seasonFor(settings: PlatformSettings, date: Date = new Date()): string {
  return settings.seasonOverride ?? seasonKey(date);
}

export async function saveSetting(tx: SqlExecutor, key: string, value: string, actorId: string | null): Promise<void> {
  const now = nowIso();
  await tx.run(
    `INSERT INTO platform_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    [key, value, now, actorId],
  );
}
