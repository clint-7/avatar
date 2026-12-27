import Link from "next/link";
import { Bell, Plus, Search } from "lucide-react";
import type { SessionUser } from "@/lib/types";
import type { LevelThreshold } from "@/lib/levels";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { XpBar } from "@/components/xp-bar";
import { Logo } from "@/components/logo";
import { CelebrationHost } from "@/components/celebration-host";
import { SidebarNav } from "./sidebar-nav";
import { MobileMenu } from "./mobile-menu";
import { UserMenu } from "./user-menu";

export function AppShell({
  user,
  unread,
  thresholds,
  children,
}: {
  user: SessionUser;
  unread: number;
  thresholds: LevelThreshold[];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-background-soft lg:flex">
        <div className="px-5 py-5">
          <Logo href="/dashboard" />
        </div>
        <div className="scrollbar-none flex-1 overflow-y-auto px-3 pb-4">
          <SidebarNav role={user.role} unread={unread} />
        </div>
        <div className="border-t border-border p-4">
          <Link
            href={`/@${user.username}`}
            className="flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-elevated"
          >
            <Avatar name={user.displayName} avatarUrl={user.avatarUrl} size="md" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight">{user.displayName}</span>
              <span className="block truncate text-xs text-faint">@{user.username}</span>
            </span>
          </Link>
          <XpBar totalXp={user.totalXp} thresholds={thresholds} compact className="mt-3" />
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:px-6">
          <MobileMenu role={user.role} unread={unread} />
          <form action="/search" className="relative hidden max-w-md flex-1 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              type="search"
              name="q"
              placeholder="Search people, achievements, public figures…"
              aria-label="Search AVATAR"
              className="h-9 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-faint transition-colors hover:border-line-strong focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/notifications"
              aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ""}`}
              className="relative grid size-9 place-items-center rounded-xl border border-border bg-card text-muted transition-colors hover:border-line-strong hover:text-foreground"
            >
              <Bell className="size-4" />
              {unread > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </Link>
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href="/achievements/new">
                <Plus /> Submit
              </Link>
            </Button>
            <UserMenu user={user} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <CelebrationHost />
    </div>
  );
}
