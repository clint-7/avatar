"use client";

import { useMemo, useState } from "react";
import { Calculator, ShieldCheck } from "lucide-react";
import type { XpWeights } from "@/lib/xp";
import { SCORE_DIMENSIONS, calculateXp, weightedScore } from "@/lib/xp";
import type { LevelThreshold } from "@/lib/levels";
import { levelForXp, levelProgress, levelTitle } from "@/lib/levels";
import { formatNumber } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";

export interface CalculatorType {
  id: string;
  name: string;
  baseXp: number;
  categoryName: string;
  categoryColor: string;
}

const SHORT: Record<string, string> = {
  difficulty: "Diff",
  impact: "Impact",
  consistency: "Consist",
  originality: "Origin",
  evidence_quality: "Evidence",
};

const PRESETS: { label: string; score: number }[] = [
  { label: "Typical", score: 55 },
  { label: "Strong", score: 75 },
  { label: "Exceptional", score: 92 },
];

export function XpCalculator({
  types,
  weights,
  thresholds,
}: {
  types: CalculatorType[];
  weights: XpWeights;
  thresholds: LevelThreshold[];
}) {
  const maxBase = useMemo(() => Math.max(1, ...types.map((t) => t.baseXp)), [types]);
  const [typeId, setTypeId] = useState(() => {
    const sorted = [...types].sort((a, b) => b.baseXp - a.baseXp);
    return sorted[0]?.id ?? "";
  });
  const [scores, setScores] = useState<Record<string, number>>(() => ({
    difficulty: 60,
    impact: 60,
    consistency: 60,
    originality: 60,
    evidence_quality: 60,
  }));

  const selected = types.find((t) => t.id === typeId) ?? types[0] ?? null;
  const baseXp = selected?.baseXp ?? 0;
  const fullScores = {
    difficulty: scores.difficulty,
    impact: scores.impact,
    consistency: scores.consistency,
    originality: scores.originality,
    evidence_quality: scores.evidence_quality,
  };
  const score = weightedScore(fullScores, weights);
  const xp = calculateXp(baseXp, score);
  const level = levelForXp(xp, thresholds);
  const progress = levelProgress(xp, thresholds);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          <Calculator className="size-4" /> Interactive XP calculator
        </div>
        <h3 className="mt-2 font-display text-xl font-bold tracking-tight">What could an achievement be worth?</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Pick a real achievement type from AVATAR&apos;s taxonomy and move the five scoring sliders. The math below is exactly what reviewers and the XP engine use.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label htmlFor="calc-type" className="mb-1.5 block text-xs font-semibold text-muted">
              Achievement type
            </label>
            <select
              id="calc-type"
              value={typeId}
              onChange={(e) => setTypeId(e.target.value)}
              className="h-11 w-full cursor-pointer rounded-xl border border-border bg-background-soft px-3 text-sm font-medium focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            >
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.categoryName} · {t.name} ({formatNumber(t.baseXp)} base XP)
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() =>
                  setScores({ difficulty: p.score, impact: p.score, consistency: p.score, originality: p.score, evidence_quality: p.score })
                }
                className="cursor-pointer rounded-lg border border-border bg-elevated px-2.5 py-1.5 text-[11px] font-semibold text-muted transition-colors hover:border-line-strong hover:text-foreground"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {SCORE_DIMENSIONS.map((dim) => (
            <div key={dim.key}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">
                  {dim.label} <span className="ml-1 text-[11px] font-medium text-faint">{weights[dim.key]}% weight</span>
                </span>
                <span className="font-display text-lg font-bold tabular-nums">{Math.round(scores[dim.key])}</span>
              </div>
              <Slider
                value={scores[dim.key]}
                onValueChange={(v) => setScores((s) => ({ ...s, [dim.key]: v }))}
                ariaLabel={`${dim.label} score`}
              />
              <p className="text-[11px] leading-snug text-faint">{dim.blurb}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative flex flex-col overflow-hidden rounded-2xl bg-[#0d0b1a] p-6 text-white shadow-[0_30px_60px_-30px_rgba(76,29,149,0.7)]">
        <div className="pointer-events-none absolute -right-16 -top-16 size-52 rounded-full bg-[#7c3aed]/45 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 size-52 rounded-full bg-[#0891b2]/30 blur-3xl" />
        <div className="relative flex flex-1 flex-col">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">If a reviewer approved it</p>
          <div className="mt-2 flex items-center gap-2 text-xs text-white/70">
            {selected ? (
              <>
                <span className="inline-block size-2 rounded-full" style={{ backgroundColor: selected.categoryColor }} />
                {selected.categoryName} · {selected.name}
              </>
            ) : (
              "Select a type"
            )}
          </div>

          <div className="mt-5">
            <p className="font-display text-5xl font-bold tracking-tight tabular-nums">+{formatNumber(xp)}</p>
            <p className="mt-1 text-sm font-semibold text-white/80">verified XP</p>
            <p className="mt-1 text-xs leading-relaxed text-white/55">
              {formatNumber(baseXp)} base XP × {score.toFixed(1)} weighted score ÷ 100
            </p>
          </div>

          <div className="mt-6 grid grid-cols-5 gap-1.5">
            {SCORE_DIMENSIONS.map((dim) => (
              <div key={dim.key} className="rounded-lg bg-white/[0.06] px-1.5 py-2 text-center">
                <p className="text-[9px] font-bold uppercase tracking-wider text-white/45">{SHORT[dim.key] ?? dim.label.slice(0, 4)}</p>
                <p className="mt-0.5 font-display text-sm font-bold tabular-nums">{Math.round(scores[dim.key])}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.05] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/80">
                Starting from zero, that reaches <span className="text-[#c4b5fd]">Level {level}</span>
              </span>
              <span className="text-xs font-bold text-white/60">{levelTitle(level)}</span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee]" style={{ width: `${progress.percent}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-white/50">
              {progress.isMax ? "Top of the ladder." : `${formatNumber(progress.xpNeeded)} more XP to Level ${progress.nextLevel} (requires ${formatNumber(progress.nextThreshold ?? 0)} total).`}
            </p>
          </div>

          <div className="mt-auto flex items-start gap-2 pt-5 text-[11px] leading-relaxed text-white/50">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[#c4b5fd]" />
            <span>
              An illustration, not a promise. Only a human reviewer decides the final scores, and XP is created only on approval. Base XP is capped at{" "}
              {formatNumber(maxBase)} in the current taxonomy; admins can configure types, weights and all 100 level thresholds.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
