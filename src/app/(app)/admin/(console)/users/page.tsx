import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { UserRole } from "@/lib/types";
import { USER_ROLES } from "@/lib/constants";
import { getSessionUser } from "@/server/auth/session";
import { listUsers } from "@/server/services/admin";
import { UsersManager } from "@/components/admin/users-manager";

export const metadata: Metadata = { title: "Users & roles" };

const PAGE_SIZE = 20;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; page?: string }>;
}) {
  const admin = await getSessionUser();
  if (!admin) redirect("/login?next=/admin/users");

  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const role = (USER_ROLES as readonly string[]).includes(sp.role ?? "") ? (sp.role as UserRole) : "all";
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);

  const { items, total } = await listUsers({ q, role, page, pageSize: PAGE_SIZE });

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-display text-xl font-bold tracking-tight">Users, roles &amp; adjustments</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Promote reviewers and moderators, suspend accounts, or apply an audited unverified XP adjustment. Nobody can change their own role or suspension, and the
          last active administrator cannot be demoted.
        </p>
      </div>
      <UsersManager
        users={items}
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        query={{ q, role }}
        currentAdminId={admin.id}
      />
    </div>
  );
}
