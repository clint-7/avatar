import { randomUUID } from "node:crypto";
import type { LeaderboardEntry, LeaderboardResult } from "@/lib/types";
import { seasonKey } from "@/lib/xp";
import { getDb } from "../db";
import type { SqlExecutor, SqlParam } from "../db/types";
import { nowIso, parseJson } from "../db/types";
import { b, n, s, sn } from "../mappers";

export type LeaderboardScope = "global" | "country" | "region" | "category";
export type LeaderboardPeriod = "all" | "season" | "weekly" | "monthly" | "rising";
export type LeaderboardMetric = "verified" | "total";

export interface LeaderboardQuery {
  scope?: LeaderboardScope;
  scopeKey?: string | null;
  period?: LeaderboardPeriod;
  metric?: LeaderboardMetric;
  page?: number;
  pageSize?: number;
  season?: string | null;
}

const PERIOD_DAYS: Record<"weekly" | "monthly" | "rising", number> = {
  weekly: 7,
  monthly: 30,
  rising: 14,
};

function isPeriod(value: unknown): value is LeaderboardPeriod {
  return value === "all" || value === "season" || value === "weekly" || value === "monthly" || value === "rising";
}

export function normalizeLeaderboardQuery(raw: {
  scope?: string | null;
  scopeKey?: string | null;
  period?: string | null;
  metric?: string | null;
  page?: number | string | null;
  pageSize?: number | string | null;
  season?: string | null;
}): Required<Pick<LeaderboardQuery, "scope" | "period" | "metric" | "page" | "pageSize">> & { scopeKey: string | null; season: string | null } {
  const scope = raw.scope === "country" || raw.scope === "region" || raw.scope === "category" ? raw.scope : "global";
  return {
    scope,
    scopeKey: raw.scopeKey ? String(raw.scopeKey).trim() : null,
    period: isPeriod(raw.period) ? raw.period : "all",
    metric: raw.metric === "total" ? "total" : "verified",
    page: Math.max(1, Math.floor(Number(raw.page ?? 1)) || 1),
    pageSize: Math.min(100, Math.max(1, Math.floor(Number(raw.pageSize ?? 20)) || 20)),
    season: raw.season ? String(raw.season).trim() : null,
  };
}

interface BuiltQuery {
  join: string;
  where: string;
  params: SqlParam[];
}

function buildWindowedJoin(q: {
  period: LeaderboardPeriod;
  metric: LeaderboardMetric;
  scope: LeaderboardScope;
  scopeKey: string | null;
  season: string;
}): BuiltQuery {
  const conds: string[] = [];
  const params: SqlParam[] = [];
  let join = "";
  const category = q.scope === "category";

  if (category) {
    if (!q.scopeKey) return { join: "JOIN (SELECT NULL AS user_id, NULL AS xp) l ON 1 = 0", where: "1 = 1", params: [] };
    join = "JOIN achievements a ON a.id = l.source_id";
    conds.push("l.kind = 'achievement'", "l.verified = 1", "a.category_id = ?");
    params.push(q.scopeKey);
  } else if (q.metric === "verified") {
    conds.push("l.verified = 1");
  }

  if (q.period === "season") {
    conds.push("l.season = ?");
    params.push(q.season);
  } else if (q.period !== "all") {
    const days = PERIOD_DAYS[q.period as "weekly" | "monthly" | "rising"];
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    conds.push("l.created_at >= ?");
    params.push(since);
  }

  const whereParts: string[] = [];
  if (q.scope === "country") {
    if (!q.scopeKey) whereParts.push("1 = 0");
    else {
      whereParts.push("p.country_code = ?");
      params.push(q.scopeKey.toUpperCase());
    }
  } else if (q.scope === "region") {
    if (!q.scopeKey) whereParts.push("1 = 0");
    else {
      whereParts.push("p.region = ?");
      params.push(q.scopeKey);
    }
  }

  return {
    join: `JOIN (SELECT l.user_id AS user_id, CAST(SUM(l.amount) AS INTEGER) AS xp FROM xp_ledger l ${join} WHERE ${conds.join(" AND ")} GROUP BY l.user_id) l ON l.user_id = p.id`,
    where: whereParts.join(" AND "),
    params,
  };
}

/** Core leaderboard query. Verified XP is always the default metric; totals are opt-in. */
export async function getLeaderboard(query: LeaderboardQuery, exec?: SqlExecutor): Promise<LeaderboardResult> {
  const q = normalizeLeaderboardQuery(query);
  const db = exec ?? (await getDb());
  const season = q.season || seasonKey();
  const recentSince = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const metricExpr =
    "COALESCE((SELECT CAST(SUM(l2.amount) AS INTEGER) FROM xp_ledger l2 WHERE l2.user_id = p.id AND l2.verified = 1 AND l2.created_at >= ?), 0)";
  const achExpr = "COALESCE((SELECT CAST(COUNT(*) AS INTEGER) FROM achievements a2 WHERE a2.user_id = p.id AND a2.status = 'approved'), 0)";
  const offset = (q.page - 1) * q.pageSize;

  let rows: Record<string, unknown>[];
  let total: number;

  if (q.period === "all" && q.scope !== "category") {
    const metricCol = q.metric === "total" ? "p.total_xp" : "p.verified_xp";
    const where = ["p.is_public = 1", "p.is_suspended = 0", `${metricCol} > 0`];
    const params: SqlParam[] = [];
    if (q.scope === "country") {
      if (!q.scopeKey) return { entries: [], total: 0, page: q.page, pageSize: q.pageSize };
      where.push("p.country_code = ?");
      params.push(q.scopeKey.toUpperCase());
    } else if (q.scope === "region") {
      if (!q.scopeKey) return { entries: [], total: 0, page: q.page, pageSize: q.pageSize };
      where.push("p.region = ?");
      params.push(q.scopeKey);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const countRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles p ${whereSql}`, params);
    total = Number(countRow?.c ?? 0);
    rows = await db.all(
      `SELECT p.id, p.username, p.display_name, p.avatar_url, p.level, p.country_code, p.region, p.is_demo, p.verified_xp, p.total_xp,
              ${metricCol} AS metric_xp, ${metricExpr} AS recent_xp, ${achExpr} AS achievements_count
       FROM profiles p ${whereSql}
       ORDER BY metric_xp DESC, p.verified_xp DESC, p.level DESC, p.created_at ASC
       LIMIT ? OFFSET ?`,
      [recentSince, ...params, q.pageSize, offset],
    );
  } else {
    const built = buildWindowedJoin({ period: q.period, metric: q.metric, scope: q.scope, scopeKey: q.scopeKey, season });
    const where = ["p.is_public = 1", "p.is_suspended = 0", "l.xp > 0"];
    if (built.where && built.where !== "1 = 1") where.push(built.where);
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const countRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles p ${built.join} ${whereSql}`, built.params);
    total = Number(countRow?.c ?? 0);
    rows = await db.all(
      `SELECT p.id, p.username, p.display_name, p.avatar_url, p.level, p.country_code, p.region, p.is_demo, p.verified_xp, p.total_xp,
              l.xp AS metric_xp, ${metricExpr} AS recent_xp, ${achExpr} AS achievements_count
       FROM profiles p ${built.join} ${whereSql}
       ORDER BY metric_xp DESC, p.verified_xp DESC, p.level DESC, p.created_at ASC
       LIMIT ? OFFSET ?`,
      [recentSince, ...built.params, q.pageSize, offset],
    );
  }

  const entries: LeaderboardEntry[] = rows.map((r, i) => ({
    rank: offset + i + 1,
    userId: s(r, "id"),
    username: s(r, "username"),
    displayName: s(r, "display_name"),
    avatarUrl: s(r, "avatar_url"),
    level: n(r, "level"),
    countryCode: sn(r, "country_code"),
    region: sn(r, "region"),
    isDemo: b(r, "is_demo"),
    verifiedXp: n(r, "verified_xp"),
    totalXp: n(r, "total_xp"),
    metricXp: n(r, "metric_xp"),
    recentXp: n(r, "recent_xp"),
    achievements: n(r, "achievements_count"),
  }));
  return { entries, total, page: q.page, pageSize: q.pageSize };
}

export interface RankInfo {
  rank: number | null;
  totalRanked: number;
}

export interface UserRankSummary {
  globalVerified: RankInfo;
  globalTotal: RankInfo;
  countryVerified: RankInfo | null;
  regionVerified: RankInfo | null;
}

async function rankFor(
  db: SqlExecutor,
  column: "verified_xp" | "total_xp",
  value: number,
  extraWhere = "",
  extraParams: SqlParam[] = [],
): Promise<RankInfo> {
  const scope = `p.is_public = 1 AND p.is_suspended = 0 ${extraWhere}`;
  const ranked = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles p WHERE ${scope} AND p.${column} > 0`, extraParams);
  if (value <= 0) return { rank: null, totalRanked: Number(ranked?.c ?? 0) };
  const ahead = await db.get<{ c: number }>(
    `SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles p WHERE ${scope} AND p.${column} > ?`,
    [...extraParams, value],
  );
  return { rank: Number(ahead?.c ?? 0) + 1, totalRanked: Number(ranked?.c ?? 0) };
}

export async function getUserRankSummary(userId: string): Promise<UserRankSummary | null> {
  const db = await getDb();
  const row = await db.get<{
    verified_xp: number;
    total_xp: number;
    country_code: string | null;
    region: string | null;
    is_public: number;
    is_suspended: number;
  }>("SELECT verified_xp, total_xp, country_code, region, is_public, is_suspended FROM profiles WHERE id = ?", [userId]);
  if (!row) return null;
  // Members who are not on the public boards (private or suspended profiles)
  // never receive a rank — a rank they do not visibly hold would be misleading.
  const ranked = b(row, "is_public") && !b(row, "is_suspended");
  const verified = ranked ? Number(row.verified_xp ?? 0) : 0;
  const total = ranked ? Number(row.total_xp ?? 0) : 0;
  return {
    globalVerified: await rankFor(db, "verified_xp", verified),
    globalTotal: await rankFor(db, "total_xp", total),
    countryVerified: row.country_code ? await rankFor(db, "verified_xp", verified, "AND p.country_code = ?", [row.country_code]) : null,
    regionVerified: row.region ? await rankFor(db, "verified_xp", verified, "AND p.region = ?", [row.region]) : null,
  };
}

export interface RankNeighbor {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  verifiedXp: number;
  /** Verified XP the member needs to draw level with the person directly above them. */
  gap: number;
}

/**
 * The public member immediately above `userId` on the global verified board,
 * used to show "X XP behind @someone" on the dashboard. Null when the member is
 * unranked, first, or has no verified XP yet.
 */
export async function getRankNeighbor(userId: string): Promise<RankNeighbor | null> {
  const db = await getDb();
  const me = await db.get("SELECT verified_xp, is_public, is_suspended FROM profiles WHERE id = ?", [userId]);
  if (!me || !b(me, "is_public") || b(me, "is_suspended")) return null;
  const myXp = Number(me.verified_xp ?? 0);
  if (myXp <= 0) return null;
  const row = await db.get(
    `SELECT id, username, display_name, avatar_url, verified_xp FROM profiles p
     WHERE p.is_public = 1 AND p.is_suspended = 0 AND p.verified_xp > ?
     ORDER BY p.verified_xp ASC, p.created_at DESC LIMIT 1`,
    [myXp],
  );
  if (!row) return null;
  const xp = n(row, "verified_xp");
  return {
    userId: s(row, "id"),
    username: s(row, "username"),
    displayName: s(row, "display_name"),
    avatarUrl: s(row, "avatar_url"),
    verifiedXp: xp,
    gap: Math.max(1, xp - myXp),
  };
}

export interface SkillBoardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  countryCode: string | null;
  isDemo: boolean;
  verifiedXp: number;
  skillId: string;
  skillName: string;
  skillColor: string;
  skillXp: number;
  skillsStarted: number;
}

export interface SkillLeaderboardResult {
  entries: SkillBoardEntry[];
  total: number;
  skills: { id: string; name: string; color: string }[];
}

/**
 * Ranks members by verified skill XP — either their single strongest skill
 * (default) or one specific skill. Only approved-achievement XP reaches
 * `user_skills`, so this board is verified by construction. Public, active
 * profiles only.
 */
export async function getSkillLeaderboard(options: { skillId?: string | null; limit?: number } = {}): Promise<SkillLeaderboardResult> {
  const db = await getDb();
  const skillId = options.skillId ? String(options.skillId) : null;
  const limit = Math.min(50, Math.max(1, Math.floor(options.limit ?? 10)));

  const inner = `SELECT us.user_id, us.skill_id, us.xp AS skill_xp,
      (SELECT CAST(COUNT(*) AS INTEGER) FROM user_skills us2 WHERE us2.user_id = us.user_id AND us2.xp > 0) AS skills_started
    FROM user_skills us
    WHERE us.xp > 0 AND (? IS NULL OR us.skill_id = ?)`;

  const ranked = `SELECT * FROM (
      SELECT p.id, p.username, p.display_name, p.avatar_url, p.level, p.country_code, p.is_demo, p.verified_xp,
             s.id AS skill_id, s.name AS skill_name, s.color AS skill_color,
             u.skill_xp, u.skills_started,
             ROW_NUMBER() OVER (PARTITION BY u.user_id ORDER BY u.skill_xp DESC, s.sort_order ASC) AS rn
      FROM (${inner}) u
      JOIN profiles p ON p.id = u.user_id
      JOIN skills s ON s.id = u.skill_id AND s.active = 1
      WHERE p.is_public = 1 AND p.is_suspended = 0
    ) r WHERE r.rn = 1`;

  const rows = await db.all(
    `SELECT * FROM (${ranked}) top ORDER BY top.skill_xp DESC, top.verified_xp DESC, top.level DESC LIMIT ?`,
    [skillId, skillId, limit],
  );
  const countRow = await db.get<{ c: number }>(`SELECT CAST(COUNT(*) AS INTEGER) AS c FROM (${ranked}) c`, [skillId, skillId]);
  const skillRows = await db.all<{ id: string; name: string; color: string }>(
    "SELECT id, name, color FROM skills WHERE active = 1 ORDER BY sort_order ASC, name ASC",
  );

  const entries: SkillBoardEntry[] = rows.map((r, i) => ({
    rank: i + 1,
    userId: s(r, "id"),
    username: s(r, "username"),
    displayName: s(r, "display_name"),
    avatarUrl: s(r, "avatar_url"),
    level: n(r, "level"),
    countryCode: sn(r, "country_code"),
    isDemo: b(r, "is_demo"),
    verifiedXp: n(r, "verified_xp"),
    skillId: s(r, "skill_id"),
    skillName: s(r, "skill_name"),
    skillColor: s(r, "skill_color"),
    skillXp: n(r, "skill_xp"),
    skillsStarted: n(r, "skills_started"),
  }));
  return { entries, total: Number(countRow?.c ?? 0), skills: skillRows };
}

/** Distinct countries/regions that currently have ranked members. */
export async function listLeaderboardCountries(): Promise<{ countryCode: string; members: number }[]> {
  const db = await getDb();
  const rows = await db.all<{ country_code: string; c: number }>(
    `SELECT country_code, CAST(COUNT(*) AS INTEGER) AS c FROM profiles
     WHERE is_public = 1 AND is_suspended = 0 AND country_code IS NOT NULL AND verified_xp > 0
     GROUP BY country_code ORDER BY c DESC, country_code ASC`,
  );
  return rows.map((r) => ({ countryCode: String(r.country_code), members: Number(r.c ?? 0) }));
}

export async function listLeaderboardRegions(): Promise<{ region: string; members: number }[]> {
  const db = await getDb();
  const rows = await db.all<{ region: string; c: number }>(
    `SELECT region, CAST(COUNT(*) AS INTEGER) AS c FROM profiles
     WHERE is_public = 1 AND is_suspended = 0 AND region IS NOT NULL AND region <> '' AND verified_xp > 0
     GROUP BY region ORDER BY c DESC, region ASC`,
  );
  return rows.map((r) => ({ region: String(r.region), members: Number(r.c ?? 0) }));
}

// ---------------------------------------------------------------------------
// Snapshots (cron / admin)
// ---------------------------------------------------------------------------

export interface SnapshotRecord {
  id: string;
  scope: string;
  scopeKey: string;
  period: string;
  metric: string;
  entries: LeaderboardEntry[];
  generatedAt: string;
}

export async function saveLeaderboardSnapshot(
  tx: SqlExecutor,
  input: { scope: string; scopeKey: string; period: string; metric: string; entries: LeaderboardEntry[]; createdBy?: string | null; at?: string },
): Promise<string> {
  const id = randomUUID();
  await tx.run(
    `INSERT INTO leaderboard_snapshots (id, scope, scope_key, period, metric, entries, generated_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.scope, input.scopeKey, input.period, input.metric, JSON.stringify(input.entries), input.at ?? nowIso(), input.createdBy ?? null],
  );
  return id;
}

export async function listLeaderboardSnapshots(limit = 30): Promise<SnapshotRecord[]> {
  const db = await getDb();
  const rows = await db.all("SELECT * FROM leaderboard_snapshots ORDER BY generated_at DESC LIMIT ?", [Math.min(100, Math.max(1, limit))]);
  return rows.map((r) => ({
    id: s(r, "id"),
    scope: s(r, "scope"),
    scopeKey: s(r, "scope_key"),
    period: s(r, "period"),
    metric: s(r, "metric"),
    entries: parseJson<LeaderboardEntry[]>(r.entries, []),
    generatedAt: s(r, "generated_at"),
  }));
}

/** Generates the periodic snapshot set (top 50 for global + category boards). */
export async function generateLeaderboardSnapshots(createdBy: string | null): Promise<number> {
  const db = await getDb();
  const now = nowIso();
  const season = seasonKey();
  const globalPeriods: LeaderboardPeriod[] = ["weekly", "monthly", "rising", "season"];
  const jobs: { scope: LeaderboardScope; scopeKey: string; period: LeaderboardPeriod; metric: LeaderboardMetric }[] = [];
  for (const period of globalPeriods) jobs.push({ scope: "global", scopeKey: "global", period, metric: "verified" });
  const categories = await db.all<{ id: string }>("SELECT id FROM categories WHERE active = 1");
  for (const c of categories) jobs.push({ scope: "category", scopeKey: String(c.id), period: "all", metric: "verified" });

  let count = 0;
  for (const job of jobs) {
    const result = await getLeaderboard({ ...job, page: 1, pageSize: 50, season });
    await db.transaction(async (tx) => {
      await saveLeaderboardSnapshot(tx, {
        scope: job.scope,
        scopeKey: job.scopeKey,
        period: job.period,
        metric: job.metric,
        entries: result.entries,
        createdBy,
        at: now,
      });
    });
    count += 1;
  }
  return count;
}
