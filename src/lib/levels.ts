/**
 * Level & skill progression math. Pure functions — safe on client and server.
 *
 * Anchor milestones are fixed by product spec; intermediate levels are linearly
 * interpolated. Administrators can edit the stored thresholds (1–100) and the
 * server recalculates every profile level in the same transaction.
 */

export interface LevelThreshold {
  level: number;
  xpRequired: number;
}

/** [level, xpRequired] anchors from the product specification. */
export const LEVEL_MILESTONES: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [2, 100],
  [3, 250],
  [5, 750],
  [10, 3_000],
  [20, 12_000],
  [30, 30_000],
  [50, 100_000],
  [75, 250_000],
  [100, 500_000],
];

export const MAX_LEVEL = 100;

/** Linear interpolation between adjacent anchors. */
export function generateLevelThresholds(): LevelThreshold[] {
  const out: LevelThreshold[] = [];
  for (let i = 0; i < LEVEL_MILESTONES.length - 1; i++) {
    const [l1, x1] = LEVEL_MILESTONES[i];
    const [l2, x2] = LEVEL_MILESTONES[i + 1];
    for (let level = l1; level < l2; level++) {
      const xp = Math.round(x1 + ((x2 - x1) * (level - l1)) / (l2 - l1));
      out.push({ level, xpRequired: xp });
    }
  }
  const [lastLevel, lastXp] = LEVEL_MILESTONES[LEVEL_MILESTONES.length - 1];
  out.push({ level: lastLevel, xpRequired: lastXp });
  return out;
}

/** Highest level whose threshold has been reached. */
export function levelForXp(xp: number, thresholds: LevelThreshold[]): number {
  if (!thresholds.length) return 1;
  let level = thresholds[0].level;
  for (const t of thresholds) {
    if (xp >= t.xpRequired) level = t.level;
    else break;
  }
  return level;
}

export interface LevelProgress {
  level: number;
  xp: number;
  currentThreshold: number;
  nextThreshold: number | null;
  nextLevel: number | null;
  xpIntoLevel: number;
  xpNeeded: number;
  xpForNextLevel: number;
  percent: number;
  isMax: boolean;
}

export function levelProgress(xp: number, thresholds: LevelThreshold[]): LevelProgress {
  const sorted = [...thresholds].sort((a, b) => a.level - b.level);
  const safeXp = Math.max(0, Math.floor(xp));
  const level = levelForXp(safeXp, sorted);
  const idx = sorted.findIndex((t) => t.level === level);
  const current = sorted[idx] ?? { level: 1, xpRequired: 0 };
  const next = sorted[idx + 1] ?? null;
  if (!next) {
    return {
      level,
      xp: safeXp,
      currentThreshold: current.xpRequired,
      nextThreshold: null,
      nextLevel: null,
      xpIntoLevel: safeXp - current.xpRequired,
      xpNeeded: 0,
      xpForNextLevel: 0,
      percent: 100,
      isMax: true,
    };
  }
  const span = Math.max(1, next.xpRequired - current.xpRequired);
  const into = Math.max(0, safeXp - current.xpRequired);
  return {
    level,
    xp: safeXp,
    currentThreshold: current.xpRequired,
    nextThreshold: next.xpRequired,
    nextLevel: next.level,
    xpIntoLevel: into,
    xpNeeded: Math.max(0, next.xpRequired - safeXp),
    xpForNextLevel: span,
    percent: Math.min(100, Math.max(0, Math.round((into / span) * 1000) / 10)),
    isMax: false,
  };
}

/** Validate a full 1..100 threshold table supplied by an administrator. */
export function validateThresholds(rows: LevelThreshold[]): string | null {
  if (rows.length !== MAX_LEVEL) return `Expected exactly ${MAX_LEVEL} level thresholds (received ${rows.length}).`;
  const sorted = [...rows].sort((a, b) => a.level - b.level);
  let prevXp = -1;
  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i];
    if (row.level !== i + 1) return `Thresholds must cover levels 1–${MAX_LEVEL} without gaps.`;
    if (!Number.isInteger(row.xpRequired) || row.xpRequired < 0) return "XP thresholds must be non-negative whole numbers.";
    if (row.xpRequired <= prevXp) return "XP thresholds must be strictly increasing.";
    prevXp = row.xpRequired;
  }
  if (sorted[0].xpRequired !== 0) return "Level 1 must start at 0 XP.";
  return null;
}

/** A soft consistency check that warns when anchor milestones were moved. */
export function milestoneDrift(rows: LevelThreshold[]): { level: number; expected: number; actual: number }[] {
  const map = new Map(rows.map((r) => [r.level, r.xpRequired]));
  const drift: { level: number; expected: number; actual: number }[] = [];
  for (const [level, expected] of LEVEL_MILESTONES) {
    const actual = map.get(level);
    if (actual !== expected) drift.push({ level, expected, actual: actual ?? -1 });
  }
  return drift;
}

// ---------------------------------------------------------------------------
// Skill progression (separate curve, levels 1–20)
// ---------------------------------------------------------------------------

export const SKILL_MILESTONES: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [2, 50],
  [3, 150],
  [5, 500],
  [8, 1_500],
  [10, 3_000],
  [15, 12_000],
  [20, 30_000],
];

export const MAX_SKILL_LEVEL = 20;

export function generateSkillThresholds(): LevelThreshold[] {
  const out: LevelThreshold[] = [];
  for (let i = 0; i < SKILL_MILESTONES.length - 1; i++) {
    const [l1, x1] = SKILL_MILESTONES[i];
    const [l2, x2] = SKILL_MILESTONES[i + 1];
    for (let level = l1; level < l2; level++) {
      const xp = Math.round(x1 + ((x2 - x1) * (level - l1)) / (l2 - l1));
      out.push({ level, xpRequired: xp });
    }
  }
  const [lastLevel, lastXp] = SKILL_MILESTONES[SKILL_MILESTONES.length - 1];
  out.push({ level: lastLevel, xpRequired: lastXp });
  return out;
}

export const SKILL_THRESHOLDS: LevelThreshold[] = generateSkillThresholds();

export function skillLevelForXp(xp: number): number {
  return levelForXp(Math.max(0, xp), SKILL_THRESHOLDS);
}

export function skillProgress(xp: number): LevelProgress {
  return levelProgress(Math.max(0, xp), SKILL_THRESHOLDS);
}

export const LEVEL_TITLES: { minLevel: number; title: string }[] = [
  { minLevel: 1, title: "Initiate" },
  { minLevel: 3, title: "Builder" },
  { minLevel: 6, title: "Achiever" },
  { minLevel: 10, title: "Pathfinder" },
  { minLevel: 15, title: "Trailblazer" },
  { minLevel: 20, title: "Vanguard" },
  { minLevel: 30, title: "Luminary" },
  { minLevel: 50, title: "Sovereign" },
  { minLevel: 75, title: "Legend" },
  { minLevel: 100, title: "Transcendent" },
];

export function levelTitle(level: number): string {
  let title = LEVEL_TITLES[0].title;
  for (const t of LEVEL_TITLES) if (level >= t.minLevel) title = t.title;
  return title;
}
