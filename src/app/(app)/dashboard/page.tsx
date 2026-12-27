import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  UserPlus,
} from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getThresholds } from "@/server/services/levels";
import { levelProgress, levelTitle, skillProgress } from "@/lib/levels";
import { getCategoryBreakdown, getUserSkills } from "@/server/services/profiles";
import { listOwnAchievements } from "@/server/services/achievements";
import { getMissionBoard } from "@/server/services/missions";
import { getUserRankSummary } from "@/server/services/leaderboards";
import { listXpEntries } from "@/server/services/xp";
import { suggestedPeople } from "@/server/services/social";
import { listFeaturedFigures } from "@/server/services/public-figures";
import { countryFlag, countryName } from "@/lib/countries";
import { cn, compactNumber, formatNumber, relativeTime } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/empty-state";
import { LevelRing } from "@/components/level-ring";
import { XpBar } from "@/components/xp-bar";
import { CategoryIcon } from "@/components/category-icon";
import { StatusBadge } from "@/components/status-badge";
import { FollowButton } from "@/components/social/follow-button";

export const metadata: Metadata = { title: "Dashboard" };

const XP_KIND_META: Record<string, { label: string; icon: string }> = {
  achievement: { label: "Achievement", icon: "award" },
  mission: { label: "Mission", icon: "target" },
  admin_adjustment: { label: "Adjustment", icon: "shield" },
};

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const db = await getDb();
  const [thresholds, rank, skills, categoryXp, achievements, ledger, board, suggestions, featured] = await Promise.all([
    getThresholds(db),
    getUserRankSummary(user.id),
    getUserSkills(user.id),
    getCategoryBreakdown(user.id),
    listOwnAchievements(user.id),
    listXpEntries(user.id, 8),
    getMissionBoard(user),
    suggestedPeople(user.id, 3),
    listFeaturedFigures(1),
  ]);

  const progress = levelProgress(user.totalXp, thresholds);
  const approved = achievements.filter((a) => a.status === "approved");
  const inReview = achievements.filter((a) => a.status === "submitted" || a.status === "under_review");
  const needsAction = achievements.filter((a) => a.status === "more_evidence_requested");
  const topSkills = skills.slice(0, 4);
  const topCategories = categoryXp.filter((c) => c.xp > 0).slice(0, 4);
  const firstName = user.displayName.split(/\s+/)[0] || user.displayName;
  const missionDone = board.daily.filter((m) => m.status === "completed").length;

  return (
    <div>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${firstName}.`}
        description="Your level, verified XP and next moves — all in one place."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href={`/@${user.username}`}>
                <Compass /> View profile
              </Link>
            </Button>
            <Button asChild>
              <Link href="/achievements/new">
                <Plus /> Submit achievement
              </Link>
            </Button>
          </>
        }
      />

      {needsAction.length > 0 ? (
        <Alert
          tone="warning"
          className="mb-5"
          title={needsAction.length === 1 ? "A reviewer asked for more evidence" : `${needsAction.length} submissions need more evidence`}
          action={
            <Button asChild size="sm" variant="secondary">
              <Link href={`/achievements/${needsAction[0].id}`}>Open</Link>
            </Button>
          }
        >
          <span className="line-clamp-1">{needsAction.map((a) => a.title).join(" · ")}</span>
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="relative overflow-hidden p-6 lg:col-span-2">
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-primary/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 left-1/3 size-64 rounded-full bg-accent/10 blur-3xl" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
            <LevelRing level={progress.level} percent={progress.percent} size={124} stroke={9} caption={levelTitle(progress.level)} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">
                Level {progress.level} · {levelTitle(progress.level)}
              </p>
              <p className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {formatNumber(user.totalXp)} <span className="text-lg font-semibold text-muted">total XP</span>
              </p>
              <XpBar totalXp={user.totalXp} thresholds={thresholds} className="mt-4" />
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge variant="success" className="gap-1">
                  <ShieldCheck className="size-3" /> {formatNumber(user.verifiedXp)} verified XP
                </Badge>
                <Badge variant="secondary">
                  {formatNumber(user.totalXp - user.verifiedXp)} from missions &amp; adjustments
                </Badge>
                {rank?.globalVerified.rank ? (
                  <Badge variant="gold" className="gap-1">
                    <Trophy className="size-3" /> Global #{rank.globalVerified.rank} of {formatNumber(rank.globalVerified.totalRanked)}
                  </Badge>
                ) : null}
                {rank?.countryVerified?.rank && user.countryCode ? (
                  <Badge variant="secondary">
                    {countryFlag(user.countryCode)} #{rank.countryVerified.rank} in {countryName(user.countryCode)}
                  </Badge>
                ) : null}
              </div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Target className="size-4 text-[#c4b5fd]" /> Today&apos;s missions
              </CardTitle>
              <CardDescription>
                {missionDone}/{board.daily.length} complete · {formatNumber(board.dailyEarned)}/{formatNumber(board.dailyCap)} daily XP earned
              </CardDescription>
            </div>
            <Badge variant="secondary">{board.periods.day}</Badge>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-2">
            {board.daily.map((m) => (
              <div key={m.id} className="flex items-center gap-2.5 rounded-xl border border-border bg-elevated/50 px-3 py-2">
                {m.status === "completed" ? (
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                ) : (
                  <Circle className="size-4 shrink-0 text-faint" />
                )}
                <span className={cn("min-w-0 flex-1 truncate text-[13px] font-medium", m.status === "completed" && "text-muted line-through")}>
                  {m.mission.title}
                </span>
                <span className="shrink-0 text-xs font-bold text-[#c4b5fd]">+{m.xpAwarded || m.mission.xpReward} XP</span>
              </div>
            ))}
            <Button asChild variant="secondary" size="sm" className="mt-auto w-full">
              <Link href="/missions">
                Open mission board <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Approved" value={approved.length} hint="Human-verified achievements" icon={<Award />} tone="violet" />
        <StatCard label="In review" value={inReview.length} hint="Waiting on a reviewer" icon={<Clock />} tone="amber" />
        <StatCard label="Total XP" value={formatNumber(user.totalXp)} hint={`Next: ${progress.isMax ? "Max level" : `${formatNumber(progress.xpNeeded)} XP to Lv ${progress.nextLevel}`}`} icon={<TrendingUp />} tone="cyan" />
        <StatCard label="Verified XP" value={formatNumber(user.verifiedXp)} hint="From approved achievements only" icon={<ShieldCheck />} tone="emerald" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Your achievements</CardTitle>
                <CardDescription>Latest submissions and their verification status.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/achievements">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {achievements.length === 0 ? (
                <EmptyState
                  icon={<Award />}
                  title="No achievements yet"
                  description="Document something real you've done — a degree, a finished project, a race, a first client. A reviewer verifies it and awards XP."
                  action={
                    <Button asChild>
                      <Link href="/achievements/new">
                        <Plus /> Submit your first achievement
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {achievements.slice(0, 4).map((a) => (
                    <li key={a.id}>
                      <Link href={`/achievements/${a.id}`} className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-xl"
                          style={{ backgroundColor: `${a.category?.color ?? "#8b5cf6"}1f`, color: a.category?.color ?? "#8b5cf6" }}
                        >
                          <CategoryIcon icon={a.category?.icon ?? "sparkles"} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold group-hover:text-[#c4b5fd]">{a.title}</span>
                          <span className="block truncate text-xs text-faint">
                            {a.category?.name} · {relativeTime(a.submittedAt)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <StatusBadge status={a.status} />
                          {a.status === "approved" && a.xpAwarded > 0 ? (
                            <span className="text-xs font-bold text-[#c4b5fd]">+{formatNumber(a.xpAwarded)} XP</span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="size-4 text-[#c4b5fd]" /> XP activity
              </CardTitle>
              <CardDescription>Every XP change is an append-only ledger entry — nothing is ever edited or deleted.</CardDescription>
            </CardHeader>
            <CardContent>
              {ledger.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
                  No XP yet. Approved achievements are the only way to earn verified XP.
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {ledger.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold",
                          entry.kind === "achievement"
                            ? "bg-primary-soft text-[#c4b5fd]"
                            : entry.kind === "mission"
                              ? "bg-accent/12 text-accent"
                              : "bg-warning/12 text-warning",
                        )}
                      >
                        {XP_KIND_META[entry.kind]?.icon === "award" ? <Award className="size-4" /> : entry.kind === "mission" ? <Target className="size-4" /> : <ShieldCheck className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{entry.description}</span>
                        <span className="block text-xs text-faint">
                          {relativeTime(entry.createdAt)} · {entry.verified ? "Verified" : "Unverified"}
                        </span>
                      </span>
                      <span className={cn("shrink-0 font-display text-sm font-bold tabular-nums", entry.amount >= 0 ? "text-success" : "text-danger")}>
                        {entry.amount >= 0 ? "+" : ""}
                        {formatNumber(entry.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Skills</CardTitle>
                <CardDescription>Grown by approved achievements you tag.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/skills">
                  Skill tree <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {topSkills.length === 0 ? (
                <p className="text-sm text-muted">
                  No skills yet. Tag skills when you submit an achievement, or add skills to your profile during onboarding.
                </p>
              ) : (
                <ul className="flex flex-col gap-4">
                  {topSkills.map((us) => {
                    const sp = skillProgress(us.xp);
                    return (
                      <li key={us.skillId}>
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2 font-medium">
                            <span className="size-2 rounded-full" style={{ backgroundColor: us.skill.color }} />
                            {us.skill.name}
                          </span>
                          <span className="text-xs text-muted">
                            Lv {us.level} · {formatNumber(us.xp)} XP
                          </span>
                        </div>
                        <Progress value={sp.percent} className="h-1.5" barClassName="bg-[linear-gradient(90deg,var(--primary),#c084fc)]" />
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Category focus</CardTitle>
              <CardDescription>Where your verified XP comes from.</CardDescription>
            </CardHeader>
            <CardContent>
              {topCategories.length === 0 ? (
                <p className="text-sm text-muted">Once your achievements are approved, you&apos;ll see your strongest categories here.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {topCategories.map((c) => {
                    const max = topCategories[0].xp || 1;
                    return (
                      <li key={c.category.id}>
                        <div className="mb-1 flex items-center justify-between text-[13px]">
                          <span className="flex items-center gap-1.5 font-medium">
                            <CategoryIcon icon={c.category.icon} className="size-3.5" style={{ color: c.category.color }} />
                            {c.category.name}
                          </span>
                          <span className="tabular-nums text-muted">{formatNumber(c.xp)} XP</span>
                        </div>
                        <Progress
                          value={(c.xp / max) * 100}
                          className="h-1.5"
                          barClassName="bg-[linear-gradient(90deg,var(--primary),#c084fc)]"
                          style={{ background: c.category.color }}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="size-4 text-[#c4b5fd]" /> People to follow
                </CardTitle>
                <CardDescription>Members climbing in the same arena.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {suggestions.length === 0 ? (
                <p className="text-sm text-muted">You&apos;re following everyone already. Explore the full directory.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {suggestions.map((p) => (
                    <li key={p.profile.id} className="flex items-center gap-3">
                      <Link href={`/@${p.profile.username}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                        <Avatar name={p.profile.displayName} avatarUrl={p.profile.avatarUrl} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                            {p.profile.displayName} {p.profile.isDemo ? <DemoBadge /> : null}
                          </span>
                          <span className="block truncate text-[11px] text-faint">
                            Lv {p.profile.level} · {compactNumber(p.profile.verifiedXp)} verified XP
                          </span>
                        </span>
                      </Link>
                      <FollowButton username={p.profile.username} initialFollowing={Boolean(p.isFollowing)} />
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
                <Link href="/discover">
                  Discover more people <ArrowRight />
                </Link>
              </Button>
            </CardContent>
          </Card>

          {featured[0] ? (
            <Card className="relative overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-25"
                style={{ background: `linear-gradient(135deg, ${featured[0].avatarColor}, transparent)` }}
              />
              <CardHeader className="relative">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-faint">Famous people</p>
                <CardTitle className="flex items-center gap-2">
                  {featured[0].name} <Sparkles className="size-4 text-warning" />
                </CardTitle>
                <CardDescription>{featured[0].headline}</CardDescription>
              </CardHeader>
              <CardContent className="relative">
                <p className="text-xs leading-relaxed text-muted">
                  Estimated score: <span className="font-semibold text-foreground">{formatNumber(featured[0].estimatedXp)} XP</span> — an unofficial benchmark
                  based on publicly documented milestones, not verified by AVATAR.
                </p>
                <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
                  <Link href={`/people/${featured[0].slug}`}>
                    Explore their path <ArrowRight />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
