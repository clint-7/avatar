import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Clock,
  GitFork,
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
import { LEVEL_MILESTONES, levelProgress, levelTitle } from "@/lib/levels";
import { getCategoryBreakdown, getUserSkills } from "@/server/services/profiles";
import { listOwnAchievements } from "@/server/services/achievements";
import { getMissionBoard } from "@/server/services/missions";
import { getRankNeighbor, getUserRankSummary } from "@/server/services/leaderboards";
import { listXpEntries } from "@/server/services/xp";
import { suggestedPeople } from "@/server/services/social";
import { listFeaturedFigures } from "@/server/services/public-figures";
import { getSkillTreeForUser } from "@/server/services/skill-tree";
import { avatarTier, nextAvatarTier } from "@/lib/avatar";
import { countryFlag, countryName } from "@/lib/countries";
import type { XpEntry } from "@/lib/types";
import { cn, formatNumber, relativeTime } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { EmptyState, StatCard } from "@/components/ui/empty-state";
import { CategoryIcon } from "@/components/category-icon";
import { StatusBadge } from "@/components/status-badge";
import { AchievementCard } from "@/components/achievement-card";
import { FollowButton } from "@/components/social/follow-button";
import { DashboardHero } from "@/components/dashboard/dashboard-hero";
import { SkillTree } from "@/components/skills/skill-tree";
import { Reveal } from "@/components/motion/reveal";
import { AnimatedBar } from "@/components/motion/animated-bar";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const db = await getDb();
  const [thresholds, rank, skills, categoryXp, achievements, ledger, board, suggestions, featured, neighbor, skillTree] = await Promise.all([
    getThresholds(db),
    getUserRankSummary(user.id),
    getUserSkills(user.id),
    getCategoryBreakdown(user.id),
    listOwnAchievements(user.id),
    listXpEntries(user.id, 12),
    getMissionBoard(user),
    suggestedPeople(user.id, 3),
    listFeaturedFigures(1),
    getRankNeighbor(user.id),
    getSkillTreeForUser(user.id),
  ]);

  const progress = levelProgress(user.totalXp, thresholds);
  const approved = achievements
    .filter((a) => a.status === "approved")
    .sort((a, b) => (b.approvedAt ?? "").localeCompare(a.approvedAt ?? ""));
  const pending = achievements.filter((a) => ["submitted", "under_review", "more_evidence_requested"].includes(a.status));
  const inReview = achievements.filter((a) => a.status === "submitted" || a.status === "under_review");
  const needsAction = achievements.filter((a) => a.status === "more_evidence_requested");
  const topCategories = categoryXp.filter((c) => c.xp > 0).slice(0, 5);
  const missionDone = board.daily.filter((m) => m.status === "completed").length;

  const tier = avatarTier(progress.level);
  const nextTier = nextAvatarTier(progress.level);
  const nextAnchorRow = LEVEL_MILESTONES.find(([level, xp]) => level > progress.level && xp > user.totalXp);
  const nextAnchor = nextAnchorRow ? { level: nextAnchorRow[0], xp: nextAnchorRow[1], remaining: Math.max(0, nextAnchorRow[1] - user.totalXp) } : null;
  const nextTitle = progress.nextLevel !== null ? levelTitle(progress.nextLevel) : null;
  const countryLabel = user.countryCode ? `${countryFlag(user.countryCode)} ${countryName(user.countryCode)}` : null;

  return (
    <div className="space-y-6">
      {/* 1–3 · Identity, level + XP, next milestone */}
      <Reveal>
        <DashboardHero
          user={{
            username: user.username,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            level: user.level,
            totalXp: user.totalXp,
            verifiedXp: user.verifiedXp,
            countryCode: user.countryCode ?? null,
            isDemo: user.isDemo,
          }}
          progress={progress}
          title={levelTitle(progress.level)}
          nextTitle={nextTitle}
          tier={tier}
          nextTier={nextTier}
          nextAnchor={nextAnchor}
          rank={{
            globalRank: rank?.globalVerified.rank ?? null,
            globalTotal: rank?.globalVerified.totalRanked ?? 0,
            countryRank: rank?.countryVerified?.rank ?? null,
            countryLabel,
          }}
          neighbor={neighbor}
          counts={{ approved: approved.length, inReview: inReview.length }}
        />
      </Reveal>

      {needsAction.length > 0 ? (
        <Alert
          tone="warning"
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

      {/* 4 + 6 · Recently earned achievements + missions */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Reveal delay={0.06} className="xl:col-span-2">
          <section aria-labelledby="recent-achievements" className="card-surface flex h-full flex-col rounded-[1.75rem] p-5 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Recently earned</p>
                <h2 id="recent-achievements" className="mt-1 font-display text-xl font-bold tracking-tight">
                  Verified achievements
                </h2>
                <p className="mt-1 text-sm text-muted">The human-approved wins that minted your verified XP.</p>
              </div>
              <Button asChild variant="ghost" size="sm" className="shrink-0">
                <Link href="/achievements">
                  View all <ArrowRight />
                </Link>
              </Button>
            </div>

            {approved.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {approved.slice(0, 4).map((a) => (
                  <AchievementCard key={a.id} achievement={a} showAuthor={false} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Award />}
                title="No verified achievements yet"
                description="Document something real you've done — a degree, a finished project, a race, a first client. A reviewer verifies it and awards XP."
                action={
                  <Button asChild>
                    <Link href="/achievements/new">
                      <Plus /> Submit your first achievement
                    </Link>
                  </Button>
                }
              />
            )}

            {pending.length > 0 ? (
              <div className="mt-5 border-t border-border pt-4">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-faint">
                  <Clock className="size-3.5" /> In the pipeline
                </p>
                <ul className="flex flex-col gap-1">
                  {pending.slice(0, 3).map((a) => (
                    <li key={a.id}>
                      <Link
                        href={`/achievements/${a.id}`}
                        className="group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-elevated/60"
                      >
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-lg"
                          style={{ backgroundColor: `${a.category?.color ?? "#8b5cf6"}1f`, color: a.category?.color ?? "#8b5cf6" }}
                        >
                          <CategoryIcon icon={a.category?.icon ?? "sparkles"} className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold group-hover:text-white">{a.title}</span>
                          <span className="block truncate text-[11px] text-faint">
                            {a.category?.name} · submitted {relativeTime(a.submittedAt)}
                          </span>
                        </span>
                        <StatusBadge status={a.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </Reveal>

        <Reveal delay={0.12}>
          <section
            aria-labelledby="today-missions"
            className="relative flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-[#38bdf8]/15 bg-[linear-gradient(160deg,rgba(16,32,52,0.75),rgba(11,11,24,0.92))] p-5 sm:p-6"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 size-52 rounded-full bg-[#38bdf8]/15 blur-3xl" />
            <div className="relative mb-4 flex items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#7dd3fc]">
                  <Target className="size-3.5" /> Today&apos;s missions
                </p>
                <h2 id="today-missions" className="mt-1 font-display text-xl font-bold tracking-tight">
                  {missionDone}/{board.daily.length} done
                </h2>
              </div>
              <Badge variant="secondary">{board.periods.day}</Badge>
            </div>

            <div className="relative">
              <AnimatedBar
                value={(missionDone / Math.max(1, board.daily.length)) * 100}
                className="h-1.5 bg-black/40"
                barClassName="bg-[linear-gradient(90deg,#0ea5e9,#7dd3fc)] shadow-none"
                label="Daily missions completed"
              />
              <p className="mt-1.5 text-[11px] text-faint">
                {formatNumber(board.dailyEarned)}/{formatNumber(board.dailyCap)} daily XP earned · {formatNumber(board.dailyRemaining)} remaining
              </p>
            </div>

            <ul className="relative mt-4 flex flex-1 flex-col gap-2">
              {board.daily.map((m) => (
                <li
                  key={m.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 transition-colors",
                    m.status === "completed" ? "border-emerald-400/15 bg-emerald-400/[0.06]" : "border-white/8 bg-black/25",
                  )}
                >
                  {m.status === "completed" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="size-4 shrink-0 text-faint" />
                  )}
                  <span className={cn("min-w-0 flex-1", m.status === "completed" && "opacity-60")}>
                    <span className={cn("block truncate text-[13px] font-semibold", m.status === "completed" && "line-through")}>{m.mission.title}</span>
                    {m.mission.requiresProof && m.status !== "completed" ? (
                      <span className="block truncate text-[10px] text-faint">Needs a short proof note</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-xs font-bold tabular-nums text-[#7dd3fc]">+{m.xpAwarded || m.mission.xpReward} XP</span>
                </li>
              ))}
            </ul>

            <div className="relative mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-faint">
                <span>Weekly missions</span>
                <span className="tabular-nums">
                  {formatNumber(board.weeklyEarned)}/{formatNumber(board.weeklyCap)} XP
                </span>
              </div>
              <Progress value={(board.weeklyEarned / Math.max(1, board.weeklyCap)) * 100} className="h-1.5" barClassName="bg-[linear-gradient(90deg,#0ea5e9,#7dd3fc)]" />
            </div>
            <Button asChild variant="secondary" size="sm" className="relative mt-4 w-full">
              <Link href="/missions">
                Open mission board <ArrowRight />
              </Link>
            </Button>
          </section>
        </Reveal>
      </div>

      {/* 5 · Skill progression constellation */}
      <Reveal delay={0.06}>
        <section aria-labelledby="skill-progression" className="card-surface rounded-[1.75rem] p-5 sm:p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">
                <GitFork className="size-3.5" /> Skill progression
              </p>
              <h2 id="skill-progression" className="mt-1 font-display text-2xl font-bold tracking-tight">
                Your skill constellation
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Skills level up separately from your overall level. Select any node to see its XP curve, milestones and the verified achievements behind it.
              </p>
            </div>
            <Button asChild variant="secondary" size="sm" className="shrink-0">
              <Link href="/skills">
                Open full skill tree <ArrowRight />
              </Link>
            </Button>
          </div>
          <SkillTree
            skills={skillTree}
            core={{ level: progress.level, name: user.displayName, avatarUrl: user.avatarUrl }}
          />
        </section>
      </Reveal>

      {/* 7 + 8 · Leaderboard position + growth timeline */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Reveal delay={0.06} className="flex flex-col gap-5">
          <RankPositionCard
            rank={rank}
            neighbor={neighbor}
            countryLabel={countryLabel}
            countryRank={rank?.countryVerified?.rank ?? null}
            verifiedXp={user.verifiedXp}
          />
          <section aria-labelledby="category-focus" className="card-surface rounded-[1.75rem] p-5 sm:p-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Category focus</p>
            <h2 id="category-focus" className="mt-1 font-display text-lg font-bold tracking-tight">
              Where your verified XP comes from
            </h2>
            {topCategories.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Once your achievements are approved, your strongest categories appear here.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3.5">
                {topCategories.map((c) => {
                  const max = topCategories[0].xp || 1;
                  return (
                    <li key={c.category.id}>
                      <div className="mb-1.5 flex items-center justify-between text-[13px]">
                        <span className="flex items-center gap-1.5 font-medium">
                          <CategoryIcon icon={c.category.icon} className="size-3.5" style={{ color: c.category.color }} />
                          {c.category.name}
                        </span>
                        <span className="tabular-nums text-muted">{formatNumber(c.xp)} XP</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(4, (c.xp / max) * 100)}%`, background: `linear-gradient(90deg, ${c.category.color}99, ${c.category.color})` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-4 flex items-center gap-1.5 text-[11px] text-faint">
              <Sparkles className="size-3" /> {skills.length} skills tracked · {formatNumber(skills.reduce((sum, s) => sum + s.xp, 0))} total skill XP
            </p>
          </section>
        </Reveal>

        <Reveal delay={0.12} className="xl:col-span-2">
          <GrowthTimeline entries={ledger} approvedCount={approved.length} />
        </Reveal>
      </div>

      {/* Discover more */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Reveal delay={0.06}>
          <section aria-labelledby="people-to-follow" className="card-surface h-full rounded-[1.75rem] p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">
                  <UserPlus className="size-3.5" /> Discover people
                </p>
                <h2 id="people-to-follow" className="mt-1 font-display text-lg font-bold tracking-tight">
                  Members climbing in your orbit
                </h2>
              </div>
            </div>
            {suggestions.length === 0 ? (
              <p className="text-sm text-muted">You&apos;re following everyone already. Explore the full directory.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {suggestions.map((p) => (
                  <li key={p.profile.id} className="flex items-center gap-3">
                    <Link href={`/@${p.profile.username}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar name={p.profile.displayName} avatarUrl={p.profile.avatarUrl} size="md" ring />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                          {p.profile.displayName} {p.profile.isDemo ? <DemoBadge /> : null}
                        </span>
                        <span className="block truncate text-[11px] text-faint">
                          Lv {p.profile.level} · {formatNumber(p.profile.verifiedXp)} verified XP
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
          </section>
        </Reveal>

        {featured[0] ? (
          <Reveal delay={0.12}>
            <section className="relative h-full overflow-hidden rounded-[1.75rem] border border-white/8 bg-[linear-gradient(160deg,rgba(30,24,12,0.65),rgba(11,11,24,0.94))] p-5 sm:p-6">
              <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-amber-300/15 blur-3xl" />
              <div className="relative flex h-full flex-col">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200/80">Benchmark profile</p>
                <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-bold tracking-tight">
                  {featured[0].name} <Sparkles className="size-4 text-amber-300" />
                </h2>
                <p className="mt-1 text-sm text-muted">{featured[0].headline}</p>
                <p className="mt-4 text-sm leading-relaxed text-muted">
                  Estimated score:{" "}
                  <span className="font-display text-lg font-bold text-foreground">{formatNumber(featured[0].estimatedXp)} XP</span> — an unofficial benchmark
                  based on publicly documented milestones, not verified by AVATAR and never mixed into member rankings.
                </p>
                <Button asChild variant="secondary" size="sm" className="mt-5 w-full sm:w-auto sm:self-start">
                  <Link href={`/people/${featured[0].slug}`}>
                    Explore their path <ArrowRight />
                  </Link>
                </Button>
              </div>
            </section>
          </Reveal>
        ) : null}
      </div>

      {/* Compact stats for scanning */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Approved" value={approved.length} hint="Human-verified achievements" icon={<Award />} tone="violet" />
        <StatCard label="In review" value={inReview.length} hint="Waiting on a reviewer" icon={<Clock />} tone="amber" />
        <StatCard
          label="Total XP"
          value={formatNumber(user.totalXp)}
          hint={`Next: ${progress.isMax ? "Max level" : `${formatNumber(progress.xpNeeded)} XP to Lv ${progress.nextLevel}`}`}
          icon={<TrendingUp />}
          tone="cyan"
        />
        <StatCard label="Verified XP" value={formatNumber(user.verifiedXp)} hint="From approved achievements only" icon={<ShieldCheck />} tone="emerald" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Leaderboard position
// ---------------------------------------------------------------------------

function RankPositionCard({
  rank,
  neighbor,
  countryLabel,
  countryRank,
  verifiedXp,
}: {
  rank: Awaited<ReturnType<typeof getUserRankSummary>>;
  neighbor: Awaited<ReturnType<typeof getRankNeighbor>>;
  countryLabel: string | null;
  countryRank: number | null;
  verifiedXp: number;
}) {
  const globalRank = rank?.globalVerified.rank ?? null;
  const totalRanked = rank?.globalVerified.totalRanked ?? 0;
  return (
    <section
      aria-labelledby="leaderboard-position"
      className="relative overflow-hidden rounded-[1.75rem] border border-amber-300/15 bg-[linear-gradient(160deg,rgba(34,26,10,0.72),rgba(11,11,24,0.94))] p-5 sm:p-6"
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-20 size-56 rounded-full bg-amber-300/10 blur-3xl" />
      <div className="relative">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200/80">
          <Trophy className="size-3.5" /> Leaderboard position
        </p>
        <h2 id="leaderboard-position" className="mt-1 font-display text-lg font-bold tracking-tight">
          Global verified standing
        </h2>
        {globalRank ? (
          <>
            <div className="mt-3 flex items-end gap-3">
              <span className="font-display text-6xl font-bold leading-none tracking-tight text-gradient-gold">#{globalRank}</span>
              <span className="pb-1.5 text-xs leading-snug text-muted">
                of {formatNumber(totalRanked)} ranked
                <br />
                {formatNumber(verifiedXp)} verified XP
              </span>
            </div>
            {countryRank && countryLabel ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-xs font-semibold text-foreground/85">
                #{countryRank} in {countryLabel}
              </p>
            ) : null}
            {neighbor ? (
              <div className="mt-4 rounded-2xl border border-white/8 bg-black/25 p-3">
                <p className="text-[11px] text-faint">Next rung up</p>
                <div className="mt-2 flex items-center gap-2.5">
                  <Avatar name={neighbor.displayName} avatarUrl={neighbor.avatarUrl} size="sm" />
                  <Link href={`/@${neighbor.username}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block truncate text-[13px] font-semibold">{neighbor.displayName}</span>
                    <span className="block truncate text-[11px] text-faint">@{neighbor.username}</span>
                  </Link>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-muted">
                  <span className="font-display text-sm font-bold text-amber-200">{formatNumber(neighbor.gap)} verified XP</span> stands between you and passing
                  them.
                </p>
              </div>
            ) : (
              <p className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-relaxed text-amber-100/90">
                You are at the top of the verified board. Keep documenting achievements to stay there.
              </p>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            You don&apos;t hold a public verified rank yet. Approved achievements add verified XP and place you on the global board
            {totalRanked > 0 ? `, where ${formatNumber(totalRanked)} members are currently ranked.` : "."}
          </p>
        )}
        <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
          <Link href="/leaderboard">
            View leaderboard <ArrowRight />
          </Link>
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Growth timeline (append-only XP ledger)
// ---------------------------------------------------------------------------

function timelineIcon(entry: XpEntry) {
  if (entry.kind === "achievement") return <Award className="size-3.5" />;
  if (entry.kind === "mission") return <Target className="size-3.5" />;
  return <ShieldCheck className="size-3.5" />;
}

const TIMELINE_TONES: Record<string, string> = {
  achievement: "border-[#a78bfa]/45 bg-[#a78bfa]/15 text-[#c4b5fd]",
  mission: "border-[#38bdf8]/45 bg-[#38bdf8]/12 text-[#7dd3fc]",
  admin_adjustment: "border-amber-300/45 bg-amber-300/12 text-amber-200",
};

function GrowthTimeline({ entries, approvedCount }: { entries: XpEntry[]; approvedCount: number }) {
  return (
    <section aria-labelledby="growth-timeline" className="card-surface flex h-full flex-col rounded-[1.75rem] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Personal growth timeline</p>
          <h2 id="growth-timeline" className="mt-1 font-display text-xl font-bold tracking-tight">
            Recent activity
          </h2>
          <p className="mt-1 text-sm text-muted">
            Append-only XP history — {approvedCount} verified achievement{approvedCount === 1 ? "" : "s"} and every mission on the ledger. Nothing here is ever edited or deleted.
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center">
          <Sparkles className="size-5 text-faint" />
          <p className="mt-2 text-sm font-semibold">Your timeline starts with your first verified achievement</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
            No XP yet. Approved achievements are the only way to earn verified XP — missions add a small, clearly-labelled unverified boost.
          </p>
        </div>
      ) : (
        <ol className="relative flex flex-1 flex-col">
          <span aria-hidden="true" className="absolute bottom-4 left-[15px] top-3 w-px bg-[linear-gradient(180deg,rgba(167,139,250,0.55),rgba(255,255,255,0.08)_70%,transparent)]" />
          {entries.map((entry) => {
            const href = entry.kind === "achievement" && entry.sourceId ? `/achievements/${entry.sourceId}` : null;
            const inner = (
              <>
                <span className={cn("relative z-10 grid size-8 shrink-0 place-items-center rounded-full border", TIMELINE_TONES[entry.kind] ?? TIMELINE_TONES.admin_adjustment)}>
                  {timelineIcon(entry)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{entry.description || "XP entry"}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-faint">
                    <span>{relativeTime(entry.createdAt)}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.1em]",
                        entry.verified ? "bg-emerald-400/12 text-emerald-300" : "bg-white/8 text-muted",
                      )}
                    >
                      {entry.verified ? "Verified" : entry.kind === "mission" ? "Mission · unverified" : "Adjustment · unverified"}
                    </span>
                  </span>
                </span>
                <span className={cn("shrink-0 font-display text-sm font-bold tabular-nums", entry.amount >= 0 ? "text-emerald-300" : "text-rose-300")}>
                  {entry.amount >= 0 ? "+" : ""}
                  {formatNumber(entry.amount)}
                </span>
              </>
            );
            return (
              <li key={entry.id} className="relative">
                {href ? (
                  <Link href={href} className="group flex items-center gap-3 rounded-xl py-2.5 pl-0 pr-1 transition-colors hover:bg-white/[0.035]">
                    {inner}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 py-2.5 pl-0 pr-1">{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
