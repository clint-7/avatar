import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Award, EyeOff, GitCompareArrows, Lock, Search, ShieldCheck, Sparkles, Trophy, Users } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { compareUsers, type CompareSide } from "@/server/services/social";
import { discoverPeople } from "@/server/services/social";
import { isApiError } from "@/server/errors";
import { countryFlag, countryName } from "@/lib/countries";
import { cn, compactNumber, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/empty-state";
import { AchievementCard } from "@/components/achievement-card";

export const metadata: Metadata = { title: "Compare members" };

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const aName = (sp.a ?? user.username).trim().replace(/^@/, "").toLowerCase();
  const bName = (sp.b ?? "").trim().replace(/^@/, "").toLowerCase();
  const both = Boolean(aName && bName);

  let result: { a: CompareSide; b: CompareSide } | null = null;
  let error: string | null = null;
  if (both) {
    try {
      if (aName === bName) {
        error = "Pick two different members to compare.";
      } else {
        result = await compareUsers(user, aName, bName);
      }
    } catch (err) {
      if (isApiError(err)) error = err.message;
      else throw err;
    }
  }

  const suggestions = result ? [] : (await discoverPeople(user.id, { sort: "xp", page: 1, pageSize: 8 })).items.filter((p) => p.profile.username !== aName);

  return (
    <div>
      <PageHeader
        eyebrow="Compare"
        title="Side-by-side journeys"
        description="Line up two members and see who leads on verified XP, total XP, categories, skills and community. Only approved, public data is compared."
      />

      <Card className="mb-6 p-4 sm:p-5">
        <form action="/compare" method="get" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor="a" className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-faint">
              First member
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-faint">@</span>
              <input
                id="a"
                name="a"
                defaultValue={aName}
                placeholder="username"
                autoComplete="off"
                spellCheck={false}
                className="h-11 w-full rounded-xl border border-border bg-background-soft pl-8 pr-3 text-sm focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              />
            </div>
          </div>
          <div>
            <label htmlFor="b" className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-faint">
              Second member
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-faint">@</span>
              <input
                id="b"
                name="b"
                defaultValue={bName}
                placeholder="username"
                autoComplete="off"
                spellCheck={false}
                className="h-11 w-full rounded-xl border border-border bg-background-soft pl-8 pr-3 text-sm focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              />
            </div>
          </div>
          <Button type="submit" variant="secondary" className="h-11">
            <GitCompareArrows /> Compare
          </Button>
        </form>
      </Card>

      {error ? (
        <div className="mb-6 flex flex-col items-start gap-3 rounded-2xl border border-danger/25 bg-danger/10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-foreground">{error}</p>
          <Button asChild size="sm" variant="secondary">
            <Link href="/discover">
              <Search /> Find members
            </Link>
          </Button>
        </div>
      ) : null}

      {!result ? (
        <div className="flex flex-col gap-4">
          {!error ? (
            <p className="rounded-2xl border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
              Enter two usernames above, or pick someone below to compare with <span className="font-semibold text-foreground">@{user.username}</span>.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {suggestions.map((p) => (
              <Link
                key={p.profile.id}
                href={`/compare?a=${encodeURIComponent(aName)}&b=${encodeURIComponent(p.profile.username)}`}
                className="card-surface flex items-center gap-3 rounded-2xl p-4 transition-colors hover:border-line-strong"
              >
                <Avatar name={p.profile.displayName} avatarUrl={p.profile.avatarUrl} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    {p.profile.displayName} {p.profile.isDemo ? <DemoBadge /> : null}
                  </span>
                  <span className="block truncate text-xs text-faint">
                    @{p.profile.username} · Lv {p.profile.level} · {compactNumber(p.profile.verifiedXp)} verified XP
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-faint" />
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <CompareResult a={result.a} b={result.b} />
      )}
    </div>
  );
}

function CompareResult({ a, b }: { a: CompareSide; b: CompareSide }) {
  const rows: { label: string; va: number | null; vb: number | null; format?: (n: number) => string; icon?: React.ReactNode }[] = [
    { label: "Verified XP", va: a.canView ? a.profile.verifiedXp : null, vb: b.canView ? b.profile.verifiedXp : null, format: formatNumber, icon: <ShieldCheck className="size-3.5" /> },
    { label: "Total XP", va: a.canView ? a.profile.totalXp : null, vb: b.canView ? b.profile.totalXp : null, format: formatNumber },
    { label: "Level", va: a.canView ? a.profile.level : null, vb: b.canView ? b.profile.level : null },
    { label: "Approved achievements", va: a.canView ? a.approvedAchievements : null, vb: b.canView ? b.approvedAchievements : null },
    { label: "Projects", va: a.canView ? a.projectCount : null, vb: b.canView ? b.projectCount : null },
    { label: "Followers", va: a.canView ? a.followersCount : null, vb: b.canView ? b.followersCount : null },
    { label: "Following", va: a.canView ? a.followingCount : null, vb: b.canView ? b.followingCount : null },
    { label: "Reactions received", va: a.canView ? a.reactionsReceived : null, vb: b.canView ? b.reactionsReceived : null },
  ];

  const categoryIds = new Set<string>([...a.categoryXp.map((c) => c.categoryId), ...b.categoryXp.map((c) => c.categoryId)]);
  const categories = [
    ...a.categoryXp.map((c) => ({ id: c.categoryId, name: c.name, color: c.color })),
    ...b.categoryXp.filter((c) => !a.categoryXp.some((x) => x.categoryId === c.categoryId)).map((c) => ({ id: c.categoryId, name: c.name, color: c.color })),
  ].filter((c) => categoryIds.has(c.id));
  const maxCatXp = Math.max(1, ...a.categoryXp.map((c) => c.xp), ...b.categoryXp.map((c) => c.xp));

  const skillMap = new Map<string, { name: string; color: string; la: number | null; lb: number | null; xa: number; xb: number }>();
  for (const s of a.skills) skillMap.set(s.id, { name: s.name, color: s.color, la: s.level, lb: null, xa: s.xp, xb: 0 });
  for (const s of b.skills) {
    const existing = skillMap.get(s.id);
    if (existing) {
      existing.lb = s.level;
      existing.xb = s.xp;
    } else skillMap.set(s.id, { name: s.name, color: s.color, la: null, lb: s.level, xa: 0, xb: s.xp });
  }
  const skills = [...skillMap.values()].filter((s) => s.xa > 0 || s.xb > 0).sort((x, y) => Math.max(y.xa, y.xb) - Math.max(x.xa, x.xb));
  const maxSkillXp = Math.max(1, ...skills.map((s) => Math.max(s.xa, s.xb)));

  const aWins = rows.filter((r) => r.va !== null && r.vb !== null && r.va > r.vb).length;
  const bWins = rows.filter((r) => r.va !== null && r.vb !== null && r.vb > r.va).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <ProfileHead side={a} sideLabel="A" wins={aWins} tone="from-primary/20" />
        <ProfileHead side={b} sideLabel="B" wins={bWins} tone="from-accent/20" />
      </div>

      {(!a.canView || !b.canView) ? (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/25 bg-warning/10 px-4 py-3.5 text-sm">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="text-muted">
            {!a.canView ? `@${a.profile.username}` : `@${b.profile.username}`} keeps their profile private, so only public basics are shown. Verified stats are hidden
            until they make their profile public.
          </p>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-4 text-[#c4b5fd]" /> Head to head
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-border text-[11px] font-bold uppercase tracking-wider text-faint">
                <th className="px-4 py-3 text-left">{a.profile.displayName}</th>
                <th className="px-4 py-3 text-center">Metric</th>
                <th className="px-4 py-3 text-right">{b.profile.displayName}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const aLead = r.va !== null && r.vb !== null && r.va > r.vb;
                const bLead = r.va !== null && r.vb !== null && r.vb > r.va;
                return (
                  <tr key={r.label}>
                    <td className={cn("px-4 py-3 text-left font-display text-base font-bold tabular-nums", aLead ? "text-[#c4b5fd]" : "text-muted")}>
                      {r.va === null ? "—" : (r.format ?? String)(r.va)}
                      {aLead ? <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-wider text-success">▲ leads</span> : null}
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-medium text-faint">
                      <span className="inline-flex items-center gap-1.5">
                        {r.icon}
                        {r.label}
                      </span>
                    </td>
                    <td className={cn("px-4 py-3 text-right font-display text-base font-bold tabular-nums", bLead ? "text-[#c4b5fd]" : "text-muted")}>
                      {bLead ? <span className="mr-2 align-middle text-[10px] font-bold uppercase tracking-wider text-success">leads ▲</span> : null}
                      {r.vb === null ? "—" : (r.format ?? String)(r.vb)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {a.canView && b.canView ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Category XP</CardTitle>
              <p className="text-sm text-muted">Verified XP earned in each category.</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {categories.length === 0 ? (
                <p className="text-sm text-muted">Neither member has verified category XP yet.</p>
              ) : (
                categories.map((c) => {
                  const xa = a.categoryXp.find((x) => x.categoryId === c.id)?.xp ?? 0;
                  const xb = b.categoryXp.find((x) => x.categoryId === c.id)?.xp ?? 0;
                  return (
                    <div key={c.id}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} />
                          {c.name}
                        </span>
                        <span className="tabular-nums text-muted">
                          <span className={cn(xa > xb && "font-bold text-[#c4b5fd]")}>{formatNumber(xa)}</span>
                          <span className="mx-1 text-faint">vs</span>
                          <span className={cn(xb > xa && "font-bold text-[#c4b5fd]")}>{formatNumber(xb)}</span>
                        </span>
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${(xa / maxCatXp) * 100}%` }} />
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${(xb / maxCatXp) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div className="flex items-center gap-4 border-t border-border pt-3 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-primary" /> {a.profile.displayName}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-accent" /> {b.profile.displayName}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Skills</CardTitle>
              <p className="text-sm text-muted">Skill levels grow separately from overall level, 1–20.</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {skills.length === 0 ? (
                <p className="text-sm text-muted">No skill XP earned yet by either member.</p>
              ) : (
                skills.slice(0, 8).map((s) => (
                  <div key={s.name}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.name}
                      </span>
                      <span className="tabular-nums text-muted">
                        <span className={cn(s.xa > s.xb && "font-bold text-[#c4b5fd]")}>{s.la ? `Lv ${s.la}` : "—"}</span>
                        <span className="mx-1 text-faint">vs</span>
                        <span className={cn(s.xb > s.xa && "font-bold text-[#c4b5fd]")}>{s.lb ? `Lv ${s.lb}` : "—"}</span>
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(s.xa / maxSkillXp) * 100}%` }} />
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${(s.xb / maxSkillXp) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold tracking-tight">
            <Award className="size-4 text-[#c4b5fd]" /> Top verified work · {a.profile.displayName}
          </h2>
          {a.topAchievements.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
              {a.canView ? "No public verified achievements yet." : "Profile is private."}
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {a.topAchievements.slice(0, 3).map((ach) => (
                <AchievementCard key={ach.id} achievement={ach} showAuthor={false} />
              ))}
            </div>
          )}
        </div>
        <div>
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold tracking-tight">
            <Award className="size-4 text-[#c4b5fd]" /> Top verified work · {b.profile.displayName}
          </h2>
          {b.topAchievements.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
              {b.canView ? "No public verified achievements yet." : "Profile is private."}
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {b.topAchievements.slice(0, 3).map((ach) => (
                <AchievementCard key={ach.id} achievement={ach} showAuthor={false} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileHead({ side, sideLabel, wins, tone }: { side: CompareSide; sideLabel: string; wins: number; tone: string }) {
  const p = side.profile;
  return (
    <Card className="relative overflow-hidden p-5 sm:p-6">
      <div className={cn("pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b to-transparent", tone)} />
      <div className="relative flex items-start gap-4">
        <Avatar name={p.displayName} avatarUrl={p.avatarUrl} size="xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">{sideLabel}</Badge>
            {p.isDemo ? <DemoBadge /> : null}
            {side.isSelf ? <Badge variant="default">You</Badge> : null}
            {side.isFollowing ? <Badge variant="outline">Following</Badge> : null}
            {wins > 0 ? (
              <Badge variant="success" className="gap-1">
                <Trophy className="size-3" /> Leads {wins} categor{wins === 1 ? "y" : "ies"}
              </Badge>
            ) : null}
          </div>
          <h2 className="mt-2 flex items-center gap-2 truncate font-display text-xl font-bold tracking-tight">
            <span className="truncate">{p.displayName}</span>
            {p.isSuspended ? <Lock className="size-4 shrink-0 text-danger" /> : null}
          </h2>
          <p className="truncate text-sm text-faint">
            @{p.username}
            {p.countryCode ? ` · ${countryFlag(p.countryCode)} ${countryName(p.countryCode)}` : ""}
          </p>
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{p.bio || "No bio yet."}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="secondary">
              <Link href={`/@${p.username}`}>
                <Users /> View profile
              </Link>
            </Button>
            {!side.canView || p.isSuspended ? (
              <Badge variant="warning" className="gap-1">
                <Lock className="size-3" /> Private or unavailable
              </Badge>
            ) : (
              <Badge variant="default" className="gap-1">
                <ShieldCheck className="size-3" /> {compactNumber(p.verifiedXp)} verified XP
              </Badge>
            )}
            {side.isSelf ? null : (
              <Badge variant="secondary" className="gap-1">
                <Sparkles className="size-3" /> Lv {p.level}
              </Badge>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
