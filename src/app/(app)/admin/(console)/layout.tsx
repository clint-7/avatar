import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";

/** Admin-only sections. Moderators are redirected to the moderation queue. */
export default async function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "admin") redirect("/admin/moderation");
  return children;
}
