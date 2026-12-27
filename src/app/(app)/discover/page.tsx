import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Compass, Search, SlidersHorizontal, Users } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { discoverPeople } from "@/server/services/social";
import { listCategories } from "@/server/services/taxonomy";
import { listSkills } from "@/server/services/profiles";
import { COUNTRIES, countryFlag, countryName } from "@/lib/countries";
import { cn, compactNumber, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/empty-state";
import { Pagination } from "@/components/pagination";
import { FollowButton } from "@/components/social/follow-button";

export const metadata: Metadata = { title: "Discover people" };

const PAGE_SIZE = 12;

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; skill?: string; country?: string; sort?: string; page?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;

  const [categories, skills] = await Promise.all([listCategories(), listSkills()]);
  const categoryId = sp.category && categories.some((c) => c.id === sp.category) ? sp.category : undefined;
  const skillId = sp.skill && skills.some((s) => s.id === sp.skill) ? sp.skill : undefined;
  const countryCode = sp.country && COUNTRIES.some((c) => c.code === sp.country) ? sp.country : undefined;
  const sort = sp.sort === "new" || sp.sort === "rising" ? sp.sort : "xp";
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);

  const result = await discoverPeople(user.id, {
    q: sp.q?.trim() || undefined,
    categoryId,
    skillId,
    countryCode,
    sort,
    page,
    pageSize: PAGE_SIZE,
  });

  const hasFilters = Boolean(sp.q?.trim() || categoryId || skillId || countryCode || sort !== "xp");

  return (
    <div>
      <PageHeader
        eyebrow="Discover"
        title="Find people on the climb"
        description="Search members by name, country, skill or category. Follow the ones whose path inspires you and compare your journeys side by side."
        actions={
          <Button asChild variant="secondary">
            <Link href="/compare">
              <Compass /> Compare members
            </Link>
          </Button>
        }
      />

      <form action="/discover" method="get" className="card-surface mb-5 rounded-2xl p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search by name, @username, headline or bio…"
            aria-label="Search members"
            className="h-11 w-full rounded-xl border border-border bg-background-soft pl-10 pr-3 text-sm placeholder:text-faint focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
          />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <select
            name="category"
            defaultValue={categoryId ?? ""}
            aria-label="Category"
            className="h-10 cursor-pointer rounded-xl border border-border bg-background-soft px-3 text-sm focus-visible:border-primary/60 focus-visible:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            name="skill"
            defaultValue={skillId ?? ""}
            aria-label="Skill"
            className="h-10 cursor-pointer rounded-xl border border-border bg-background-soft px-3 text-sm focus-visible:border-primary/60 focus-visible:outline-none"
          >
            <option value="">Any skill</option>
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            name="country"
            defaultValue={countryCode ?? ""}
            aria-label="Country"
            className="h-10 cursor-pointer rounded-xl border border-border bg-background-soft px-3 text-sm focus-visible:border-primary/60 focus-visible:outline-none"
          >
            <option value="">Any country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            name="sort"
            defaultValue={sort}
            aria-label="Sort"
            className="h-10 cursor-pointer rounded-xl border border-border bg-background-soft px-3 text-sm focus-visible:border-primary/60 focus-visible:outline-none"
          >
            <option value="xp">Highest verified XP</option>
            <option value="rising">Rising (last 14 days)</option>
            <option value="new">Newest members</option>
          </select>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              <SlidersHorizontal /> Filter
            </Button>
            {hasFilters ? (
              <Button asChild variant="ghost">
                <Link href="/discover">Clear</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          <span className="font-semibold text-foreground">{formatNumber(result.total)}</span> member{result.total === 1 ? "" : "s"} found
          {sort === "rising" ? " · sorted by XP earned in the last 14 days" : sort === "new" ? " · newest first" : ""}
        </p>
        <p className="text-xs text-faint">Only public, onboarded profiles appear here.</p>
      </div>

      {result.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card/50 px-6 py-14 text-center">
          <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-elevated text-muted">
            <Users className="size-5" />
          </div>
          <h3 className="font-display text-base font-semibold">No members match those filters</h3>
          <p className="mt-1.5 max-w-md text-sm text-muted">Try a broader search, a different category or clear the filters to see everyone.</p>
          <Button asChild variant="secondary" className="mt-5">
            <Link href="/discover">Clear filters</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.items.map((p) => {
            const profile = p.profile;
            const isSelf = profile.id === user.id;
            return (
              <article key={profile.id} className="card-surface flex flex-col rounded-2xl p-5 transition-colors hover:border-line-strong">
                <div className="flex items-start gap-3">
                  <Link href={`/@${profile.username}`} className="shrink-0">
                    <Avatar name={profile.displayName} avatarUrl={profile.avatarUrl} size="lg" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/@${profile.username}`} className="flex items-center gap-1.5 font-display text-base font-bold hover:text-[#c4b5fd]">
                      <span className="truncate">{profile.displayName}</span>
                      {profile.isDemo ? <DemoBadge /> : null}
                      {isSelf ? <Badge variant="default">You</Badge> : null}
                    </Link>
                    <p className="truncate text-xs text-faint">
                      @{profile.username}
                      {profile.countryCode ? ` · ${countryFlag(profile.countryCode)} ${countryName(profile.countryCode)}` : ""}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge variant="secondary">Lv {profile.level}</Badge>
                      <Badge variant="default">{compactNumber(profile.verifiedXp)} verified XP</Badge>
                      {p.isFollowedBy && !isSelf ? <Badge variant="outline">Follows you</Badge> : null}
                    </div>
                  </div>
                </div>

                <p className={cn("mt-3 line-clamp-2 min-h-10 text-sm leading-relaxed", profile.bio ? "text-muted" : "italic text-faint")}>
                  {profile.bio || "No bio yet."}
                </p>

                {p.skills.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.skills.slice(0, 4).map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-elevated/50 px-2 py-0.5 text-[11px] font-medium text-muted">
                        <span className="size-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.name} <span className="text-faint">Lv {s.level}</span>
                      </span>
                    ))}
                    {p.skills.length > 4 ? <span className="px-1 text-[11px] text-faint">+{p.skills.length - 4}</span> : null}
                  </div>
                ) : null}

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted">
                  <span>
                    {formatNumber(p.approvedAchievements)} approved · {formatNumber(p.followersCount)} follower{p.followersCount === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  {isSelf ? (
                    <Button asChild variant="secondary" size="sm" className="flex-1">
                      <Link href="/dashboard">Your dashboard</Link>
                    </Button>
                  ) : (
                    <FollowButton username={profile.username} initialFollowing={Boolean(p.isFollowing)} className="flex-1" disabled={!profile.isPublic || profile.isSuspended} />
                  )}
                  <Button asChild variant="secondary" size="sm" title={`Compare with ${profile.displayName}`}>
                    <Link href={`/compare?a=${encodeURIComponent(user.username)}&b=${encodeURIComponent(profile.username)}`}>
                      Compare <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Pagination
        page={page}
        total={result.total}
        pageSize={PAGE_SIZE}
        basePath="/discover"
        params={{ q: sp.q?.trim() || undefined, category: categoryId, skill: skillId, country: countryCode, sort: sort !== "xp" ? sort : undefined }}
      />
    </div>
  );
}
