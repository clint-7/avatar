import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { canReview, getSessionUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getAchievementDetail, listReviewQueue } from "@/server/services/achievements";
import { getReviewerStats } from "@/server/services/reviews";
import { listCategories } from "@/server/services/taxonomy";
import { getPlatformSettings } from "@/server/services/settings";
import { PageHeader } from "@/components/ui/empty-state";
import { ReviewWorkspace } from "@/components/reviews/review-workspace";

export const metadata: Metadata = { title: "Review dashboard" };

const PAGE_SIZE = 25;
const BUCKETS = ["pending", "awaiting_user", "decided", "all"] as const;
const SORTS = ["oldest", "newest", "ai", "highest"] as const;

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ bucket?: string; category?: string; sort?: string; page?: string; id?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/reviews");
  if (user.isSuspended) redirect("/login?error=suspended");

  // Only reviewers and admins may open the verification workspace. Everyone else
  // is bounced back to their dashboard (the APIs enforce the same rule).
  if (!canReview(user)) redirect("/dashboard");

  const sp = await searchParams;
  const bucket = (BUCKETS as readonly string[]).includes(sp.bucket ?? "") ? sp.bucket! : "pending";
  const sort = (SORTS as readonly string[]).includes(sp.sort ?? "") ? sp.sort! : "oldest";
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);

  const db = await getDb();
  const [categories, settings] = await Promise.all([listCategories(), getPlatformSettings(db)]);
  const category = sp.category && categories.some((c) => c.id === sp.category) ? sp.category : "";

  const [queue, stats] = await Promise.all([
    listReviewQueue({
      bucket: bucket as "pending" | "awaiting_user" | "decided" | "all",
      categoryId: category || null,
      sort: sort as "oldest" | "newest" | "ai" | "highest",
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    getReviewerStats(user.id),
  ]);

  const requestedId = sp.id && queue.items.some((a) => a.id === sp.id) ? sp.id : null;
  const selectedId = requestedId ?? (queue.items[0]?.id ?? null);
  const initialDetail = selectedId ? await getAchievementDetail(selectedId, user) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Review dashboard"
        title="Verification workspace"
        description="Inspect private evidence, read the advisory AI pre-assessment, score five dimensions and record a human decision. Approving writes verified XP to an append-only ledger — you can never review your own submission."
      />
      <ReviewWorkspace
        initialQueue={queue.items}
        total={queue.total}
        queueQuery={{ bucket, category, sort, page }}
        stats={stats}
        categories={categories}
        initialDetail={initialDetail}
        reviewerId={user.id}
        weights={settings.xpWeights}
      />
    </div>
  );
}
