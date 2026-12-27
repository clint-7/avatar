import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  FolderKanban,
  Search,
  SearchX,
  Sparkles,
  Star,
  Trophy,
  UserRoundSearch,
  Users,
} from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { searchEverything } from "@/server/services/social";
import { listCategories } from "@/server/services/taxonomy";
import { listPublicFigures } from "@/server/services/public-figures";
import { getLeaderboard } from "@/server/services/leaderboards";
import { countryFlag, countryName } from "@/lib/countries";
import { formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/category-icon";
import { AchievementCard } from "@/components/achievement-card";
import { FollowButton } from "@/components/social/follow-button";

export const metadata: Metadata = {
  title: "Search",
  description: "Search members, human-verified achievements, benchmark profiles, categories and skills on AVATAR.",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const viewer = await getSessionUser();
  const results = await searchEverything(q, viewer?.id ?? null);
  const searched = q.length >= 2;
  const totalResults =
    results.people.length + results.achievements.length + results.figures.length + results.categories.length + results.skills.length;

  const [categories, featuredFigures, topMembers] = searched
    ? [null, null, null]
    : await Promise.all([
        listCategories(),
        listPublicFigures({ featuredOnly: true, limit: 4 }),
        getLeaderboard({ scope: "global", metric: "verified", pageSize: 4 }),
      ]);

  return (
    <div>
      {/* Search hero */}
      <section className="relative overflow-hidden border-b border-border bg-background-soft">
        <div className="pointer-events-none absolute -top-24 left-1/2 size-96 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative mx-auto w-full max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
            <Search className="size-3.5" /> Search AVATAR
          </span>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">Find people, proof and benchmarks</h1>
          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">
            Search verified member achievements, real people building their record, curated benchmark profiles, the eight categories and every skill on the tree.
          </p>

          <form action="/search" method="get" role="search" className="mx-auto mt-7 flex max-w-2xl flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input
                type="search"
                name="q"
                defaultValue={q}
                autoFocus={!q}
                placeholder="Try “marathon”, “research”, “design” or a username…"
                aria-label="Search AVATAR"
                className="h-12 w-full rounded-xl border border-border bg-card pl-11 pr-4 text-[15px] shadow-sm placeholder:text-faint focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              />
            </div>
            <Button type="submit" size="lg">
              Search
            </Button>
          </form>
          <p className="mt-3 text-xs text-faint">Type at least two characters. Only public, approved content is searchable.</p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        {!searched ? (
          <div className="flex flex-col gap-10">
            {q.length === 1 ? (
              <p className="rounded-2xl border border-warning/25 bg-warning/10 px-4 py-3 text-sm text-muted">
                Keep typing — searches need at least two characters.
              </p>
            ) : null}

            {categories ? (
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                  <FolderKanban className="size-4 text-primary" /> Browse by category
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {categories.map((c) => (
                    <Link
                      key={c.id}
                      href={`/leaderboard/category?scopeKey=${c.id}`}
                      className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${c.color}1a`, color: c.color }}>
                        <CategoryIcon icon={c.icon} className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{c.name}</span>
                        <span className="block truncate text-[11px] text-faint">Category leaderboard</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-8 lg:grid-cols-2">
              {topMembers ? (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                      <Trophy className="size-4 text-primary" /> Top verified members
                    </h2>
                    <Link href="/leaderboard" className="text-xs font-semibold text-primary hover:underline">
                      Full leaderboard
                    </Link>
                  </div>
                  <div className="mt-4 flex flex-col gap-2">
                    {topMembers.entries.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
                        No verified members yet.
                      </p>
                    ) : (
                      topMembers.entries.map((e) => (
                        <Link
                          key={e.userId}
                          href={`/@${e.username}`}
                          className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3 shadow-card transition-colors hover:border-line-strong"
                        >
                          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-elevated font-display text-xs font-bold tabular-nums text-muted">
                            {e.rank}
                          </span>
                          <Avatar name={e.displayName} avatarUrl={e.avatarUrl} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                              {e.displayName} {e.isDemo ? <DemoBadge /> : null}
                            </span>
                            <span className="block truncate text-xs text-faint">
                              @{e.username} · Level {e.level}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-display text-sm font-bold tabular-nums">{formatNumber(e.verifiedXp)}</span>
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-faint">verified XP</span>
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              ) : null}

              {featuredFigures ? (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                      <Star className="size-4 text-primary" /> Benchmark profiles
                    </h2>
                    <Link href="/people" className="text-xs font-semibold text-primary hover:underline">
                      All profiles
                    </Link>
                  </div>
                  <div className="mt-4 flex flex-col gap-2">
                    {featuredFigures.items.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
                        No benchmark profiles yet.
                      </p>
                    ) : (
                      featuredFigures.items.map((f) => (
                        <Link
                          key={f.id}
                          href={`/people/${f.slug}`}
                          className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3 shadow-card transition-colors hover:border-line-strong"
                        >
                          <span
                            className="grid size-9 shrink-0 place-items-center rounded-full font-display text-xs font-bold text-white"
                            style={{ background: `linear-gradient(135deg, ${f.avatarColor}, #1e1b4b)` }}
                          >
                            {f.name
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((p) => p[0])
                              .join("")}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{f.name}</span>
                            <span className="block truncate text-xs text-faint">{f.category}</span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-display text-sm font-bold tabular-nums">~{formatNumber(f.estimatedXp)}</span>
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-faint">estimated XP</span>
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">
                <span className="font-semibold text-foreground">{totalResults}</span> result{totalResults === 1 ? "" : "s"} for{" "}
                <span className="font-semibold text-foreground">“{results.query}”</span>
              </p>
              <Link href="/search" className="text-xs font-semibold text-primary hover:underline">
                Clear search
              </Link>
            </div>

            {totalResults === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-card px-6 py-16 text-center">
                <SearchX className="mb-3 size-6 text-faint" />
                <h2 className="font-display text-lg font-bold">Nothing matched “{results.query}”</h2>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
                  Search looks at public member profiles, titles and descriptions of human-approved achievements, benchmark profiles, categories and skills. Check the
                  spelling or try a broader word.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/people">Browse benchmark profiles</Link>
                  </Button>
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/leaderboard">Open leaderboard</Link>
                  </Button>
                </div>
              </div>
            ) : null}

            {/* People */}
            {results.people.length > 0 ? (
              <section>
                <div className="flex items-center gap-2">
                  <Users className="size-4 text-primary" />
                  <h2 className="font-display text-lg font-bold tracking-tight">Members</h2>
                  <Badge variant="secondary">{results.people.length}</Badge>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {results.people.map((p) => (
                    <div key={p.profile.id} className="flex flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
                      <div className="flex items-start gap-3">
                        <Link href={`/@${p.profile.username}`} className="shrink-0">
                          <Avatar name={p.profile.displayName} avatarUrl={p.profile.avatarUrl} size="lg" />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link href={`/@${p.profile.username}`} className="flex items-center gap-1.5 hover:underline">
                            <span className="truncate font-display text-base font-bold">{p.profile.displayName}</span>
                            {p.profile.isDemo ? <DemoBadge /> : null}
                          </Link>
                          <p className="truncate text-xs text-muted">
                            @{p.profile.username} · Level {p.profile.level}
                            {p.profile.countryCode ? ` · ${countryFlag(p.profile.countryCode)} ${countryName(p.profile.countryCode)}` : ""}
                          </p>
                          <p className="mt-1 text-xs text-faint">
                            <span className="font-semibold text-foreground tabular-nums">{formatNumber(p.profile.verifiedXp)}</span> verified XP ·{" "}
                            {p.approvedAchievements} approved
                          </p>
                        </div>
                      </div>
                      {p.profile.bio ? <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted">{p.profile.bio}</p> : null}
                      {p.skills.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {p.skills.slice(0, 4).map((s) => (
                            <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-elevated px-2.5 py-0.5 text-[11px] font-medium">
                              <span className="size-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                              {s.name} · Lv {s.level}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                        <Button asChild variant="secondary" size="sm">
                          <Link href={`/@${p.profile.username}`}>
                            <UserRoundSearch /> View profile
                          </Link>
                        </Button>
                        {viewer && viewer.id !== p.profile.id ? (
                          <FollowButton username={p.profile.username} initialFollowing={Boolean(p.isFollowing)} size="sm" className="ml-auto" />
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Achievements */}
            {results.achievements.length > 0 ? (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="size-4 text-primary" />
                    <h2 className="font-display text-lg font-bold tracking-tight">Verified achievements</h2>
                    <Badge variant="secondary">{results.achievements.length}</Badge>
                  </div>
                  <span className="text-xs text-faint">Human-approved &amp; public only</span>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {results.achievements.map((a) => (
                    <AchievementCard key={a.id} achievement={a} />
                  ))}
                </div>
              </section>
            ) : null}

            {/* Figures */}
            {results.figures.length > 0 ? (
              <section>
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  <h2 className="font-display text-lg font-bold tracking-tight">Benchmark profiles</h2>
                  <Badge variant="secondary">{results.figures.length}</Badge>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {results.figures.map((f) => (
                    <Link
                      key={f.id}
                      href={`/people/${f.slug}`}
                      className="group flex items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
                    >
                      <span
                        className="grid size-11 shrink-0 place-items-center rounded-2xl font-display text-sm font-bold text-white"
                        style={{ background: `linear-gradient(135deg, ${f.avatarColor}, #1e1b4b)` }}
                      >
                        {f.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0])
                          .join("")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-sm font-bold">{f.name}</span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted">{f.headline}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">{f.category}</Badge>
                          <span className="text-[11px] font-semibold tabular-nums text-faint">~{formatNumber(f.estimatedXp)} XP est.</span>
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Categories + skills */}
            {results.categories.length > 0 || results.skills.length > 0 ? (
              <section className="grid gap-6 sm:grid-cols-2">
                {results.categories.length > 0 ? (
                  <div>
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                      <FolderKanban className="size-4 text-primary" /> Categories
                    </h2>
                    <div className="mt-3 flex flex-col gap-2">
                      {results.categories.map((c) => (
                        <Link
                          key={c.id}
                          href={`/leaderboard/category?scopeKey=${c.id}`}
                          className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-card transition-colors hover:border-line-strong"
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: `${c.color}1a`, color: c.color }}>
                            <CategoryIcon icon={c.icon} className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</span>
                          <ArrowRight className="size-4 shrink-0 text-faint" />
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
                {results.skills.length > 0 ? (
                  <div>
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                      <Sparkles className="size-4 text-primary" /> Skills
                    </h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {results.skills.map((s) => (
                        <Link
                          key={s.id}
                          href={`/discover?skill=${s.id}`}
                          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium shadow-card transition-colors hover:border-line-strong"
                        >
                          <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.name}
                          <ArrowRight className="size-3.5 text-faint" />
                        </Link>
                      ))}
                    </div>
                    <p className="mt-2.5 text-xs text-faint">Skill results open member discovery filtered by that skill.</p>
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
