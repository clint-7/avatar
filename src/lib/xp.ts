/**
 * XP engine — pure math shared by server, tests and UI previews.
 *
 * Score = (Difficulty × wD) + (Impact × wI) + (Consistency × wC) + (Originality × wO) + (Evidence × wE)
 * XP    = Category Base XP × Score / 100
 *
 * The default weights are 25 / 25 / 15 / 20 / 15 (percent). Administrators may
 * change them; they must always sum to 100.
 */

export interface XpWeights {
  difficulty: number;
  impact: number;
  consistency: number;
  originality: number;
  evidence_quality: number;
}

export type ScoreDimension = keyof XpWeights;

export interface AssessmentScores {
  difficulty: number;
  impact: number;
  consistency: number;
  originality: number;
  evidence_quality: number;
}

export const SCORE_DIMENSIONS: { key: ScoreDimension; label: string; blurb: string }[] = [
  { key: "difficulty", label: "Difficulty", blurb: "How demanding was this to achieve?" },
  { key: "impact", label: "Impact", blurb: "What measurable difference did it create?" },
  { key: "consistency", label: "Consistency", blurb: "How sustained was the effort and follow-through?" },
  { key: "originality", label: "Originality", blurb: "How distinctive was the approach and personal contribution?" },
  { key: "evidence_quality", label: "Evidence quality", blurb: "How strong, specific and verifiable is the supporting evidence?" },
];

export const DEFAULT_XP_WEIGHTS: XpWeights = {
  difficulty: 25,
  impact: 25,
  consistency: 15,
  originality: 20,
  evidence_quality: 15,
};

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}

export function normalizeScores(scores: Partial<AssessmentScores>): AssessmentScores {
  return {
    difficulty: clampScore(Number(scores.difficulty ?? 0)),
    impact: clampScore(Number(scores.impact ?? 0)),
    consistency: clampScore(Number(scores.consistency ?? 0)),
    originality: clampScore(Number(scores.originality ?? 0)),
    evidence_quality: clampScore(Number(scores.evidence_quality ?? 0)),
  };
}

/** Returns an error message when weights are invalid, otherwise null. */
export function validateWeights(weights: XpWeights): string | null {
  const keys = Object.keys(DEFAULT_XP_WEIGHTS) as ScoreDimension[];
  let total = 0;
  for (const key of keys) {
    const v = weights[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100) {
      return `Weight for ${key} must be between 0 and 100.`;
    }
    total += v;
  }
  if (Math.abs(total - 100) > 0.001) return `Weights must sum to 100 (currently ${total}).`;
  return null;
}

export function sanitizeWeights(input: Partial<XpWeights> | null | undefined): XpWeights {
  const merged: XpWeights = { ...DEFAULT_XP_WEIGHTS, ...(input ?? {}) };
  return validateWeights(merged) ? { ...DEFAULT_XP_WEIGHTS } : merged;
}

/**
 * Weighted assessment score on a 0–100 scale (rounded to 2 decimals).
 * Weights are stored as percentages that sum to 100.
 */
export function weightedScore(scores: AssessmentScores, weights: XpWeights = DEFAULT_XP_WEIGHTS): number {
  const s = normalizeScores(scores);
  const keys = SCORE_DIMENSIONS.map((d) => d.key);
  const total = keys.reduce((sum, key) => sum + s[key] * (weights[key] / 100), 0);
  return Math.round(total * 100) / 100;
}

/** XP = Base XP × Score / 100, rounded to the nearest whole XP. */
export function calculateXp(baseXp: number, score: number): number {
  if (!Number.isFinite(baseXp) || !Number.isFinite(score)) return 0;
  const safeBase = Math.max(0, Math.round(baseXp));
  const safeScore = Math.min(100, Math.max(0, score));
  return Math.round((safeBase * safeScore) / 100);
}

/** Seasons are calendar quarters in UTC, e.g. "2026-Q4". */
export function seasonKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const quarter = Math.floor(date.getUTCMonth() / 3) + 1;
  return `${year}-Q${quarter}`;
}

/** UTC day key: YYYY-MM-DD */
export function dayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** ISO week key (UTC): YYYY-Www */
export function weekKey(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
