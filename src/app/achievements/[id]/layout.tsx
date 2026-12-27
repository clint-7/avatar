import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getThresholds } from "@/server/services/levels";
import { unreadCount } from "@/server/services/notifications";
import { AppShell } from "@/components/layout/app-shell";
import { CelebrationHost } from "@/components/celebration-host";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

/**
 * Achievement detail lives outside the (app) route group so that approved,
 * public achievements can be read by signed-out visitors (the page itself
 * returns 404 for anything that is not publicly visible, and evidence is only
 * ever included for the owner and staff). Signed-in members get the normal
 * app shell; signed-out visitors get a lightweight public header.
 */
export default async function AchievementDetailLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (user?.isSuspended) redirect("/login?error=suspended");
  if (user && !user.onboardingCompleted) redirect("/onboarding");

  if (user) {
    const db = await getDb();
    const [unread, thresholds] = await Promise.all([unreadCount(user.id), getThresholds(db)]);
    return (
      <AppShell user={user} unread={unread} thresholds={thresholds}>
        {children}
      </AppShell>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Logo href="/" />
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Site">
            <Link
              href="/people"
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-elevated hover:text-foreground"
            >
              Famous people
            </Link>
            <Link
              href="/search"
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-elevated hover:text-foreground"
            >
              Search
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register">Join AVATAR</Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      <footer className="border-t border-border px-4 py-6 text-center text-xs text-faint">
        Approved achievements are publicly visible. Evidence files stay private to the author and reviewers.
      </footer>
      <CelebrationHost />
    </div>
  );
}
