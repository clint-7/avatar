"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, CheckCircle2, Loader2, RotateCcw, Save, Scale, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { AssessmentScores, XpWeights } from "@/lib/xp";
import { DEFAULT_XP_WEIGHTS, SCORE_DIMENSIONS, calculateXp, validateWeights, weightedScore } from "@/lib/xp";
import { LEVEL_MILESTONES, MAX_LEVEL, generateLevelThresholds, milestoneDrift, validateThresholds, type LevelThreshold } from "@/lib/levels";
import { apiRequest, ApiClientError, errorMessage } from "@/lib/client";
import { cn, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";

export function EconomyForm({
  initialWeights,
  initialThresholds,
  savedWeightsAt,
}: {
  initialWeights: XpWeights;
  initialThresholds: LevelThreshold[];
  savedWeightsAt: string | null;
}) {
  const router = useRouter();

  // ---- Weights ------------------------------------------------------------
  const [weights, setWeights] = useState<XpWeights>(initialWeights);
  const [savingWeights, setSavingWeights] = useState(false);
  const [weightsError, setWeightsError] = useState<string | null>(null);
  const weightsProblem = validateWeights(weights);
  const weightsTotal = SCORE_DIMENSIONS.reduce((sum, d) => sum + (Number.isFinite(weights[d.key]) ? weights[d.key] : 0), 0);
  const weightsDirty = SCORE_DIMENSIONS.some((d) => weights[d.key] !== initialWeights[d.key]);

  const [demoScores, setDemoScores] = useState<AssessmentScores>({ difficulty: 80, impact: 70, consistency: 60, originality: 65, evidence_quality: 75 });
  const demoWeighted = weightedScore(demoScores, weights);
  const demoXp = calculateXp(1000, demoWeighted);

  async function saveWeights() {
    if (savingWeights) return;
    setWeightsError(null);
    if (weightsProblem) {
      setWeightsError(weightsProblem);
      return;
    }
    setSavingWeights(true);
    try {
      const result = await apiRequest<{ xpWeights: XpWeights }>("/api/admin/xp/config", { method: "PUT", body: { xpWeights: weights } });
      setWeights(result.xpWeights);
      toast.success("Scoring weights updated", { description: "New reviews and AI pre-assessments use these weights immediately. Existing ledger entries are untouched." });
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) setWeightsError(Object.values(error.fieldErrors)[0]?.[0] ?? error.message);
      else setWeightsError(errorMessage(error));
    } finally {
      setSavingWeights(false);
    }
  }

  // ---- Thresholds ---------------------------------------------------------
  const [thresholds, setThresholds] = useState<LevelThreshold[]>(() => [...initialThresholds].sort((a, b) => a.level - b.level));
  const [savingLevels, setSavingLevels] = useState(false);
  const [levelsError, setLevelsError] = useState<string | null>(null);
  const levelsProblem = validateThresholds(thresholds);
  const levelsDirty = thresholds.some((t, i) => t.xpRequired !== initialThresholds[i]?.xpRequired);
  const drift = useMemo(() => milestoneDrift(thresholds), [thresholds]);
  const defaults = useMemo(() => generateLevelThresholds(), []);

  function setThreshold(level: number, value: number) {
    setThresholds((rows) => rows.map((r) => (r.level === level ? { ...r, xpRequired: Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0 } : r)));
    setLevelsError(null);
  }

  async function saveLevels() {
    if (savingLevels) return;
    setLevelsError(null);
    if (levelsProblem) {
      setLevelsError(levelsProblem);
      return;
    }
    setSavingLevels(true);
    try {
      const result = await apiRequest<{ changedProfiles: number }>("/api/admin/levels", { method: "PUT", body: { thresholds } });
      toast.success("Level thresholds saved", {
        description:
          result.changedProfiles > 0
            ? `${result.changedProfiles} member level${result.changedProfiles === 1 ? "" : "s"} recalculated from existing XP in the same transaction.`
            : "No member levels needed recalculating.",
      });
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) setLevelsError(Object.values(error.fieldErrors)[0]?.[0] ?? error.message);
      else setLevelsError(errorMessage(error));
    } finally {
      setSavingLevels(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Weights */}
      <section className="card-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Scale className="size-4 text-[#c4b5fd]" /> Scoring weights
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              A reviewer&apos;s five dimension scores (0–100 each) are blended with these weights to produce the weighted score. Weights must total exactly 100%.
              {savedWeightsAt ? ` Last changed ${savedWeightsAt}.` : ""}
            </p>
          </div>
          <div
            className={cn(
              "rounded-xl border px-3.5 py-2 text-right text-xs font-semibold tabular-nums",
              Math.abs(weightsTotal - 100) < 0.001 ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger",
            )}
          >
            <span className="block text-[10px] font-bold uppercase tracking-wider opacity-80">Total</span>
            {weightsTotal.toFixed(weightsTotal % 1 === 0 ? 0 : 1)}%
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex flex-col gap-4">
            {SCORE_DIMENSIONS.map((dim) => (
              <div key={dim.key} className="grid gap-2 sm:grid-cols-[minmax(0,170px)_minmax(0,1fr)_86px] sm:items-center">
                <div>
                  <p className="text-sm font-semibold">{dim.label}</p>
                  <p className="text-[11px] leading-snug text-faint">{dim.blurb}</p>
                </div>
                <Slider
                  value={Math.min(100, Math.max(0, weights[dim.key]))}
                  onValueChange={(v) => setWeights((w) => ({ ...w, [dim.key]: v }))}
                  ariaLabel={`${dim.label} weight`}
                  disabled={savingWeights}
                />
                <div className="relative">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={Number.isFinite(weights[dim.key]) ? weights[dim.key] : 0}
                    onChange={(e) => setWeights((w) => ({ ...w, [dim.key]: e.target.value === "" ? 0 : Number(e.target.value) }))}
                    disabled={savingWeights}
                    aria-label={`${dim.label} weight percent`}
                    className="h-10 pr-7 text-right tabular-nums"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-faint">%</span>
                </div>
              </div>
            ))}

            {weightsProblem ? (
              <p className="flex items-center gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger">
                <TriangleAlert className="size-3.5 shrink-0" /> {weightsProblem}
              </p>
            ) : (
              <p className="flex items-center gap-2 rounded-xl border border-success/25 bg-success/10 px-3.5 py-2.5 text-xs font-medium text-success">
                <CheckCircle2 className="size-3.5 shrink-0" /> Valid: weights sum to 100.
              </p>
            )}
            {weightsError ? <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{weightsError}</p> : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button type="button" onClick={saveWeights} disabled={savingWeights || Boolean(weightsProblem) || !weightsDirty}>
                {savingWeights ? <Loader2 className="animate-spin" /> : <Save />} Save weights
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setWeights({ ...DEFAULT_XP_WEIGHTS });
                  setWeightsError(null);
                }}
                disabled={savingWeights}
              >
                <RotateCcw /> Default (25/25/15/20/15)
              </Button>
              {weightsDirty ? <span className="text-xs font-medium text-warning">Unsaved changes</span> : null}
            </div>
          </div>

          {/* Preview */}
          <div className="rounded-2xl border border-border bg-elevated/40 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-faint">
              <Calculator className="size-3.5" /> Live preview
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">A hypothetical 1,000 base XP submission. Move the weight sliders or the sample scores.</p>
            <div className="mt-3 flex flex-col gap-2.5">
              {SCORE_DIMENSIONS.map((dim) => (
                <div key={dim.key}>
                  <div className="mb-0.5 flex items-center justify-between text-[11px]">
                    <span className="font-medium">{dim.label}</span>
                    <span className="tabular-nums text-muted">{demoScores[dim.key]}</span>
                  </div>
                  <Slider
                    value={demoScores[dim.key]}
                    onValueChange={(v) => setDemoScores((s) => ({ ...s, [dim.key]: v }))}
                    ariaLabel={`Sample ${dim.label} score`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-center">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Weighted score</p>
                <p className="font-display text-lg font-bold tabular-nums">{demoWeighted.toFixed(1)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Awarded XP</p>
                <p className="font-display text-lg font-bold tabular-nums">{formatNumber(demoXp)}</p>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-faint">1,000 base XP × {demoWeighted.toFixed(1)} ÷ 100</p>
          </div>
        </div>
      </section>

      {/* Level thresholds */}
      <section className="card-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">Level thresholds (1–{MAX_LEVEL})</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Each level requires strictly more total XP than the one before, and Level 1 must start at 0 XP. Saving recalculates every member&apos;s level from their
              existing total XP in the same transaction — no XP is created or removed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {drift.length === 0 ? (
              <Badge variant="success">Matches all anchor milestones</Badge>
            ) : (
              <Badge variant="warning">
                {drift.length} anchor milestone{drift.length === 1 ? "" : "s"} moved
              </Badge>
            )}
          </div>
        </div>

        {drift.length > 0 ? (
          <div className="mt-4 rounded-xl border border-warning/25 bg-warning/10 px-3.5 py-3 text-xs leading-relaxed text-muted">
            <p className="mb-1.5 font-semibold text-foreground">Changes against the published anchor milestones</p>
            <div className="flex flex-wrap gap-1.5">
              {LEVEL_MILESTONES.filter(([level]) => drift.some((d) => d.level === level)).map(([level, expected]) => {
                const actual = thresholds.find((t) => t.level === level)?.xpRequired ?? 0;
                return (
                  <span key={level} className="rounded-full border border-warning/30 bg-elevated px-2.5 py-1 font-medium tabular-nums">
                    Lv {level}: {formatNumber(expected)} → <span className="font-bold text-warning">{formatNumber(actual)}</span>
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="mt-4 max-h-[460px] overflow-y-auto rounded-xl border border-border">
          <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
            {thresholds.map((row) => {
              const isAnchor = LEVEL_MILESTONES.some(([l]) => l === row.level);
              return (
                <div key={row.level} className={cn("flex items-center gap-2.5 bg-card px-3 py-2", isAnchor && "bg-primary-soft/40")}>
                  <span className="w-14 shrink-0 text-xs font-semibold text-muted">
                    Lv {row.level}
                    {isAnchor ? <span className="ml-1 text-[9px] font-bold uppercase text-[#c4b5fd]">M</span> : null}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={row.xpRequired}
                    onChange={(e) => setThreshold(row.level, e.target.value === "" ? 0 : Number(e.target.value))}
                    disabled={row.level === 1 || savingLevels}
                    aria-label={`XP required for level ${row.level}`}
                    className="h-8 flex-1 px-2.5 text-right text-xs tabular-nums"
                  />
                  <span className="w-8 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-faint">XP</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted">
          <span>Level 1 is fixed at 0 XP.</span>
          <span>·</span>
          <span>
            Curve preview: Lv 3 {formatNumber(thresholds[2]?.xpRequired ?? 0)} · Lv 10 {formatNumber(thresholds[9]?.xpRequired ?? 0)} · Lv 50{" "}
            {formatNumber(thresholds[49]?.xpRequired ?? 0)} · Lv 100 {formatNumber(thresholds[99]?.xpRequired ?? 0)}
          </span>
        </div>

        {/* Sanity visual: progress from level 1 to 100 */}
        <div className="mt-4 rounded-xl border border-border bg-elevated/30 px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-[11px] text-faint">
            <span>Level 1</span>
            <span>Linear view of XP required at each level</span>
            <span>Level {MAX_LEVEL}</span>
          </div>
          <Progress value={(thresholds[Math.max(0, Math.min(MAX_LEVEL - 1, 19))]?.xpRequired / Math.max(1, thresholds[MAX_LEVEL - 1]?.xpRequired ?? 1)) * 100} className="h-1.5" />
        </div>

        {levelsProblem ? (
          <p className="mt-4 flex items-center gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger">
            <TriangleAlert className="size-3.5 shrink-0" /> {levelsProblem}
          </p>
        ) : null}
        {levelsError ? <p className="mt-4 rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{levelsError}</p> : null}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button type="button" onClick={saveLevels} disabled={savingLevels || Boolean(levelsProblem) || !levelsDirty}>
            {savingLevels ? <Loader2 className="animate-spin" /> : <Save />} Save thresholds &amp; recalculate levels
          </Button>
          <Button type="button" variant="secondary" onClick={() => setThresholds(defaults.map((d) => ({ ...d })))} disabled={savingLevels}>
            <RotateCcw /> Reset to default curve
          </Button>
          <Button type="button" variant="ghost" onClick={() => setThresholds(initialThresholds.map((d) => ({ ...d })))} disabled={savingLevels || !levelsDirty}>
            Discard changes
          </Button>
          {levelsDirty ? <span className="text-xs font-medium text-warning">Unsaved changes</span> : null}
        </div>
      </section>
    </div>
  );
}
