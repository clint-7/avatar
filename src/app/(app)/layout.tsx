import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getThresholds } from "@/server/services/levels";
import { unreadCount } from "@/server/services/notifications";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.isSuspended) redirect("/login?error=suspended");
  if (!user.onboardingCompleted) redirect("/onboarding");

  const db = await getDb();
  const [unread, thresholds] = await Promise.all([unreadCount(user.id), getThresholds(db)]);

  return (
    <AppShell user={user} unread={unread} thresholds={thresholds}>
      {children}
    </AppShell>
  );
}
