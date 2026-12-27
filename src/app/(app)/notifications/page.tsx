import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { listNotifications } from "@/server/services/notifications";
import { PageHeader } from "@/components/ui/empty-state";
import { NotificationList } from "@/components/notifications/notification-list";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { items, unread } = await listNotifications(user.id, { limit: 60 });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Follows, reactions, comments, review decisions, level-ups and staff updates — everything that needs your attention."
      />
      <NotificationList initialItems={items} initialUnread={unread} />
    </div>
  );
}
