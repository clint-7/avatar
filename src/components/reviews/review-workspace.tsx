"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  FileSearch,
  Flag,
  Info,
  Loader2,
  MessageSquarePlus,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { AchievementDetail, AchievementWithRelations, Category, Recommendation } from "@/lib/types";
import type { ReviewerStats } from "@/server/services/reviews";
import type { AssessmentScores, XpWeights } from "@/lib/xp";
import { SCORE_DIMENSIONS, calculateXp, weightedScore } from "@/lib/xp";
import { ACTIVE_REVIEW_STATUSES } from "@/lib/constants";
import { apiRequest, ApiClientError, celebrateLevelUp, errorMessage } from "@/lib/client";
import { levelTitle } from "@/lib/levels";
import { cn, formatDate, formatNumber, relativeTime } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { FieldError, Label, Textarea } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { CategoryChip } from "@/components/category-icon";
import { StatusBadge } from "@/components/status-badge";
import { EvidenceViewer } from "@/components/achievements/evidence-viewer";

const REC_META: Record<Recommendation, { label: string; variant: "success" | "secondary" | "warning" | "danger" }> = {
  recommend_approve: { label: "AI suggests approval", variant: "success" },
  needs_manual_review: { label: "AI suggests manual review", variant: "secondary" },
  recommend_more_evidence: { label: "AI suggests requesting more evidence", variant: "warning" },
  recommend_reject: { label: "AI flags for rejection review", variant: "danger" },
};

const DEFAULT_SCORES: AssessmentScores = { difficulty: 60, impact: 60, consistency: 60, originality: 60, evidence_quality: 60 };

type ConfirmAction = "approve" | "reject" | "request_evidence";

function scoresFromDetail(detail: AchievementDetail | null): AssessmentScores {
  if (!detail) return { ...DEFAULT_SCORES };
  const withScores = detail.reviews.filter((r) => r.scores);
  const ai = [...withScores].reverse().find((r) => r.reviewerType === "ai");
  const source = ai ?? [...withScores].reverse().find((r) => r.action === "approved");
  return source?.scores ? { ...source.scores } : { ...DEFAULT_SCORES };
}

export interface ReviewQueueQuery {
  bucket: string;
  category: string;
  sort: string;
  page: number;
}

export function ReviewWorkspace({
  initialQueue,
  total,
  queueQuery,
  stats,
  categories,
  initialDetail,
  reviewerId,
  weights,
}: {
  initialQueue: AchievementWithRelations[];
  total: number;
  queueQuery: ReviewQueueQuery;
  stats: ReviewerStats;
  categories: Category[];
  initialDetail: AchievementDetail | null;
  reviewerId: string;
  weights: XpWeights;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState(initialQueue);
  const [detail, setDetail] = useState<AchievementDetail | null>(initialDetail);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [scores, setScores] = useState<AssessmentScores>(() => scoresFromDetail(initialDetail));
  const [notes, setNotes] = useState("");
  const [notesError, setNotesError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const autoPicked = useRef(false);

  // Sync server-refreshed props into local state during render (React's
  // "adjusting state when a prop changes" pattern) instead of in an effect.
  const [syncedQueue, setSyncedQueue] = useState(initialQueue);
  if (syncedQueue !== initialQueue) {
    setSyncedQueue(initialQueue);
    setQueue(initialQueue);
  }
  const [syncedDetail, setSyncedDetail] = useState(initialDetail);
  if (syncedDetail !== initialDetail) {
    setSyncedDetail(initialDetail);
    if (initialDetail) {
      setDetail(initialDetail);
      setScores(scoresFromDetail(initialDetail));
      setNotes("");
    }
  }

  const select = useCallback(async (id: string) => {
    setLoadingId(id);
    setActionError(null);
    setNotesError(null);
    try {
      const next = await apiRequest<AchievementDetail>(`/api/achievements/${id}`);
      setDetail(next);
      setScores(scoresFromDetail(next));
      setNotes("");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoadingId(null);
    }
  }, []);

  useEffect(() => {
    if (!autoPicked.current && !initialDetail && initialQueue.length > 0) {
      autoPicked.current = true;
      void select(initialQueue[0].id);
    }
  }, [initialDetail, initialQueue, select]);

  const selfReview = detail ? detail.userId === reviewerId : false;
  const reviewable = detail ? (ACTIVE_REVIEW_STATUSES as readonly string[]).includes(detail.status) && !selfReview : false;
  const baseXp = detail?.achievementType?.baseXp ?? 0;
  const liveScore = weightedScore(scores, weights);
  const liveXp = calculateXp(baseXp, liveScore);

  function hrefFor(overrides: Partial<ReviewQueueQuery>) {
    const next = { ...queueQuery, ...overrides };
    const sp = new URLSearchParams();
    if (next.bucket !== "pending") sp.set("bucket", next.bucket);
    if (next.category) sp.set("category", next.category);
    if (next.sort !== "oldest") sp.set("sort", next.sort);
    if (next.page > 1) sp.set("page", String(next.page));
    const qs = sp.toString();
    return qs ? `/reviews?${qs}` : "/reviews";
  }

  async function startReview() {
    if (!detail || busy) return;
    setBusy("start");
    setActionError(null);
    try {
      await apiRequest(`/api/reviews/${detail.id}/start`, { method: "POST" });
      toast.success("Review started. Evidence is now locked for the member.");
      const next = await apiRequest<AchievementDetail>(`/api/achievements/${detail.id}`);
      setDetail(next);
      setQueue((list) => list.map((q) => (q.id === next.id ? { ...q, status: next.status } : q)));
      router.refresh();
    } catch (error) {
      setActionError(errorMessage(error));
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function runAction(action: Exclude<ConfirmAction, never> | "note" | "rerun_ai") {
    if (!detail || busy) return;
    setNotesError(null);
    setActionError(null);
    const trimmed = notes.trim();

    if ((action === "reject" || action === "request_evidence") && trimmed.length < 5) {
      setNotesError("Explain your decision so the member knows what to improve (at least 5 characters).");
      return;
    }
    if (action === "note" && trimmed.length < 2) {
      setNotesError("Write a short internal note first.");
      return;
    }
    if (action === "approve" && liveXp <= 0) {
      setActionError("These scores produce 0 XP. Adjust the scores before approving.");
      return;
    }

    setBusy(action);
    try {
      const result = await apiRequest<{
        status: string;
        message: string;
        xpAwarded?: number;
        weightedScore?: number;
        leveledUp?: boolean;
        newLevel?: number;
      }>(`/api/reviews/${detail.id}/decision`, {
        body: {
          action,
          notes: trimmed,
          ...(action === "approve" || action === "reject" || action === "request_evidence" ? { scores } : {}),
        },
      });
      setConfirmAction(null);
      toast.success(result.message);
      if (action === "note" || action === "rerun_ai") {
        setNotes("");
      }
      if (action === "rerun_ai") {
        setScores(scoresFromDetail(await apiRequest<AchievementDetail>(`/api/achievements/${detail.id}`)));
      }
      if (action === "approve" && result.xpAwarded) {
        toast.success(`+${formatNumber(result.xpAwarded)} verified XP awarded to ${detail.author.displayName}.`, {
          description: `Weighted score ${result.weightedScore?.toFixed(1)} / 100 · ledger entry written.`,
        });
        if (result.leveledUp && result.newLevel) {
          celebrateLevelUp({ level: result.newLevel, title: levelTitle(result.newLevel) });
        }
      }
      const next = await apiRequest<AchievementDetail>(`/api/achievements/${detail.id}`);
      setDetail(next);
      if (action !== "note" && action !== "rerun_ai") {
        setQueue((list) => list.filter((q) => q.id !== detail.id));
        setNotes("");
      }
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError && error.fieldErrors.notes?.length) setNotesError(error.fieldErrors.notes[0]);
      setActionError(errorMessage(error));
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Reviewer stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MiniStat label="Waiting for review" value={stats.pending} hint="Submitted or in progress, excluding yours" icon={<Clock className="size-4" />} tone="bg-warning/12 text-warning" />
        <MiniStat label="Awaiting member" value={stats.awaitingUser} hint="More evidence requested" icon={<FileSearch className="size-4" />} tone="bg-primary-soft text-[#c4b5fd]" />
        <MiniStat label="Approved by you · 7d" value={stats.approvedByMe7d} hint={`${stats.rejectedByMe7d} rejected · ${stats.approvalsToday} today`} icon={<CheckCircle2 className="size-4" />} tone="bg-success/12 text-success" />
        <MiniStat label="Lifetime approvals" value={stats.approvedByMeTotal} hint="Every decision is audit-logged" icon={<ShieldCheck className="size-4" />} tone="bg-accent/12 text-accent" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Queue */}
        <aside className="flex min-w-0 flex-col gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">Review queue</h2>
              <Badge variant="secondary">{formatNumber(total)} in this view</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[
                { key: "pending", label: "Pending" },
                { key: "awaiting_user", label: "Awaiting user" },
                { key: "decided", label: "Decided" },
                { key: "all", label: "All" },
              ].map((b) => (
                <Link
                  key={b.key}
                  href={hrefFor({ bucket: b.key, page: 1 })}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    queueQuery.bucket === b.key ? "border-primary/50 bg-primary-soft text-foreground" : "border-border bg-elevated/50 text-muted hover:text-foreground",
                  )}
                >
                  {b.label}
                </Link>
              ))}
            </div>
            <form action="/reviews" method="get" className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <input type="hidden" name="bucket" value={queueQuery.bucket} />
              <select
                name="category"
                defaultValue={queueQuery.category}
                aria-label="Filter queue by category"
                className="h-9 min-w-0 cursor-pointer rounded-xl border border-border bg-background-soft px-2.5 text-xs focus-visible:border-primary/60 focus-visible:outline-none"
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                name="sort"
                defaultValue={queueQuery.sort}
                aria-label="Sort queue"
                className="h-9 cursor-pointer rounded-xl border border-border bg-background-soft px-2.5 text-xs focus-visible:border-primary/60 focus-visible:outline-none"
              >
                <option value="oldest">Oldest first</option>
                <option value="highest">In-progress first</option>
                <option value="ai">Lowest AI score first</option>
                <option value="newest">Newest first</option>
              </select>
              <Button type="submit" size="sm" variant="secondary" className="col-span-2">
                Apply filters
              </Button>
            </form>
          </Card>

          <div className="flex flex-col gap-2">
            {queue.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center">
                <CheckCircle2 className="mx-auto mb-2 size-5 text-success" />
                <p className="text-sm font-semibold">Queue is clear</p>
                <p className="mt-1 text-xs text-muted">
                  {queueQuery.bucket === "pending" ? "No submissions are waiting. Try another bucket or filter." : "Nothing in this view right now."}
                </p>
              </div>
            ) : (
              queue.map((item) => {
                const active = detail?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void select(item.id)}
                    disabled={loadingId !== null}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "card-surface w-full cursor-pointer rounded-2xl p-3.5 text-left transition-all disabled:opacity-70",
                      active ? "border-primary/60 bg-primary-soft/60 shadow-[0_0_0_1px_rgba(139,92,246,0.2)]" : "hover:border-line-strong",
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <Avatar name={item.author.displayName} avatarUrl={item.author.avatarUrl} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold">{item.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-faint">
                          {item.author.displayName} {item.author.isDemo ? "· Demo" : ""} · {item.category?.name ?? "Category"} · {relativeTime(item.submittedAt)}
                        </p>
                      </div>
                      {loadingId === item.id ? <Loader2 className="size-4 shrink-0 animate-spin text-faint" /> : null}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={item.status} />
                      <Badge variant="secondary">{formatNumber(item.achievementType?.baseXp ?? 0)} base XP</Badge>
                      {item.aiRecommendation ? (
                        <Badge variant={REC_META[item.aiRecommendation].variant}>AI {item.aiScore !== null ? item.aiScore.toFixed(0) : "—"}</Badge>
                      ) : (
                        <Badge variant="outline">No AI score</Badge>
                      )}
                      {item.evidence.length === 0 ? <Badge variant="warning">No evidence</Badge> : null}
                      {item.userId === reviewerId ? <Badge variant="outline">Yours</Badge> : null}
                    </div>
                  </button>
                );
              })
            )}
            {total > queue.length ? (
              <p className="text-center text-xs text-faint">
                Showing {queue.length} of {total}. Use the filters to narrow the queue.
              </p>
            ) : null}
          </div>
        </aside>

        {/* Workspace */}
        <div className="min-w-0">
          {!detail ? (
            <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card/40 px-6 py-14 text-center">
              {loadingId ? (
                <>
                  <Loader2 className="mb-3 size-6 animate-spin text-[#c4b5fd]" />
                  <p className="text-sm text-muted">Loading submission…</p>
                </>
              ) : (
                <>
                  <Eye className="mb-3 size-6 text-faint" />
                  <h2 className="font-display text-lg font-bold">Pick a submission from the queue</h2>
                  <p className="mt-1.5 max-w-sm text-sm text-muted">
                    Open an item to inspect the member&apos;s private evidence, see the AI pre-assessment and record your human decision.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="flex min-w-0 flex-col gap-6">
                {/* Submission header */}
                <Card className="relative overflow-hidden p-5 sm:p-6">
                  <div
                    className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full opacity-20 blur-3xl"
                    style={{ backgroundColor: detail.category?.color ?? "#8b5cf6" }}
                  />
                  <div className="relative">
                    <div className="flex flex-wrap items-center gap-2">
                      {detail.category ? <CategoryChip name={detail.category.name} icon={detail.category.icon} color={detail.category.color} /> : null}
                      <Badge variant="secondary">{detail.achievementType?.name ?? "Type"}</Badge>
                      <StatusBadge status={detail.status} />
                      {detail.isProject ? <Badge variant="default">Project</Badge> : null}
                      <span className="ml-auto text-xs text-faint">Submitted {relativeTime(detail.submittedAt)}</span>
                    </div>
                    <h1 className="mt-3 font-display text-xl font-bold leading-tight tracking-tight sm:text-2xl">{detail.title}</h1>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                      <Link href={`/@${detail.author.username}`} className="flex items-center gap-2 hover:opacity-85">
                        <Avatar name={detail.author.displayName} avatarUrl={detail.author.avatarUrl} size="sm" />
                        <span>
                          <span className="flex items-center gap-1.5 font-semibold">
                            {detail.author.displayName} {detail.author.isDemo ? <DemoBadge /> : null}
                          </span>
                          <span className="block text-xs text-faint">
                            @{detail.author.username} · Lv {detail.author.level}
                            {detail.author.countryCode ? ` · ${detail.author.countryCode}` : ""}
                          </span>
                        </span>
                      </Link>
                      <span className="text-xs text-muted">Achieved {formatDate(detail.completionDate)}</span>
                      <a
                        href={`/achievements/${detail.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#c4b5fd] hover:underline"
                      >
                        Open full page ↗
                      </a>
                    </div>
                  </div>
                </Card>

                {selfReview ? (
                  <Alert tone="danger" title="This is your own submission">
                    You cannot start a review, score, approve or reject your own achievement. Another reviewer must handle it.
                  </Alert>
                ) : null}

                <Card>
                  <CardHeader>
                    <CardTitle>Member&apos;s description</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-muted">{detail.description}</p>
                    {detail.skills.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-4">
                        <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-faint">Tagged skills</span>
                        {detail.skills.map((s) => (
                          <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-elevated px-2.5 py-1 text-xs font-medium">
                            <span className="size-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                            {s.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Private evidence</CardTitle>
                    <p className="text-sm text-muted">
                      Only authorised reviewers and the member can open these files. Links expire after two minutes. Do not download or share evidence outside AVATAR.
                    </p>
                  </CardHeader>
                  <CardContent>
                    <EvidenceViewer
                      achievementId={detail.id}
                      evidence={detail.evidence}
                      emptyHint="The member attached no evidence. Consider requesting evidence or rejecting with feedback."
                    />
                    {detail.evidence.length === 0 ? (
                      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-warning">
                        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> Approving without evidence is strongly discouraged. AI pre-assessment cannot verify documents.
                      </p>
                    ) : null}
                    <p className="mt-3 text-[11px] text-faint">
                      Version history: {detail.reviews.filter((r) => r.action === "under_review" || r.action === "resubmitted" || r.action === "more_evidence_requested").length} review-state change(s) recorded.
                    </p>
                  </CardContent>
                </Card>

                <AiAssessmentCard detail={detail} />

                <Card>
                  <CardHeader>
                    <CardTitle>Review history</CardTitle>
                    <p className="text-sm text-muted">All prior human actions on this submission, newest last.</p>
                  </CardHeader>
                  <CardContent>
                    {detail.reviews.filter((r) => r.action !== "ai_assessment").length === 0 ? (
                      <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">No human review activity yet.</p>
                    ) : (
                      <ul className="flex flex-col gap-3">
                        {detail.reviews
                          .filter((r) => r.action !== "ai_assessment")
                          .map((r) => (
                            <li key={r.id} className="rounded-xl border border-border bg-elevated/40 px-3.5 py-3">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                                <span className="font-semibold capitalize">{r.action.replace(/_/g, " ")}</span>
                                <span className="text-xs text-faint">
                                  {r.reviewerName ?? "Reviewer"} · {relativeTime(r.createdAt)}
                                </span>
                                {r.weightedScore !== null ? <Badge variant="secondary">score {r.weightedScore.toFixed(1)}</Badge> : null}
                              </div>
                              {r.notes ? <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{r.notes}</p> : null}
                            </li>
                          ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Decision panel */}
              <aside className="flex flex-col gap-4 2xl:sticky 2xl:top-24 2xl:self-start">
                <Card className="relative overflow-hidden p-5">
                  <div className="pointer-events-none absolute -right-14 -top-14 size-44 rounded-full bg-primary/25 blur-3xl" />
                  <div className="relative">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c4b5fd]">Your assessment</p>
                    {detail.status === "submitted" && reviewable ? (
                      <div className="mt-3 rounded-xl border border-warning/25 bg-warning/10 p-3">
                        <p className="text-sm font-semibold">Start the review to begin</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted">Starting marks the submission “Under review” and locks the member&apos;s evidence so your assessment is of a fixed version.</p>
                        <Button type="button" size="sm" className="mt-3" onClick={startReview} disabled={busy !== null}>
                          {busy === "start" ? <Loader2 className="animate-spin" /> : <Play />} Start review
                        </Button>
                      </div>
                    ) : reviewable ? (
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        Score each dimension 0–100. The weighted score and expected XP update live as you move the sliders.
                      </p>
                    ) : null}

                    <div className={cn("mt-4 flex flex-col gap-4", !reviewable && "pointer-events-none opacity-50")}>
                      {SCORE_DIMENSIONS.map((dim) => (
                        <div key={dim.key}>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold">
                              {dim.label} <span className="ml-1 text-[11px] font-normal text-faint">weight {weights[dim.key]}%</span>
                            </span>
                            <span className="font-display text-base font-bold tabular-nums">{Math.round(scores[dim.key])}</span>
                          </div>
                          <Slider
                            value={scores[dim.key]}
                            onValueChange={(v) => setScores((s) => ({ ...s, [dim.key]: v }))}
                            ariaLabel={`${dim.label} score`}
                            disabled={!reviewable || busy !== null}
                          />
                          <p className="mt-1 text-[11px] leading-snug text-faint">{dim.blurb}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-border bg-elevated/50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Weighted score</p>
                        <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{liveScore.toFixed(1)}</p>
                      </div>
                      <div className="rounded-xl border border-primary/30 bg-primary-soft p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#c4b5fd]">XP if approved</p>
                        <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{formatNumber(liveXp)}</p>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-faint">
                      {formatNumber(baseXp)} base XP ({detail.achievementType?.name ?? "type"}) × {liveScore.toFixed(1)} ÷ 100. XP is written to an append-only ledger the moment you approve and cannot be silently edited.
                    </p>
                  </div>
                </Card>

                <Card className="p-5">
                  <Label htmlFor="review-notes">Notes</Label>
                  <Textarea
                    id="review-notes"
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      if (notesError) setNotesError(null);
                    }}
                    placeholder={
                      reviewable
                        ? "Explain your decision, cite the evidence you checked, and (if requesting more) list exactly what is missing…"
                        : "Internal note for other reviewers (not shown to the member)…"
                    }
                    maxLength={2000}
                    className="mt-1.5 min-h-28"
                    aria-invalid={Boolean(notesError)}
                    disabled={busy !== null}
                  />
                  <div className="mt-1 flex justify-between gap-2">
                    <FieldError>{notesError}</FieldError>
                    <span className="shrink-0 text-[11px] text-faint">{notes.length}/2000</span>
                  </div>
                  {actionError ? (
                    <div className="mt-2">
                      <Alert tone="danger">{actionError}</Alert>
                    </div>
                  ) : null}

                  {reviewable ? (
                    <div className="mt-4 flex flex-col gap-2">
                      <Button type="button" onClick={() => setConfirmAction("approve")} disabled={busy !== null} className="w-full bg-success text-[#04231a] shadow-none hover:brightness-110">
                        {busy === "approve" ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Approve · award {formatNumber(liveXp)} XP
                      </Button>
                      <div className="grid grid-cols-2 gap-2">
                        <Button type="button" variant="secondary" onClick={() => setConfirmAction("request_evidence")} disabled={busy !== null}>
                          <FileSearch /> Request evidence
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => setConfirmAction("reject")} disabled={busy !== null} className="text-danger hover:border-danger/40">
                          <XCircle /> Reject
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
                    <div className="grid grid-cols-2 gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => void runAction("note")} disabled={busy !== null || selfReview}>
                        {busy === "note" ? <Loader2 className="animate-spin" /> : <MessageSquarePlus />} Save note
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => void runAction("rerun_ai")} disabled={busy !== null || selfReview}>
                        {busy === "rerun_ai" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Re-run AI
                      </Button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-faint">
                      Notes are required to reject or request evidence, and are shown to the member. Internal notes are visible to reviewers only. AI pre-assessment is advisory and never approves anything.
                    </p>
                  </div>
                </Card>
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation dialog */}
      <Dialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && busy === null && setConfirmAction(null)}>
        {detail && confirmAction ? (
          <DialogContent
            title={
              confirmAction === "approve" ? "Approve and award XP?" : confirmAction === "reject" ? "Reject this submission?" : "Request more evidence?"
            }
            description={
              confirmAction === "approve"
                ? "Approval writes XP to the member's append-only ledger and is visible in their history. This decision cannot be undone."
                : confirmAction === "reject"
                  ? "The member is notified with your notes. No XP is awarded, and they can submit a fresh achievement later."
                  : "The submission moves to “More evidence requested”, the member is notified with your notes, and they can add evidence and resubmit."
            }
          >
            {confirmAction === "approve" ? (
              <div className="rounded-xl border border-success/25 bg-success/10 px-4 py-3 text-sm">
                <p className="font-semibold">{detail.title}</p>
                <p className="mt-1 text-muted">
                  {detail.author.displayName} · weighted score {liveScore.toFixed(1)} / 100
                </p>
                <p className="mt-2 font-display text-2xl font-bold text-success">+{formatNumber(liveXp)} verified XP</p>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-elevated/50 px-4 py-3 text-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Notes the member will see</p>
                <p className="mt-1.5 whitespace-pre-line break-words text-muted">{notes.trim() || "No notes yet."}</p>
              </div>
            )}
            {actionError ? <Alert tone="danger">{actionError}</Alert> : null}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setConfirmAction(null)} disabled={busy !== null}>
                Cancel
              </Button>
              {confirmAction === "approve" ? (
                <Button type="button" onClick={() => void runAction("approve")} disabled={busy !== null} className="bg-success text-[#04231a] shadow-none hover:brightness-110">
                  {busy === "approve" ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Approve and award XP
                </Button>
              ) : confirmAction === "reject" ? (
                <Button type="button" variant="destructive" onClick={() => void runAction("reject")} disabled={busy !== null}>
                  {busy === "reject" ? <Loader2 className="animate-spin" /> : <XCircle />} Reject submission
                </Button>
              ) : (
                <Button type="button" onClick={() => void runAction("request_evidence")} disabled={busy !== null}>
                  {busy === "request_evidence" ? <Loader2 className="animate-spin" /> : <FileSearch />} Request more evidence
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function MiniStat({ label, value, hint, icon, tone }: { label: string; value: number; hint: string; icon: React.ReactNode; tone: string }) {
  return (
    <div className="card-surface flex items-center gap-3 rounded-2xl p-4">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-bold uppercase tracking-wider text-faint">{label}</span>
        <span className="block font-display text-xl font-bold tabular-nums">{formatNumber(value)}</span>
        <span className="block truncate text-[11px] text-faint">{hint}</span>
      </span>
    </div>
  );
}

function AiAssessmentCard({ detail }: { detail: AchievementDetail }) {
  const aiReviews = detail.reviews.filter((r) => r.reviewerType === "ai" && r.action === "ai_assessment");
  const latest = aiReviews[aiReviews.length - 1] ?? null;

  if (!latest) {
    return (
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-4 text-[#c4b5fd]" /> AI pre-assessment
          </CardTitle>
          <p className="text-sm text-muted">No AI pre-assessment has been generated for this submission yet. Use “Re-run AI” in the decision panel.</p>
        </CardHeader>
      </Card>
    );
  }

  const scores = latest.scores;
  const rec = latest.recommendation ? REC_META[latest.recommendation] : null;
  const estimated = scores && detail.achievementType ? calculateXp(detail.achievementType.baseXp, weightedScore(scores)) : null;

  return (
    <Card className="border-primary/25">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-4 text-[#c4b5fd]" /> AI pre-assessment
          </CardTitle>
          {rec ? <Badge variant={rec.variant}>{rec.label}</Badge> : null}
        </div>
        <p className="text-sm leading-relaxed text-muted">
          Advisory triage only. The AI <span className="font-semibold text-foreground">never approves</span>, never authenticates documents and never writes to the
          XP ledger. Verify the evidence yourself and set your own scores.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {scores ? (
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {SCORE_DIMENSIONS.map((dim) => (
              <div key={dim.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{dim.label}</span>
                  <span className="tabular-nums text-muted">{scores[dim.key].toFixed(0)} / 100</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                  <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--primary),#c084fc)]" style={{ width: `${scores[dim.key]}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-elevated/40 p-3 text-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Weighted score</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{latest.weightedScore?.toFixed(1) ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Confidence</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{latest.confidence !== null ? `${Math.round(latest.confidence * 100)}%` : "—"}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint">AI-estimated XP</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{estimated !== null ? formatNumber(estimated) : "—"}</p>
          </div>
        </div>

        {latest.missingEvidence.length > 0 ? (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-warning">
              <FileSearch className="size-3.5" /> Suggested evidence to request
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-xs leading-relaxed text-muted">
              {latest.missingEvidence.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {latest.fraudIndicators.length > 0 ? (
          <div className="rounded-xl border border-warning/25 bg-warning/10 p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-warning">
              <Flag className="size-3.5" /> Risk signals to check
            </p>
            <ul className="flex flex-col gap-1.5 text-xs leading-relaxed text-muted">
              {latest.fraudIndicators.map((f, i) => (
                <li key={i}>
                  <span className="font-semibold text-foreground">{f.label}</span>{" "}
                  <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", f.severity === "high" ? "bg-danger/15 text-danger" : f.severity === "medium" ? "bg-warning/15 text-warning" : "bg-elevated text-muted")}>
                    {f.severity}
                  </span>
                  {f.detail ? <span className="block">{f.detail}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <ShieldAlert className="size-3.5 text-faint" /> No automated risk signals were flagged. That is not proof the claims are genuine.
          </p>
        )}

        {latest.notes ? (
          <p className="flex items-start gap-2 rounded-xl bg-elevated/40 px-3 py-2.5 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0 text-faint" />
            <span>{latest.notes}</span>
          </p>
        ) : null}
        <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-faint">
          <Sparkles className="size-3" /> Generated {relativeTime(latest.createdAt)} · {aiReviews.length} assessment{aiReviews.length === 1 ? "" : "s"} on record · re-run automatically when evidence changes
        </p>
      </CardContent>
    </Card>
  );
}
