import Link from "next/link";
import { Award, Crown, MapPin, Medal, ShieldCheck, Sparkles, TrendingUp, Trophy } from "lucide-react";
import type { Category, LeaderboardEntry, LeaderboardResult } from "@/lib/types";
import type { LeaderboardMetric, LeaderboardPeriod, LeaderboardScope } from "@/server/services/leaderboards";
import { countryFlag, countryName } from "@/lib/countries";
import { cn, compactNumber, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/pagination";

export interface LeaderboardViewQuery {
  scope: LeaderboardScope;
  scopeKey: string | null;
  period: LeaderboardPeriod;
  metric: LeaderboardMetric;
  page: number;
  pageSize: number;
}

const SCOPES: { value: LeaderboardScope; label: string }[] = [
  { value: "global", label: "Global" },
  { value: "country", label: "Country" },
  { value: "region", label: "Region" },
  { value: "category", label: "Category" },
];

const PERIODS: { value: LeaderboardPeriod; label: string; hint: string }[] = [
  { value: "all", label: "All time", hint: "Lifetime ledger total" },
  { value: "season", label: "Season", hint: "Current calendar quarter" },
  { value: "weekly", label: "Weekly", hint: "Last 7 days" },
  { value: "monthly", label: "Monthly", hint: "Last 30 days" },
  { value: "rising", label: "Rising", hint: "Last 14 days — newest climbers" },
];

export function LeaderboardView({
  query,
  result,
  countries,
  regions,
  categories,
  basePath,
  currentUserId,
  season,
  lockedScope,
}: {
  query: LeaderboardViewQuery;
  result: LeaderboardResult;
  countries: { countryCode: string; members: number }[];
  regions: { region: string; members: number }[];
  categories: Category[];
  basePath: string;
  currentUserId?: string | null;
  season: string;
  lockedScope?: LeaderboardScope;
}) {
  function href(overrides: Partial<LeaderboardViewQuery & { scopeKey: string | null }>) {
    const next = { ...query, ...overrides };
    const sp = new URLSearchParams();
    if (lockedScope) sp.set("scope", lockedScope);
    else if (next.scope !== "global") sp.set("scope", next.scope);
    if (next.scope !== "global" && next.scopeKey) sp.set("scopeKey", next.scopeKey);
    if (next.period !== "all") sp.set("period", next.period);
    if (next.metric !== "verified") sp.set("metric", next.metric);
    if (next.page > 1) sp.set("page", String(next.page));
    if (next.pageSize && next.pageSize !== 20) sp.set("pageSize", String(next.pageSize));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  const needsScopeKey = query.scope !== "global" && !query.scopeKey;
  const scopeLabel =
    query.scope === "global"
      ? "Global"
      : query.scope === "country"
        ? query.scopeKey
          ? `${countryFlag(query.scopeKey)} ${countryName(query.scopeKey)}`
          : "Country"
        : query.scope === "region"
          ? query.scopeKey
            ? `Region: ${query.scopeKey}`
            : "Region"
          : query.scopeKey
            ? (categories.find((c) => c.id === query.scopeKey)?.name ?? query.scopeKey)
            : "Category";
  const periodLabel = PERIODS.find((p) => p.value === query.period)?.label ?? "All time";
  const podium = query.page === 1 ? result.entries.slice(0, 3) : [];

  return (
    <div className="flex flex-col gap-6">
      {/* Controls */}
      <Card className="flex flex-col gap-4 p-4 sm:p-5">
        {!lockedScope ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {SCOPES.map((s) => (
              <Link
                key={s.value}
                href={href({
                  scope: s.value,
                  scopeKey:
                    s.value === query.scope
                      ? query.scopeKey
                      : s.value === "country"
                        ? (countries[0]?.countryCode ?? null)
                        : s.value === "region"
                          ? (regions[0]?.region ?? null)
                          : s.value === "category"
                            ? (categories[0]?.id ?? null)
                            : null,
                  page: 1,
                })}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition-colors",
                  query.scope === s.value ? "border-primary/50 bg-primary-soft text-foreground" : "border-border bg-elevated/40 text-muted hover:text-foreground",
                )}
              >
                {s.label}
              </Link>
            ))}
          </div>
        ) : null}

        <form action={basePath} method="get" className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          {lockedScope ? <input type="hidden" name="scope" value={lockedScope} /> : null}
          {query.period !== "all" ? <input type="hidden" name="period" value={query.period} /> : null}
          {query.metric !== "verified" ? <input type="hidden" name="metric" value={query.metric} /> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="scopeKey" className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-faint">
                {query.scope === "global" ? "Scope" : query.scope === "country" ? "Country" : query.scope === "region" ? "Region" : "Category"}
              </label>
              {query.scope === "global" ? (
                <div className="flex h-11 items-center rounded-xl border border-border bg-background-soft px-3.5 text-sm text-muted">
                  Everyone on AVATAR, everywhere
                </div>
              ) : query.scope === "country" ? (
                <Select id="scopeKey" name="scopeKey" defaultValue={query.scopeKey ?? ""}>
                  {countries.length === 0 ? <option value="">No countries ranked yet</option> : null}
                  {countries.map((c) => (
                    <option key={c.countryCode} value={c.countryCode}>
                      {countryFlag(c.countryCode)} {countryName(c.countryCode)} ({c.members})
                    </option>
                  ))}
                </Select>
              ) : query.scope === "region" ? (
                <Select id="scopeKey" name="scopeKey" defaultValue={query.scopeKey ?? ""} disabled={regions.length === 0}>
                  {regions.length === 0 ? <option value="">Add a region to your profile to compete locally</option> : null}
                  {regions.map((r) => (
                    <option key={r.region} value={r.region}>
                      {r.region} ({r.members})
                    </option>
                  ))}
                </Select>
              ) : (
                <Select id="scopeKey" name="scopeKey" defaultValue={query.scopeKey ?? ""}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <div>
              <label htmlFor="metric" className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-faint">
                Metric
              </label>
              <Select id="metric" name="metric" defaultValue={query.metric}>
                <option value="verified">Verified XP (approved achievements only)</option>
                <option value="total">Total XP (verified + missions + adjustments)</option>
              </Select>
            </div>
          </div>
          <Button type="submit" variant="secondary" className="h-11">
            Show rankings
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-4">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-faint">Period</span>
          {PERIODS.map((p) => (
            <Link
              key={p.value}
              href={href({ period: p.value, page: 1 })}
              title={p.hint}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                query.period === p.value ? "bg-primary text-white" : "bg-elevated/60 text-muted hover:text-foreground",
              )}
            >
              {p.label}
              {p.value === "season" ? ` · ${season}` : ""}
            </Link>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            {scopeLabel} leaderboard
          </h2>
          <p className="text-sm text-muted">
            {periodLabel} · {query.metric === "verified" ? "Verified XP" : "Total XP"} · {result.total} ranked member{result.total === 1 ? "" : "s"}
          </p>
        </div>
        <Badge variant={query.metric === "verified" ? "success" : "secondary"} className="gap-1">
          <ShieldCheck className="size-3" />
          {query.metric === "verified" ? "Verified XP only" : "Includes unverified XP from missions & adjustments"}
        </Badge>
      </div>

      {needsScopeKey ? (
        <EmptyState
          icon={<MapPin />}
          title="Pick a scope to view its rankings"
          description="Choose a country, region or category above and select “Show rankings”."
        />
      ) : result.entries.length === 0 ? (
        <EmptyState
          icon={<Trophy />}
          title="No ranked members here yet"
          description={
            query.period === "all"
              ? "Nobody has earned XP in this scope yet. Approved achievements are the fastest way onto the board."
              : "No XP has been awarded in this window yet. Check back after the next reviews are approved."
          }
          action={
            <Button asChild variant="secondary">
              <Link href={href({ period: "all", page: 1 })}>View all-time rankings</Link>
            </Button>
          }
        />
      ) : (
        <>
          {podium.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-3">
              {podium.map((e, i) => (
                <PodiumCard key={e.userId} entry={e} place={i + 1} metric={query.metric} isCurrent={e.userId === currentUserId} highlight={i === 0} />
              ))}
            </div>
          ) : null}

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] font-bold uppercase tracking-wider text-faint">
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3 text-right">Level</th>
                    <th className="px-4 py-3 text-right">{query.metric === "verified" ? "Verified XP" : "Total XP"}</th>
                    <th className="px-4 py-3 text-right">{query.metric === "verified" ? "Total XP" : "Verified XP"}</th>
                    <th className="px-4 py-3 text-right">Approved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.entries.map((e) => (
                    <tr key={e.userId} className={cn("transition-colors hover:bg-elevated/40", e.userId === currentUserId && "bg-primary-soft/60")}>
                      <td className="px-4 py-3">
                        <RankBadge rank={e.rank} />
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/@${e.username}`} className="flex items-center gap-2.5">
                          <Avatar name={e.displayName} avatarUrl={e.avatarUrl} size="sm" />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 truncate font-semibold">
                              {e.displayName} {e.isDemo ? <DemoBadge /> : null}
                              {e.userId === currentUserId ? <Badge variant="default">You</Badge> : null}
                            </span>
                            <span className="block truncate text-xs text-faint">
                              @{e.username}
                              {e.countryCode ? ` · ${countryFlag(e.countryCode)} ${e.countryCode}` : ""}
                              {e.region ? ` · ${e.region}` : ""}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">Lv {e.level}</td>
                      <td className={cn("px-4 py-3 text-right font-bold tabular-nums", query.metric === "verified" ? "text-[#c4b5fd]" : "text-foreground")}>
                        {formatNumber(query.metric === "verified" ? e.verifiedXp : e.totalXp)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{formatNumber(query.metric === "verified" ? e.totalXp : e.verifiedXp)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{e.achievements}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Pagination
            page={query.page}
            total={result.total}
            pageSize={query.pageSize}
            basePath={basePath}
            params={{
              scope: lockedScope ? lockedScope : query.scope !== "global" ? query.scope : undefined,
              scopeKey: query.scope !== "global" ? (query.scopeKey ?? undefined) : undefined,
              period: query.period !== "all" ? query.period : undefined,
              metric: query.metric !== "verified" ? query.metric : undefined,
            }}
          />
        </>
      )}

      <div className="rounded-2xl border border-border bg-elevated/40 p-4 text-xs leading-relaxed text-muted">
        <p className="mb-1 flex items-center gap-1.5 font-semibold text-foreground">
          <ShieldCheck className="size-3.5" /> How rankings stay honest
        </p>
        Verified XP is the default metric and comes only from human-approved achievements, recorded in an append-only ledger. Mission XP and administrative
        adjustments count toward total XP and overall level, and are always shown separately. Suspended and private profiles are excluded. Demo accounts are
        seeded for local exploration and labelled “Demo”.
      </div>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-warning/15 font-display text-sm font-bold text-warning">
        <Medal className="size-4" />
      </span>
    );
  }
  if (rank <= 3) {
    return <span className="inline-flex size-8 items-center justify-center rounded-lg bg-elevated font-display text-sm font-bold text-muted">{rank}</span>;
  }
  return <span className="inline-flex size-8 items-center justify-center rounded-lg font-display text-sm font-bold tabular-nums text-muted">{rank}</span>;
}

function PodiumCard({
  entry,
  place,
  metric,
  isCurrent,
  highlight,
}: {
  entry: LeaderboardEntry;
  place: number;
  metric: LeaderboardMetric;
  isCurrent: boolean;
  highlight: boolean;
}) {
  const tones = [
    "from-[#fbbf24]/25 via-transparent to-transparent border-warning/35",
    "from-[#cbd5e1]/20 via-transparent to-transparent border-line-strong",
    "from-[#fb923c]/20 via-transparent to-transparent border-line-strong",
  ];
  return (
    <Link
      href={`/@${entry.username}`}
      className={cn(
        "card-surface relative overflow-hidden rounded-2xl border bg-gradient-to-b p-5 transition-transform hover:-translate-y-0.5",
        tones[place - 1],
        highlight && "sm:-mt-2",
        isCurrent && "ring-1 ring-primary/50",
      )}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-faint">
          {place === 1 ? <Crown className="size-4 text-warning" /> : place === 2 ? <Award className="size-4 text-muted" /> : <Sparkles className="size-4 text-[#fb923c]" />}
          #{place}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
          <TrendingUp className="size-3.5" /> Lv {entry.level}
        </span>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Avatar name={entry.displayName} avatarUrl={entry.avatarUrl} size="lg" ring={place === 1} />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate font-display text-base font-bold">
            <span className="truncate">{entry.displayName}</span>
            {entry.isDemo ? <DemoBadge /> : null}
          </p>
          <p className="truncate text-xs text-faint">
            @{entry.username}
            {entry.countryCode ? ` · ${countryFlag(entry.countryCode)}` : ""}
          </p>
        </div>
      </div>
      <p className="mt-4 font-display text-3xl font-bold tracking-tight">
        {compactNumber(metric === "verified" ? entry.verifiedXp : entry.totalXp)} <span className="text-sm font-semibold text-muted">XP</span>
      </p>
      <p className="mt-1 text-xs text-muted">
        {metric === "verified" ? `${formatNumber(entry.achievements)} approved achievements` : `${formatNumber(entry.verifiedXp)} verified XP`} ·{" "}
        {entry.recentXp > 0 ? `+${formatNumber(entry.recentXp)} in 30 days` : "No XP in 30 days"}
      </p>
    </Link>
  );
}
