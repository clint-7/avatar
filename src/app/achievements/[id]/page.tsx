import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Bot,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  FileSearch,
  Info,
  Lock,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserRound,
  XCircle,
} from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { getAchievementDetail } from "@/server/services/achievements";
import { getSettings } from "@/server/services/profiles";
import { getThresholds } from "@/server/services/levels";
import { getDb } from "@/server/db";
import { STATUS_META } from "@/lib/constants";
import { SCORE_DIMENSIONS, weightedScore } from "@/lib/xp";
import type { AchievementReview, Recommendation } from "@/lib/types";
import type { AssessmentScores } from "@/lib/xp";
import { cn, formatDate, formatDateTime, formatNumber, relativeTime } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CategoryChip } from "@/components/category-icon";
import { StatusBadge } from "@/components/status-badge";
import { EvidenceManager } from "@/components/achievements/evidence-manager";
import { CommentThread, ReactionBar, ReportButton } from "@/components/social/achievement-social";
import { XpBar } from "@/components/xp-bar";

const REC_META: Record<Recommendation, { label: string; variant: "success" | "secondary" | "warning" | "danger" }> = {
  recommend_approve: { label: "AI suggests approval", variant: "success" },
  needs_manual_review: { label: "AI suggests manual review", variant: "secondary" },
  recommend_more_evidence: { label: "AI suggests requesting more evidence", variant: "warning" },
  recommend_reject: { label: "AI flags for rejection review", variant: "danger" },
};

const ACTION_META: Record<string, { label: string; icon: React.ReactNode; tone: string }> = {
  under_review: { label: "Review started", icon: <Eye className="size-3.5" />, tone: "text-warning" },
  approved: { label: "Approved", icon: <CheckCircle2 className="size-3.5" />, tone: "text-success" },
  rejected: { label: "Rejected", icon: <XCircle className="size-3.5" />, tone: "text-danger" },
  more_evidence_requested: { label: "More evidence requested", icon: <FileSearch className="size-3.5" />, tone: "text-warning" },
  withdrawn: { label: "Withdrawn", icon: <ArrowLeft className="size-3.5" />, tone: "text-muted" },
  resubmitted: { label: "Resubmitted", icon: <Clock className="size-3.5" />, tone: "text-[#c4b5fd]" },
  note: { label: "Internal note", icon: <Info className="size-3.5" />, tone: "text-muted" },
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const viewer = await getSessionUser();
  const detail = await getAchievementDetail(id, viewer);
  return { title: detail ? detail.title : "Achievement not found" };
}

export default async function AchievementDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Signed-out visitors may read approved, public achievements. getAchievementDetail
  // returns null for anything else, which becomes a 404 right below.
  const viewer = await getSessionUser();
  const detail = await getAchievementDetail(id, viewer);
  if (!detail) notFound();

  const db = await getDb();
  const [thresholds, authorSettings] = await Promise.all([getThresholds(db), getSettings(detail.userId)]);
  const isOwner = Boolean(viewer && detail.userId === viewer.id);
  const isStaff = Boolean(viewer && (viewer.role === "reviewer" || viewer.role === "moderator" || viewer.role === "admin"));
  const canSeeInternal = isOwner || isStaff;
  const approved = detail.status === "approved";
  const backHref = isOwner ? "/achievements" : viewer ? "/feed" : `/@${detail.author.username}`;
  const backLabel = isOwner ? "My achievements" : viewer ? "Feed" : "Author profile";

  const aiReviews = detail.reviews.filter((r) => r.reviewerType === "ai" && r.action === "ai_assessment");
  const latestAi = aiReviews[aiReviews.length - 1] ?? null;
  const timeline = detail.reviews.filter((r) => r.action !== "ai_assessment");
  const approvedReview = [...detail.reviews].reverse().find((r) => r.action === "approved") ?? null;
  const statusMeta = STATUS_META[detail.status];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={backHref}>
            <ArrowLeft /> {backLabel}
          </Link>
        </Button>
        {detail.canReview ? (
          <Button asChild size="sm">
            <Link href={`/reviews?id=${detail.id}`}>
              <ShieldCheck /> Open in review workspace
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="relative overflow-hidden p-6">
            <div
              className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full opacity-20 blur-3xl"
              style={{ backgroundColor: detail.category?.color ?? "#8b5cf6" }}
            />
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                {detail.category ? <CategoryChip name={detail.category.name} icon={detail.category.icon} color={detail.category.color} /> : null}
                {detail.achievementType ? <Badge variant="secondary">{detail.achievementType.name}</Badge> : null}
                {detail.isProject ? (
                  <Badge variant="default" className="gap-1">
                    <Sparkles className="size-3" /> Project
                  </Badge>
                ) : null}
                <StatusBadge status={detail.status} />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{detail.title}</h1>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-muted">
                <Link href={`/@${detail.author.username}`} className="flex items-center gap-2.5 rounded-xl transition-opacity hover:opacity-85">
                  <Avatar name={detail.author.displayName} avatarUrl={detail.author.avatarUrl} size="sm" />
                  <span>
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      {detail.author.displayName} {detail.author.isDemo ? <DemoBadge /> : null}
                    </span>
                    <span className="block text-xs text-faint">
                      @{detail.author.username} · Level {detail.author.level}
                    </span>
                  </span>
                </Link>
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <CalendarDays className="size-3.5" /> Achieved {formatDate(detail.completionDate)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <Clock className="size-3.5" /> Submitted {formatDate(detail.submittedAt)}
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>What happened</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-muted">{detail.description}</p>
              {detail.skills.length > 0 ? (
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-faint">Skills demonstrated</p>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.skills.map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-elevated px-2.5 py-1 text-xs font-medium">
                        <span className="size-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {canSeeInternal ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="size-4 text-[#c4b5fd]" /> Private evidence
                </CardTitle>
                <p className="text-sm text-muted">
                  Only you{isOwner ? " and reviewers" : ""} can see these files. They are stored in a private bucket and served through short-lived signed
                  links.
                </p>
              </CardHeader>
              <CardContent>
                <EvidenceManager
                  achievementId={detail.id}
                  status={detail.status}
                  evidence={detail.evidence}
                  isProject={detail.isProject}
                  isOwner={isOwner}
                />
                {isStaff && !isOwner && detail.evidence.length > 0 ? (
                  <p className="mt-3 text-xs text-faint">
                    Reviewing as staff — evidence is read-only here. Use the review workspace to score and decide.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {canSeeInternal && latestAi ? <AiPanel review={latestAi} baseXp={detail.achievementType?.baseXp ?? 0} /> : null}

          <Card>
            <CardHeader>
              <CardTitle>Review history</CardTitle>
              <p className="text-sm text-muted">
                Every decision is recorded with its reviewer, scores and notes. The XP ledger is append-only — awards are never silently edited.
              </p>
            </CardHeader>
            <CardContent>
              {timeline.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
                  No review activity yet. Your submission is waiting in the queue for a human reviewer.
                </p>
              ) : (
                <ol className="relative flex flex-col gap-5 border-l border-border pl-5">
                  {timeline.map((rv) => (
                    <TimelineItem key={rv.id} review={rv} />
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {approved ? (
            <Card>
              <CardHeader>
                <CardTitle>Community</CardTitle>
                <p className="text-sm text-muted">Celebrate the win or leave thoughtful feedback.</p>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <ReactionBar
                  achievementId={detail.id}
                  initialCounts={detail.reactions}
                  initialMine={detail.myReaction}
                  signedIn={Boolean(viewer)}
                  allowReactions={authorSettings.allowReactions}
                />
                <CommentThread
                  achievementId={detail.id}
                  initialComments={detail.comments}
                  currentUser={viewer ? { id: viewer.id, role: viewer.role } : null}
                  allowComments={authorSettings.allowComments}
                />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex flex-col gap-3 pt-6 sm:pt-6">
                <p className="text-sm text-muted">
                  Community reactions and comments open once an achievement is approved and public.
                </p>
                <div>
                  <ReportButton targetType="achievement" targetId={detail.id} signedIn={Boolean(viewer)} />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-5">
          <Card className="relative overflow-hidden p-5">
            {approved ? (
              <>
                <div className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-success/20 blur-2xl" />
                <div className="relative">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-success">
                    <ShieldCheck className="size-3.5" /> Verified XP awarded
                  </p>
                  <p className="mt-2 font-display text-4xl font-bold tracking-tight text-success">+{formatNumber(detail.xpAwarded)}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Base XP × score ÷ 100, recorded in the ledger when a human reviewer approved this achievement.
                  </p>
                  <dl className="mt-4 flex flex-col gap-2 border-t border-border pt-4 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Category type base XP</dt>
                      <dd className="font-semibold tabular-nums">{formatNumber(detail.achievementType?.baseXp ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Approved weighted score</dt>
                      <dd className="font-semibold tabular-nums">
                        {approvedReview?.weightedScore !== null && approvedReview?.weightedScore !== undefined
                          ? `${approvedReview.weightedScore.toFixed(1)} / 100`
                          : "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Approved on</dt>
                      <dd className="font-semibold">{formatDate(detail.approvedAt)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Reviewer</dt>
                      <dd className="font-semibold">{approvedReview?.reviewerName ?? "AVATAR reviewer"}</dd>
                    </div>
                  </dl>
                </div>
              </>
            ) : (
              <>
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#c4b5fd]">
                  <Award className="size-3.5" /> {statusMeta.label}
                </p>
                <p className="mt-2 font-display text-2xl font-bold tracking-tight">0 XP awarded yet</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{statusMeta.description} XP is never granted before human approval.</p>
                <dl className="mt-4 flex flex-col gap-2 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Base XP for this type</dt>
                    <dd className="font-semibold tabular-nums">{formatNumber(detail.achievementType?.baseXp ?? 0)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Submitted</dt>
                    <dd className="font-semibold">{relativeTime(detail.submittedAt)}</dd>
                  </div>
                  {latestAi && canSeeInternal ? (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">AI-estimated award</dt>
                      <dd className="font-semibold tabular-nums">
                        {formatNumber(Math.round(((detail.achievementType?.baseXp ?? 0) * (latestAi.weightedScore ?? 0)) / 100))} XP
                      </dd>
                    </div>
                  ) : null}
                </dl>
                {latestAi && canSeeInternal ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-faint">
                    Indicative only — calculated from the AI pre-assessment score. A human reviewer decides the final score and award.
                  </p>
                ) : null}
              </>
            )}
          </Card>

          {viewer && isOwner && !approved ? (
            <Card className="p-5">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-faint">Your progress</p>
              <XpBar totalXp={viewer.totalXp} thresholds={thresholds} />
            </Card>
          ) : null}

          <Card className="p-5">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-faint">Details</p>
            <dl className="flex flex-col gap-3 text-sm">
              <DetailRow label="Category" value={detail.category?.name ?? "—"} />
              <DetailRow label="Type" value={detail.achievementType?.name ?? "—"} />
              <DetailRow label="Completion date" value={formatDate(detail.completionDate)} />
              <DetailRow label="Submitted" value={formatDateTime(detail.submittedAt)} />
              <DetailRow label="Last updated" value={formatDateTime(detail.updatedAt)} />
              <DetailRow label="Visibility" value={detail.isPublic ? "Public once approved" : "Private (only you)"} />
              <DetailRow label="Evidence" value={detail.evidence.length > 0 ? `${detail.evidence.length} item${detail.evidence.length === 1 ? "" : "s"} attached` : "None attached"} />
            </dl>
          </Card>

          {canSeeInternal ? (
            <div className="rounded-2xl border border-border bg-elevated/40 p-4 text-xs leading-relaxed text-muted">
              <p className="mb-2 flex items-center gap-1.5 font-semibold text-foreground">
                <UserRound className="size-3.5" /> How this is judged
              </p>
              Score = weighted average of difficulty (25%), impact (25%), consistency (15%), originality (20%) and evidence quality (15%). XP = category base
              XP × score ÷ 100. AI pre-assessment is advisory; only a human reviewer can approve.
            </div>
          ) : null}

          {!isOwner ? (
            <ReportButton targetType="achievement" targetId={detail.id} signedIn={Boolean(viewer)} className="self-start" />
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

function AiPanel({ review, baseXp }: { review: AchievementReview; baseXp: number }) {
  const scores = review.scores as AssessmentScores | null;
  const rec = review.recommendation ? REC_META[review.recommendation] : null;
  const estimated = scores ? Math.round((baseXp * weightedScore(scores)) / 100) : null;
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
          An advisory first pass to help reviewers triage. It is <span className="font-semibold text-foreground">not an approval</span> and does not
          authenticate your documents — a human reviewer verifies everything.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {scores ? (
          <div className="flex flex-col gap-3">
            {SCORE_DIMENSIONS.map((dim) => (
              <div key={dim.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{dim.label}</span>
                  <span className="tabular-nums text-muted">{scores[dim.key].toFixed(0)} / 100</span>
                </div>
                <Progress value={scores[dim.key]} className="h-1.5" />
              </div>
            ))}
          </div>
        ) : null}
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-elevated/40 p-3 text-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Weighted score</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{review.weightedScore?.toFixed(1) ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Confidence</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{review.confidence !== null ? `${Math.round(review.confidence * 100)}%` : "—"}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Indicative XP</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{estimated !== null ? formatNumber(estimated) : "—"}</p>
          </div>
        </div>
        {review.missingEvidence.length > 0 ? (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-warning">Suggested evidence to add</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-xs leading-relaxed text-muted">
              {review.missingEvidence.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {review.fraudIndicators.length > 0 ? (
          <div className="rounded-xl border border-warning/25 bg-warning/10 p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-warning">
              <TriangleAlert className="size-3.5" /> Risk signals for reviewers
            </p>
            <ul className="flex flex-col gap-1 text-xs leading-relaxed text-muted">
              {review.fraudIndicators.map((f, i) => (
                <li key={i}>
                  <span className="font-semibold text-foreground">{f.label}</span> ({f.severity}){f.detail ? ` — ${f.detail}` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {review.notes ? <p className="text-xs leading-relaxed text-muted">{review.notes}</p> : null}
        <p className="text-[11px] text-faint">Assessed {relativeTime(review.createdAt)} · re-run automatically when evidence changes.</p>
      </CardContent>
    </Card>
  );
}

function TimelineItem({ review: rv }: { review: AchievementReview }) {
  const meta = ACTION_META[rv.action] ?? { label: rv.action, icon: <Info className="size-3.5" />, tone: "text-muted" };
  const isAi = rv.reviewerType === "ai";
  return (
    <li className="relative">
      <span className={cn("absolute -left-[27px] top-0.5 grid size-4 place-items-center rounded-full bg-card", meta.tone)}>{meta.icon}</span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className={cn("font-semibold", meta.tone)}>{meta.label}</span>
        <span className="text-xs text-faint">
          {isAi ? "by AI pre-assessment" : rv.reviewerType === "system" ? "by system" : `by ${rv.reviewerName ?? "Reviewer"}`} · {relativeTime(rv.createdAt)}
        </span>
        {rv.weightedScore !== null ? <Badge variant="secondary">score {rv.weightedScore.toFixed(1)}</Badge> : null}
      </div>
      {rv.notes ? <p className="mt-1.5 whitespace-pre-line break-words rounded-xl bg-elevated/50 px-3 py-2 text-sm leading-relaxed text-muted">{rv.notes}</p> : null}
      {rv.scores && rv.action === "approved" ? (
        <p className="mt-1.5 text-xs text-faint">
          Difficulty {rv.scores.difficulty} · Impact {rv.scores.impact} · Consistency {rv.scores.consistency} · Originality {rv.scores.originality} · Evidence{" "}
          {rv.scores.evidence_quality}
        </p>
      ) : null}
    </li>
  );
}
