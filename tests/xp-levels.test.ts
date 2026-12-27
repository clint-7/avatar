import { describe, expect, it } from "vitest";
import {
  DEFAULT_XP_WEIGHTS,
  calculateXp,
  clampScore,
  dayKey,
  normalizeScores,
  sanitizeWeights,
  seasonKey,
  validateWeights,
  weekKey,
  weightedScore,
} from "@/lib/xp";
import {
  LEVEL_MILESTONES,
  MAX_LEVEL,
  SKILL_THRESHOLDS,
  generateLevelThresholds,
  levelForXp,
  levelProgress,
  levelTitle,
  milestoneDrift,
  skillLevelForXp,
  validateThresholds,
} from "@/lib/levels";

describe("XP scoring math", () => {
  it("default weights are 25 / 25 / 15 / 20 / 15 and sum to 100", () => {
    expect(DEFAULT_XP_WEIGHTS).toEqual({ difficulty: 25, impact: 25, consistency: 15, originality: 20, evidence_quality: 15 });
    expect(validateWeights(DEFAULT_XP_WEIGHTS)).toBeNull();
  });

  it("rejects weights that do not sum to 100 or fall outside 0–100", () => {
    expect(validateWeights({ ...DEFAULT_XP_WEIGHTS, difficulty: 30 })).toMatch(/sum to 100/);
    expect(validateWeights({ ...DEFAULT_XP_WEIGHTS, difficulty: -5, impact: 55 })).toMatch(/between 0 and 100/);
    expect(validateWeights({ ...DEFAULT_XP_WEIGHTS, impact: 120, difficulty: 0 })).toMatch(/between 0 and 100/);
    expect(sanitizeWeights({ difficulty: 99 })).toEqual(DEFAULT_XP_WEIGHTS);
  });

  it("computes the weighted score with the documented formula", () => {
    // 80*.25 + 70*.25 + 60*.15 + 65*.20 + 75*.15 = 20 + 17.5 + 9 + 13 + 11.25 = 70.75
    expect(weightedScore({ difficulty: 80, impact: 70, consistency: 60, originality: 65, evidence_quality: 75 })).toBe(70.75);
    expect(weightedScore({ difficulty: 100, impact: 100, consistency: 100, originality: 100, evidence_quality: 100 })).toBe(100);
    expect(weightedScore({ difficulty: 0, impact: 0, consistency: 0, originality: 0, evidence_quality: 0 })).toBe(0);
  });

  it("respects custom weights", () => {
    const weights = { difficulty: 100, impact: 0, consistency: 0, originality: 0, evidence_quality: 0 };
    expect(weightedScore({ difficulty: 73, impact: 10, consistency: 10, originality: 10, evidence_quality: 10 }, weights)).toBe(73);
  });

  it("clamps and normalizes scores to 0–100 with one decimal", () => {
    expect(clampScore(140)).toBe(100);
    expect(clampScore(-3)).toBe(0);
    expect(clampScore(55.56)).toBe(55.6);
    expect(clampScore(Number.NaN)).toBe(0);
    expect(normalizeScores({ difficulty: 200, impact: -10 })).toEqual({
      difficulty: 100,
      impact: 0,
      consistency: 0,
      originality: 0,
      evidence_quality: 0,
    });
  });

  it("XP = base XP × score / 100, rounded to the nearest whole XP", () => {
    expect(calculateXp(1000, 70.75)).toBe(708); // 707.5 → 708
    expect(calculateXp(500, 80)).toBe(400);
    expect(calculateXp(150, 100)).toBe(150);
    expect(calculateXp(150, 0)).toBe(0);
    expect(calculateXp(1000, 150)).toBe(1000); // score clamped to 100
    expect(calculateXp(-50, 80)).toBe(0);
    expect(calculateXp(Number.NaN, 80)).toBe(0);
  });

  it("derives UTC season, day and ISO week keys", () => {
    expect(seasonKey(new Date("2026-01-15T12:00:00Z"))).toBe("2026-Q1");
    expect(seasonKey(new Date("2026-12-31T23:59:59Z"))).toBe("2026-Q4");
    expect(dayKey(new Date("2026-03-09T08:30:00Z"))).toBe("2026-03-09");
    expect(weekKey(new Date("2026-01-01T00:00:00Z"))).toBe("2026-W01");
    expect(weekKey(new Date("2026-12-31T00:00:00Z"))).toBe("2026-W53");
  });
});

describe("Level curve", () => {
  const thresholds = generateLevelThresholds();

  it("generates exactly 100 strictly increasing thresholds starting at 0", () => {
    expect(thresholds).toHaveLength(MAX_LEVEL);
    expect(validateThresholds(thresholds)).toBeNull();
    expect(thresholds[0]).toEqual({ level: 1, xpRequired: 0 });
    for (let i = 1; i < thresholds.length; i++) {
      expect(thresholds[i].level).toBe(i + 1);
      expect(thresholds[i].xpRequired).toBeGreaterThan(thresholds[i - 1].xpRequired);
    }
  });

  it("hits every published anchor milestone exactly", () => {
    for (const [level, xp] of LEVEL_MILESTONES) {
      expect(thresholds[level - 1].xpRequired).toBe(xp);
    }
    expect(milestoneDrift(thresholds)).toEqual([]);
  });

  it("maps XP to the highest reached level at boundaries", () => {
    expect(levelForXp(0, thresholds)).toBe(1);
    expect(levelForXp(99, thresholds)).toBe(1);
    expect(levelForXp(100, thresholds)).toBe(2);
    expect(levelForXp(249, thresholds)).toBe(2);
    expect(levelForXp(250, thresholds)).toBe(3);
    expect(levelForXp(750, thresholds)).toBe(5);
    expect(levelForXp(3000, thresholds)).toBe(10);
    expect(levelForXp(12000, thresholds)).toBe(20);
    expect(levelForXp(30000, thresholds)).toBe(30);
    expect(levelForXp(100000, thresholds)).toBe(50);
    expect(250000).toBe(thresholds[74].xpRequired);
    expect(levelForXp(250000, thresholds)).toBe(75);
    expect(levelForXp(499999, thresholds)).toBe(99);
    expect(levelForXp(500000, thresholds)).toBe(100);
    expect(levelForXp(9_999_999, thresholds)).toBe(100);
  });

  it("reports progress toward the next level", () => {
    const p = levelProgress(150, thresholds);
    expect(p.level).toBe(2);
    expect(p.currentThreshold).toBe(100);
    expect(p.nextThreshold).toBe(250);
    expect(p.nextLevel).toBe(3);
    expect(p.xpIntoLevel).toBe(50);
    expect(p.xpNeeded).toBe(100);
    expect(p.xpForNextLevel).toBe(150);
    expect(p.percent).toBeCloseTo(33.3, 1);
    expect(p.isMax).toBe(false);

    const max = levelProgress(600000, thresholds);
    expect(max.level).toBe(100);
    expect(max.isMax).toBe(true);
    expect(max.percent).toBe(100);
    expect(max.nextThreshold).toBeNull();
  });

  it("validates administrator-supplied threshold tables", () => {
    expect(validateThresholds(thresholds.slice(0, 99))).toMatch(/Expected exactly 100/);
    const notStartingAtZero = thresholds.map((t, i) => (i === 0 ? { ...t, xpRequired: 5 } : t));
    expect(validateThresholds(notStartingAtZero)).toMatch(/Level 1 must start at 0/);
    const flat = thresholds.map((t, i) => (i === 5 ? { ...t, xpRequired: thresholds[4].xpRequired } : t));
    expect(validateThresholds(flat)).toMatch(/strictly increasing/);
    const negative = thresholds.map((t, i) => (i === 2 ? { ...t, xpRequired: -1 } : t));
    expect(validateThresholds(negative)).not.toBeNull();
    const gap = thresholds.map((t, i) => (i === 10 ? { ...t, level: 12 } : t));
    expect(validateThresholds(gap)).toMatch(/without gaps/);
  });

  it("detects drift when anchor milestones are moved", () => {
    const moved = thresholds.map((t) => (t.level === 10 ? { ...t, xpRequired: t.xpRequired + 500 } : t));
    expect(milestoneDrift(moved)).toEqual([{ level: 10, expected: 3000, actual: 3500 }]);
  });

  it("keeps skill levels on a separate 1–20 curve", () => {
    expect(SKILL_THRESHOLDS).toHaveLength(20);
    expect(skillLevelForXp(0)).toBe(1);
    expect(skillLevelForXp(49)).toBe(1);
    expect(skillLevelForXp(50)).toBe(2);
    expect(skillLevelForXp(150)).toBe(3);
    expect(skillLevelForXp(500)).toBe(5);
    expect(skillLevelForXp(3000)).toBe(10);
    expect(skillLevelForXp(12000)).toBe(15);
    expect(skillLevelForXp(30000)).toBe(20);
    expect(skillLevelForXp(999999)).toBe(20);
  });

  it("assigns level titles at the documented thresholds", () => {
    expect(levelTitle(1)).toBe("Initiate");
    expect(levelTitle(3)).toBe("Builder");
    expect(levelTitle(10)).toBe("Pathfinder");
    expect(levelTitle(20)).toBe("Vanguard");
    expect(levelTitle(50)).toBe("Sovereign");
    expect(levelTitle(100)).toBe("Transcendent");
  });
});
