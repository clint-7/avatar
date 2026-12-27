import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { listReports } from "@/server/services/social";
import { ModerationManager } from "@/components/admin/moderation-manager";

export const metadata: Metadata = { title: "Moderation" };

const PAGE_SIZE = 20;
const STATUSES = ["active", "open", "reviewing", "resolved", "dismissed", "all"] as const;

export default async function AdminModerationPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/moderation");
  if (user.isSuspended) redirect("/login?error=suspended");
  if (user.role !== "admin" && user.role !== "moderator") redirect("/dashboard");

  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "active";
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);
  const { items, total } = await listReports({ status: status as (typeof STATUSES)[number], page, pageSize: PAGE_SIZE });

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-display text-xl font-bold tracking-tight">Reports &amp; moderation queue</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Member reports on achievements, comments, profiles and claims. Review each one, hide comments that break the rules, and record a resolution note. Every
          decision is written to the append-only audit log. Achievement authenticity decisions belong to reviewers in the{" "}
          <Link href="/reviews" className="font-semibold text-[#c4b5fd] hover:underline">
            review workspace
          </Link>
          .
        </p>
      </div>
      <ModerationManager reports={items} total={total} page={page} pageSize={PAGE_SIZE} status={status} />
    </div>
  );
}
