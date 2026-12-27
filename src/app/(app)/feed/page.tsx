import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Globe2, Plus, Rss, Users } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { listPublicFeed } from "@/server/services/achievements";
import { listCategories } from "@/server/services/taxonomy";
import { suggestedPeople } from "@/server/services/social";
import { cn } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/empty-state";
import { AchievementCard } from "@/components/achievement-card";
import { Pagination } from "@/components/pagination";
import { FollowButton } from "@/components/social/follow-button";

export const metadata: Metadata = { title: "Feed" };

const PAGE_SIZE = 9;

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; category?: string; page?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const followingOnly = sp.tab === "following";
  const categories = await listCategories();
  const categoryId = sp.category && categories.some((c) => c.id === sp.category) ? sp.category : null;
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);

  const [feed, suggestions] = await Promise.all([
    listPublicFeed({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE, categoryId, viewerId: user.id, followingOnly }),
    followingOnly ? Promise.resolve([]) : suggestedPeople(user.id, 4),
  ]);

  function tabHref(tab: string) {
    const q = new URLSearchParams();
    if (tab === "following") q.set("tab", "following");
    if (categoryId) q.set("category", categoryId);
    const qs = q.toString();
    return qs ? `/feed?${qs}` : "/feed";
  }
  function categoryHref(id: string | null) {
    const q = new URLSearchParams();
    if (followingOnly) q.set("tab", "following");
    if (id) q.set("category", id);
    const qs = q.toString();
    return qs ? `/feed?${qs}` : "/feed";
  }

  return (
    <div>
      <PageHeader
        eyebrow="Community feed"
        title="Freshly verified wins"
        description="Every post here was approved by a human reviewer. See what people are actually shipping, learning and building."
        actions={
          <Button asChild>
            <Link href="/achievements/new">
              <Plus /> Share yours
            </Link>
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link
          href={tabHref("discover")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors",
            !followingOnly ? "border-primary/50 bg-primary-soft text-foreground" : "border-border bg-card text-muted hover:text-foreground",
          )}
        >
          <Globe2 className="size-3.5" /> Everyone
        </Link>
        <Link
          href={tabHref("following")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors",
            followingOnly ? "border-primary/50 bg-primary-soft text-foreground" : "border-border bg-card text-muted hover:text-foreground",
          )}
        >
          <Users className="size-3.5" /> Following
        </Link>
        <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
        <div className="scrollbar-none flex max-w-full items-center gap-1.5 overflow-x-auto pb-1">
          <Link
            href={categoryHref(null)}
            className={cn(
              "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
              !categoryId ? "bg-elevated text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            All categories
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={categoryHref(c.id)}
              className={cn(
                "whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                categoryId === c.id ? "border-transparent" : "border-transparent text-muted hover:bg-elevated hover:text-foreground",
              )}
              style={categoryId === c.id ? { backgroundColor: `${c.color}1f`, color: c.color, boxShadow: `inset 0 0 0 1px ${c.color}55` } : undefined}
            >
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {feed.items.length === 0 ? (
            <EmptyState
              icon={followingOnly ? <Users /> : <Rss />}
              title={followingOnly ? "Your following feed is quiet" : categoryId ? "Nothing verified here yet" : "No verified achievements yet"}
              description={
                followingOnly
                  ? "Follow members whose journey interests you and their approved achievements will show up here."
                  : "Be the first to get an achievement verified in this space. Submit yours and a reviewer will take a look."
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {followingOnly ? (
                    <Button asChild variant="secondary">
                      <Link href="/discover">Discover people</Link>
                    </Button>
                  ) : null}
                  <Button asChild>
                    <Link href="/achievements/new">
                      <Plus /> Submit an achievement
                    </Link>
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {feed.items.map((a) => (
                <AchievementCard key={a.id} achievement={a} />
              ))}
            </div>
          )}
          <Pagination
            page={page}
            total={feed.total}
            pageSize={PAGE_SIZE}
            basePath="/feed"
            params={{ tab: followingOnly ? "following" : undefined, category: categoryId ?? undefined }}
          />
        </div>

        <aside className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>How the feed works</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm leading-relaxed text-muted">
              <p>Only approved, public achievements from public profiles appear here — never pending or private submissions.</p>
              <p>Approved items are immutable. If something is later found to be fraudulent, moderators can remove it and reverse the record with an audit trail.</p>
              <p>Report anything suspicious; reports go straight to human moderators.</p>
            </CardContent>
          </Card>
          {suggestions.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>People to follow</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-3">
                  {suggestions.map((p) => (
                    <li key={p.profile.id} className="flex items-center gap-2.5">
                      <Link href={`/@${p.profile.username}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                        <Avatar name={p.profile.displayName} avatarUrl={p.profile.avatarUrl} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                            {p.profile.displayName} {p.profile.isDemo ? <DemoBadge /> : null}
                          </span>
                          <span className="block truncate text-[11px] text-faint">Lv {p.profile.level} · @{p.profile.username}</span>
                        </span>
                      </Link>
                      <FollowButton username={p.profile.username} initialFollowing={Boolean(p.isFollowing)} />
                    </li>
                  ))}
                </ul>
                <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
                  <Link href="/discover">Discover more</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
