import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import {
  getLeaderboard,
  listLeaderboardCountries,
  listLeaderboardRegions,
  normalizeLeaderboardQuery,
} from "@/server/services/leaderboards";
import { listCategories } from "@/server/services/taxonomy";
import { seasonKey } from "@/lib/xp";
import { PageHeader } from "@/components/ui/empty-state";
import { LeaderboardView } from "@/components/leaderboard/leaderboard-view";

export const metadata: Metadata = { title: "Category leaderboards" };

export default async function CategoryLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ scopeKey?: string; period?: string; metric?: string; page?: string; pageSize?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const season = seasonKey();

  const [countries, regions, categories] = await Promise.all([listLeaderboardCountries(), listLeaderboardRegions(), listCategories()]);
  const q = normalizeLeaderboardQuery({ ...sp, scope: "category" });
  const scopeKey = q.scopeKey && categories.some((c) => c.id === q.scopeKey) ? q.scopeKey : (categories[0]?.id ?? null);
  const result = await getLeaderboard({ ...q, scope: "category", scopeKey, season });
  const activeCategory = categories.find((c) => c.id === scopeKey) ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="Category leaderboards"
        title={activeCategory ? `${activeCategory.name} leaderboard` : "Category leaderboards"}
        description={
          activeCategory
            ? activeCategory.description
            : "Pick a category to see who is leading it. Only verified XP from approved achievements in that category is counted."
        }
      />
      <LeaderboardView
        query={{ ...q, scope: "category", scopeKey }}
        result={result}
        countries={countries}
        regions={regions}
        categories={categories}
        basePath="/leaderboard/category"
        currentUserId={user.id}
        season={season}
        lockedScope="category"
      />
    </div>
  );
}
