import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bot,
  CalendarRange,
  CheckCircle2,
  FileUp,
  Flame,
  Globe2,
  Lock,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import { getDb } from "@/server/db";
import { getPlatformSettings } from "@/server/services/settings";
import { getThresholds } from "@/server/services/levels";
import { listAchievementTypes, listCategories, listMissions } from "@/server/services/taxonomy";
import { getLeaderboard } from "@/server/services/leaderboards";
import { listPublicFigures } from "@/server/services/public-figures";
import { SCORE_DIMENSIONS } from "@/lib/xp";
import { LEVEL_MILESTONES, levelTitle } from "@/lib/levels";
import { countryFlag } from "@/lib/countries";
import { cn, compactNumber, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LevelRing } from "@/components/level-ring";
import { CategoryIcon } from "@/components/category-icon";
import { XpCalculator, type CalculatorType } from "@/components/public/xp-calculator";

const STEPS = [
  {
    icon: <FileUp className="size-5" />,
    title: "Submit with private evidence",
    body: "Describe what you did, when, and how it can be checked. Attach PDFs or images to a private bucket — files are validated by content, never shown publicly, and opened only through short-lived signed links.",
    tag: "Step 01",
  },
  {
    icon: <Bot className="size-5" />,
    title: "AI pre-assessment (advisory)",
    body: "A model scores difficulty, impact, consistency, originality and evidence quality to help reviewers triage. It flags gaps and risk signals. It never approves anything and never authenticates documents.",
    tag: "Step 02",
  },
  {
    icon: <UserCheck className="size-5" />,
    title: "A human reviewer decides",
    body: "A reviewer opens the evidence, checks it, sets the five scores and writes feedback. They can approve, reject or request more evidence. Nobody can review their own submission, and every action is audit-logged.",
    tag: "Step 03",
  },
  {
    icon: <ShieldCheck className="size-5" />,
    title: "Verified XP lands in the ledger",
    body: "On approval, XP = base XP × score ÷ 100 is written to an append-only ledger with an idempotency key. Levels, skills, category totals and leaderboards update instantly — and the award can never be silently duplicated or edited.",
    tag: "Step 04",
  },
];

export default async function LandingPage() {
  const db = await getDb();
  const [categories, types, thresholds, settings, board, figures, missions, stats, topSkillRows] = await Promise.all([
    listCategories(),
    listAchievementTypes(),
    getThresholds(db),
    getPlatformSettings(db),
    getLeaderboard({ scope: "global", metric: "verified", pageSize: 5 }),
    listPublicFigures({ featuredOnly: true, limit: 3 }),
    listMissions(),
    (async () => {
      const one = async (sql: string) => Number((await db.get<{ c: number }>(sql))?.c ?? 0);
      return {
        approved: await one("SELECT COUNT(*) AS c FROM achievements WHERE status = 'approved'"),
        verifiedXp: await one("SELECT COALESCE(SUM(amount), 0) AS c FROM xp_ledger WHERE verified = 1"),
        members: await one("SELECT COUNT(*) AS c FROM profiles WHERE onboarding_completed = 1"),
        figures: await one("SELECT COUNT(*) AS c FROM public_figures"),
        reviews: await one("SELECT COUNT(*) AS c FROM achievement_reviews WHERE reviewer_type = 'human'"),
      };
    })(),
    db.all<{ name: string; c: number }>(
      `SELECT s.name AS name, COUNT(*) AS c FROM user_skills us JOIN skills s ON s.id = us.skill_id WHERE us.xp > 0 GROUP BY s.id, s.name ORDER BY c DESC LIMIT 8`,
    ),
  ]);

  const heroEntry = board.entries[0] ?? null;
  const heroProgress =
    heroEntry && thresholds.length > 0
      ? (() => {
          const current = [...thresholds].reverse().find((t) => t.xpRequired <= heroEntry.verifiedXp) ?? thresholds[0];
          const next = thresholds.find((t) => t.level === current.level + 1);
          const span = next ? next.xpRequired - current.xpRequired : 1;
          const done = next ? heroEntry.verifiedXp - current.xpRequired : span;
          return { level: current.level, percent: Math.min(100, Math.max(0, (done / span) * 100)) };
        })()
      : null;

  const calculatorTypes: CalculatorType[] = types
    .filter((t) => t.active)
    .map((t) => {
      const cat = categories.find((c) => c.id === t.categoryId);
      return { id: t.id, name: t.name, baseXp: t.baseXp, categoryName: cat?.name ?? "General", categoryColor: cat?.color ?? "#8b5cf6" };
    });

  const daily = missions.filter((m) => m.kind === "daily").slice(0, 3);
  const weekly = missions.filter((m) => m.kind === "weekly").slice(0, 2);
  const weights = settings.xpWeights;
  const featuredFigures = figures.items.length > 0 ? figures.items : (await listPublicFigures({ limit: 3 })).items;

  return (
    <div className="overflow-hidden">
      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                               */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
        <div className="pointer-events-none absolute -top-32 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-40 size-72 rounded-full bg-accent/10 blur-3xl" />

        <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:pb-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" /> AVATAR · real-life achievement OS
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.6rem]">
              Real achievements.
              <br />
              <span className="text-gradient">Human-verified XP.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Turn degrees, shipped projects, races, first clients and quiet acts of consistency into a permanent, evidence-backed record of what you&apos;ve
              actually done. Every point is reviewed by a person before it counts.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  Start climbing — it&apos;s free <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/leaderboard">
                  <Trophy /> Explore the leaderboard
                </Link>
              </Button>
            </div>

            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" /> You start at Level 1 with 0 XP
              </span>
              <span className="inline-flex items-center gap-2">
                <Lock className="size-4 text-success" /> Evidence stays private
              </span>
              <span className="inline-flex items-center gap-2">
                <Scale className="size-4 text-success" /> No self-approval, no duplicates
              </span>
            </div>
          </div>

          {/* Hero visual — built from live leaderboard data */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-6 rounded-[2.2rem] bg-gradient-to-br from-primary/25 via-transparent to-accent/20 blur-2xl" />
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0c0a19] p-6 text-white shadow-[0_40px_80px_-30px_rgba(23,16,60,0.55)]">
              <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[#7c3aed]/40 blur-3xl" />
              <div className="relative flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white/75">
                  <Globe2 className="size-3" /> Global · Verified XP
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#34d399]/15 px-2.5 py-1 text-[11px] font-bold text-[#34d399]">
                  <ShieldCheck className="size-3" /> Leaderboard #1
                </span>
              </div>

              {heroEntry && heroProgress ? (
                <>
                  <div className="relative mt-6 flex items-center gap-4">
                    <LevelRing level={heroProgress.level} percent={heroProgress.percent} size={92} stroke={7} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-display text-xl font-bold">
                        <span className="truncate">{heroEntry.displayName}</span>
                        {heroEntry.isDemo ? (
                          <span className="rounded-full border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/70">
                            Demo
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs text-white/50">
                        @{heroEntry.username}
                        {heroEntry.countryCode ? ` · ${countryFlag(heroEntry.countryCode)} ${heroEntry.countryCode}` : ""}
                      </p>
                      <p className="mt-1.5 text-xs font-semibold text-[#c4b5fd]">{levelTitle(heroProgress.level)}</p>
                    </div>
                  </div>

                  <div className="relative mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Verified XP</p>
                        <p className="font-display text-4xl font-bold tracking-tight tabular-nums">{formatNumber(heroEntry.verifiedXp)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Approved</p>
                        <p className="font-display text-2xl font-bold tabular-nums">{heroEntry.achievements}</p>
                      </div>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee]" style={{ width: `${heroProgress.percent}%` }} />
                    </div>
                    <p className="mt-2 text-[11px] text-white/45">
                      {formatNumber(heroEntry.totalXp - heroEntry.verifiedXp)} XP from missions & adjustments is tracked separately from verified XP.
                    </p>
                  </div>

                  <div className="relative mt-4 grid grid-cols-3 gap-2">
                    {SCORE_DIMENSIONS.slice(0, 3).map((d) => (
                      <div key={d.key} className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2">
                        <p className="text-[9px] font-bold uppercase tracking-wider text-white/40">{d.label}</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-white/75">Reviewer scored</p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="relative mt-8 py-10 text-center text-sm text-white/60">
                  The first verified achievement on this instance will appear here.
                </div>
              )}

              <div className="relative mt-4 flex items-center gap-2 text-[11px] text-white/45">
                <Lock className="size-3.5 shrink-0 text-[#c4b5fd]" /> Evidence files are private and served only through expiring signed URLs.
              </div>
            </div>

            <div className="absolute -bottom-4 -left-3 hidden rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-card sm:flex sm:items-center sm:gap-2">
              <span className="grid size-8 place-items-center rounded-xl bg-success/12 text-success">
                <UserCheck className="size-4" />
              </span>
              <span>
                <span className="block text-xs font-bold">{formatNumber(stats.reviews)} human review actions</span>
                <span className="block text-[10px] text-faint">every decision audit-logged</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Live stats                                                         */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-border bg-background-soft">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
          <StatBlock icon={<Award />} value={formatNumber(stats.approved)} label="Human-verified achievements" />
          <StatBlock icon={<ShieldCheck />} value={compactNumber(stats.verifiedXp)} label="Verified XP in append-only ledger" />
          <StatBlock icon={<Users />} value={formatNumber(stats.members)} label="Members building their record" />
          <StatBlock icon={<Sparkles />} value={formatNumber(stats.figures)} label="Famous people profiled with sources" />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* How it works                                                       */}
      {/* ------------------------------------------------------------------ */}
      <section id="how-it-works" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">How verification works</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Proof in. Human review. XP out.</h2>
          <p className="mt-3 text-base leading-relaxed text-muted">
            Social platforms reward posting. AVATAR rewards doing. The pipeline is deliberately boring: evidence, a skeptical human, then immutable math.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((s, i) => (
            <div
              key={s.title}
              className={cn(
                "relative flex flex-col rounded-2xl border p-5",
                i === 2 ? "border-primary/30 bg-primary-soft" : "border-border bg-card shadow-card",
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cn("grid size-10 place-items-center rounded-xl", i === 2 ? "bg-primary text-white" : "bg-elevated text-primary")}>{s.icon}</span>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-faint">{s.tag}</span>
              </div>
              <h3 className="mt-4 font-display text-lg font-bold leading-snug">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3.5 text-sm shadow-card">
          <span className="mr-1 inline-flex items-center gap-2 font-semibold">
            <Scale className="size-4 text-primary" /> The scoring formula
          </span>
          {SCORE_DIMENSIONS.map((d, i) => (
            <span key={d.key} className="inline-flex items-center gap-2 text-muted">
              {i > 0 ? <span className="text-faint">+</span> : null}
              <span>
                {d.label} <span className="font-bold text-foreground">{weights[d.key]}%</span>
              </span>
            </span>
          ))}
          <span className="text-faint">→</span>
          <span className="font-semibold">
            XP = base XP × weighted score ÷ 100
          </span>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* XP engine + calculator                                             */}
      {/* ------------------------------------------------------------------ */}
      <section id="xp-engine" className="scroll-mt-24 border-y border-border bg-background-soft">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">The XP engine</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">No black boxes. Try the math.</h2>
              <p className="mt-3 text-base leading-relaxed text-muted">
                Every achievement type has a configurable base XP pool. Reviewers score five dimensions, weighted and rounded exactly as shown. Levels 1–100 follow a
                curve with published milestones; skills level separately on their own 1–20 track.
              </p>
            </div>
            <Button asChild variant="secondary">
              <Link href="/skills">
                Explore the skill tree <ArrowRight />
              </Link>
            </Button>
          </div>

          <div className="mt-10">
            <XpCalculator types={calculatorTypes} weights={weights} thresholds={thresholds} />
          </div>

          <div className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold">Level milestones</h3>
              <span className="text-xs text-muted">100 levels · interpolated between anchors · configurable by admins</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {LEVEL_MILESTONES.map(([level, xp]) => (
                <div key={level} className="rounded-xl border border-border bg-elevated/60 px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold">Level {level}</span>
                    <span className="text-[11px] font-semibold text-muted">{formatNumber(xp)} XP</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-faint">{levelTitle(level)}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4 text-xs text-muted">
              <TrendingUp className="size-3.5 text-primary" />
              <span className="font-semibold text-foreground">Separate tracks:</span>
              <Badge variant="success">Verified XP — approved achievements only</Badge>
              <Badge variant="secondary">Total XP — adds capped mission XP & admin adjustments</Badge>
              <span>Leaderboards default to verified XP and always show them separately.</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Categories                                                         */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Eight arenas</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">What counts as an achievement?</h2>
            <p className="mt-3 text-base leading-relaxed text-muted">
              Anything real and verifiable. Pick a category, choose the closest type, and let a reviewer judge the difficulty and impact — not the follower count.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link href="/leaderboard/category">
              Category leaderboards <ArrowRight />
            </Link>
          </Button>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => {
            const catTypes = types.filter((t) => t.categoryId === c.id && t.active);
            const min = catTypes.length ? Math.min(...catTypes.map((t) => t.baseXp)) : 0;
            const max = catTypes.length ? Math.max(...catTypes.map((t) => t.baseXp)) : 0;
            return (
              <div key={c.id} className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5">
                <div className="pointer-events-none absolute -right-10 -top-10 size-28 rounded-full opacity-[0.13] blur-2xl transition-opacity group-hover:opacity-25" style={{ backgroundColor: c.color }} />
                <div className="relative flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl" style={{ backgroundColor: `${c.color}1a`, color: c.color }}>
                    <CategoryIcon icon={c.icon} className="size-5" />
                  </span>
                  <span className="rounded-full border border-border bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                    {catTypes.length} type{catTypes.length === 1 ? "" : "s"}
                  </span>
                </div>
                <h3 className="relative mt-4 font-display text-lg font-bold">{c.name}</h3>
                <p className="relative mt-1.5 text-sm leading-relaxed text-muted">{c.description}</p>
                <p className="relative mt-4 text-xs font-semibold text-faint">
                  Base XP range: <span className="text-foreground">{formatNumber(min)} – {formatNumber(max)}</span>
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Leaderboard preview + missions                                     */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-border bg-background-soft">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Live standings</p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">Top of the global board</h2>
                <p className="mt-1.5 text-sm text-muted">Ranked by verified XP from human-approved achievements.</p>
              </div>
              <Button asChild variant="ghost" size="sm" className="shrink-0">
                <Link href="/leaderboard">
                  Full board <ArrowRight />
                </Link>
              </Button>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
              {board.entries.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">No verified XP on the board yet. Be the first.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {board.entries.map((e) => (
                    <li key={e.userId}>
                      <Link href={`/@${e.username}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-elevated/60">
                        <span
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-lg font-display text-sm font-bold tabular-nums",
                            e.rank === 1 ? "bg-warning/15 text-warning" : "bg-elevated text-muted",
                          )}
                        >
                          {e.rank}
                        </span>
                        <Avatar name={e.displayName} avatarUrl={e.avatarUrl} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                            {e.displayName} {e.isDemo ? <DemoBadge /> : null}
                          </span>
                          <span className="block truncate text-xs text-faint">
                            @{e.username}
                            {e.countryCode ? ` · ${countryFlag(e.countryCode)}` : ""} · Lv {e.level}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-display text-sm font-bold tabular-nums">{formatNumber(e.verifiedXp)}</span>
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-faint">verified XP</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {topSkillRows.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="font-semibold text-foreground">Skills people are levelling:</span>
                {topSkillRows.map((s) => (
                  <span key={s.name} className="rounded-full border border-border bg-card px-2.5 py-1 font-medium">
                    {s.name} <span className="text-faint">· {s.c}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Momentum</p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">Daily &amp; weekly missions</h2>
                <p className="mt-1.5 text-sm text-muted">Small, capped nudges between verified achievements. Never counted as verified XP.</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              {daily.map((m) => (
                <div key={m.id} className="flex items-start gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-card">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning/12 text-warning">
                    <Flame className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug">{m.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{m.description}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">+{m.xpReward} XP</span>
                </div>
              ))}
              {weekly.map((m) => (
                <div key={m.id} className="flex items-start gap-3 rounded-2xl border border-dashed border-line-strong bg-background-soft px-4 py-3.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
                    <CalendarRange className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold leading-snug">
                      <Target className="size-3.5 text-faint" /> {m.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{m.description}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">+{m.xpReward} XP</span>
                </div>
              ))}
              <div className="mt-1 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-card">
                <p className="text-xs leading-relaxed text-muted">
                  Mission XP is capped and shown separately from verified XP. Completing missions levels you up overall — it doesn&apos;t inflate your verified
                  standing.
                </p>
                <Button asChild size="sm" variant="secondary" className="shrink-0">
                  <Link href="/missions">Open board</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Famous people                                                      */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Benchmarks, not members</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">See how greatness stacks up</h2>
            <p className="mt-3 text-base leading-relaxed text-muted">
              Curated profiles of famous people map publicly documented milestones onto AVATAR&apos;s XP scale. Every score is an unofficial estimate with cited
              sources — clearly labelled, never mixed into member leaderboards.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link href="/people">
              Browse all profiles <ArrowRight />
            </Link>
          </Button>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {featuredFigures.map((f) => (
            <Link
              key={f.id}
              href={`/people/${f.slug}`}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5"
            >
              <div className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full opacity-20 blur-2xl" style={{ backgroundColor: f.avatarColor }} />
              <div className="relative flex items-start gap-3">
                <span
                  className="grid size-12 shrink-0 place-items-center rounded-full font-display text-base font-bold text-white"
                  style={{ background: `linear-gradient(135deg, ${f.avatarColor}, #1e1b4b)` }}
                >
                  {f.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-bold">{f.name}</p>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted">{f.headline}</p>
                </div>
              </div>
              <div className="relative mt-4 flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary">{f.category}</Badge>
                {f.countryCode ? <Badge variant="outline">{countryFlag(f.countryCode)} {f.countryCode}</Badge> : null}
                <Badge variant="gold">Estimated score</Badge>
              </div>
              <div className="relative mt-4 flex items-end justify-between gap-2 border-t border-border pt-4">
                <div>
                  <p className="font-display text-2xl font-bold tabular-nums">~{formatNumber(f.estimatedXp)} XP</p>
                  <p className="text-[11px] text-faint">Unofficial estimate · not a member</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  View milestones <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Trust                                                              */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-t border-border bg-background-soft">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Built to be trusted</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">The boring parts done properly</h2>
            <p className="mt-3 text-base leading-relaxed text-muted">
              A progress platform is only as good as its integrity. These constraints are enforced in the database and API, not just promised on a page.
            </p>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: <Lock className="size-5" />,
                title: "Private-by-default evidence",
                body: "PDF, JPG, PNG and WebP are checked by magic bytes, size-limited and stored in a private bucket. Signed URLs expire in two minutes and are only issued to the owner and authorised reviewers.",
              },
              {
                icon: <ShieldCheck className="size-5" />,
                title: "Append-only XP ledger",
                body: "Ledger rows can be inserted but never updated or deleted (enforced by triggers). Idempotency keys and a one-award-per-achievement rule make duplicates impossible.",
              },
              {
                icon: <Scale className="size-5" />,
                title: "No self-approval",
                body: "Reviewers cannot start, approve, reject or annotate their own submissions. Approvals also require a verified reviewer role checked on the server for every request.",
              },
              {
                icon: <Bot className="size-5" />,
                title: "AI assists, never decides",
                body: "Pre-assessments are stored with the reviewer type 'ai' and can only recommend. No code path lets an AI score change status or write XP.",
              },
              {
                icon: <Users className="size-5" />,
                title: "Social with guardrails",
                body: "Reports go to human moderators, blocking hides interaction both ways, comments and reactions can be turned off per profile, and all moderation actions are audit-logged.",
              },
              {
                icon: <TrendingUp className="size-5" />,
                title: "Honest rankings",
                body: "Verified XP (approved achievements only) is the default board metric. Mission XP and admin adjustments are capped, unverified and always reported separately.",
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">{item.icon}</span>
                <h3 className="mt-4 font-display text-base font-bold">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Final CTA                                                          */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="relative overflow-hidden rounded-3xl bg-[#0c0a19] px-6 py-12 text-white sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -left-20 -top-24 size-80 rounded-full bg-[#7c3aed]/40 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 right-0 size-80 rounded-full bg-[#0891b2]/30 blur-3xl" />
          <div className="relative grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Your record starts empty</p>
              <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                You begin at Level 1 with 0 XP. What you do next is up to you.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-white/65">
                Pick one thing you&apos;ve finished that you&apos;re proud of. Write down what you did, attach the proof, and let a reviewer turn it into verified XP.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg" className="bg-white text-[#17142a] shadow-none hover:bg-white/90">
                  <Link href="/register">
                    Create your free account <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/20 bg-white/[0.04] text-white hover:bg-white/10">
                  <Link href="/people">See benchmark profiles</Link>
                </Button>
              </div>
            </div>
            <ul className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm">
              {[
                "Free while in beta — no follower counts for sale",
                "You own your data: export or delete your account anytime",
                "Every XP award traceable to a human reviewer and a ledger entry",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5 text-white/75">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#34d399]" /> {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

function StatBlock({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary [&_svg]:size-5">{icon}</span>
      <div className="min-w-0">
        <p className="font-display text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{value}</p>
        <p className="text-xs leading-snug text-muted">{label}</p>
      </div>
    </div>
  );
}
