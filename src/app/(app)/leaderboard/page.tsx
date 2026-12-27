import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import {
  getLeaderboard,
  getUserRankSummary,
  listLeaderboardCountries,
  listLeaderboardRegions,
  normalizeLeaderboardQuery,
} from "@/server/services/leaderboards";
import { listCategories } from "@/server/services/taxonomy";
import { seasonKey } from "@/lib/xp";
import { PageHeader } from "@/components/ui/empty-state";
import { LeaderboardView } from "@/components/leaderboard/leaderboard-view";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; scopeKey?: string; period?: string; metric?: string; page?: string; pageSize?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const q = normalizeLeaderboardQuery(sp);
  const season = seasonKey();

  const [result, countries, regions, categories, rankSummary] = await Promise.all([
    getLeaderboard({ ...q, season }),
    listLeaderboardCountries(),
    listLeaderboardRegions(),
    listCategories(),
    getUserRankSummary(user.id),
  ]);

  const myRank = q.scope === "global" ? rankSummary?.globalVerified.rank ?? null : null;

  return (
    <div>
      <PageHeader
        eyebrow="Leaderboards"
        title="The ascent, ranked"
        description="Compare verified progress globally, in your country or region, or inside a single category. Verified XP is separate from mission XP so the board reflects human-reviewed achievements."
      />
      {myRank ? (
        <p className="mb-5 inline-flex items-center gap-2 rounded-xl border border-border bg-elevated/50 px-3.5 py-2 text-sm text-muted">
          Your global verified rank is{" "}
          <span className="font-display text-base font-bold text-foreground">#{myRank}</span> — submit and verify achievements to climb higher.
        </p>
      ) : null}
      <LeaderboardView
        query={{ ...q, scopeKey: q.scopeKey }}
        result={result}
        countries={countries}
        regions={regions}
        categories={categories}
        basePath="/leaderboard"
        currentUserId={user.id}
        season={season}
      />
    </div>
  );
}
