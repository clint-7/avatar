import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { AdminNav } from "@/components/admin/admin-nav";

export const metadata: Metadata = {
  title: { default: "Admin console", template: "%s · Staff · AVATAR" },
};

/**
 * Shared staff shell for /admin/*. Admins see every section; moderators only
 * see the moderation queue (enforced again in the (console) layout and on
 * every admin API route).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  if (user.isSuspended) redirect("/login?error=suspended");
  if (user.role !== "admin" && user.role !== "moderator") redirect("/dashboard");

  const isAdmin = user.role === "admin";

  return (
    <div>
      <div className="mb-6 border-b border-border pb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#c4b5fd]">{isAdmin ? "Admin console" : "Moderation console"}</p>
            <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight">{isAdmin ? "Platform operations" : "Community moderation"}</h1>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-elevated/50 px-3 py-2 text-xs">
            <span className="text-faint">Signed in as</span>
            <span className="font-semibold">@{user.username}</span>
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#c4b5fd]">{user.role}</span>
          </div>
        </div>
        <AdminNav role={user.role} />
      </div>
      {children}
    </div>
  );
}
