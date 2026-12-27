import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Award, Clock, FileSearch, Plus, ShieldCheck, XCircle } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { listOwnAchievements } from "@/server/services/achievements";
import { listCategories } from "@/server/services/taxonomy";
import type { AchievementStatus } from "@/lib/types";
import { formatNumber, relativeTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/empty-state";
import { CategoryIcon } from "@/components/category-icon";
import { StatusBadge } from "@/components/status-badge";

export const metadata: Metadata = { title: "Achievement history" };

const FILTERS: { key: string; label: string; statuses?: AchievementStatus[] }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "In review", statuses: ["submitted", "under_review"] },
  { key: "approved", label: "Approved", statuses: ["approved"] },
  { key: "more_evidence_requested", label: "Needs evidence", statuses: ["more_evidence_requested"] },
  { key: "rejected", label: "Rejected", statuses: ["rejected"] },
  { key: "withdrawn", label: "Withdrawn", statuses: ["withdrawn"] },
];

function hrefWith(params: { status?: string; category?: string; q?: string }) {
  const sp = new URLSearchParams();
  if (params.status && params.status !== "all") sp.set("status", params.status);
  if (params.category) sp.set("category", params.category);
  if (params.q) sp.set("q", params.q);
  const qs = sp.toString();
  return qs ? `/achievements?${qs}` : "/achievements";
}

export default async function AchievementsHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; q?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;

  const [all, categories] = await Promise.all([listOwnAchievements(user.id), listCategories()]);
  const statusFilter = FILTERS.find((f) => f.key === sp.status) ?? FILTERS[0];
  const categoryFilter = sp.category && categories.some((c) => c.id === sp.category) ? sp.category : "";
  const q = (sp.q ?? "").trim().toLowerCase();

  const counts = {
    all: all.length,
    pending: all.filter((a) => a.status === "submitted" || a.status === "under_review").length,
    approved: all.filter((a) => a.status === "approved").length,
    more_evidence_requested: all.filter((a) => a.status === "more_evidence_requested").length,
    rejected: all.filter((a) => a.status === "rejected").length,
    withdrawn: all.filter((a) => a.status === "withdrawn").length,
  };

  const filtered = all.filter((a) => {
    if (statusFilter.statuses && !statusFilter.statuses.includes(a.status)) return false;
    if (categoryFilter && a.categoryId !== categoryFilter) return false;
    if (q && !a.title.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) return false;
    return true;
  });

  const totalApprovedXp = all.filter((a) => a.status === "approved").reduce((sum, a) => sum + a.xpAwarded, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Achievement history"
        title="Your achievement ledger"
        description="Every submission you've made, its verification status and the XP it earned — nothing is ever deleted, only superseded."
        actions={
          <Button asChild>
            <Link href="/achievements/new">
              <Plus /> Submit achievement
            </Link>
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryChip icon={<Award className="size-4" />} label="Total submissions" value={counts.all} tone="bg-primary-soft text-[#c4b5fd]" />
        <SummaryChip icon={<ShieldCheck className="size-4" />} label="Approved" value={counts.approved} tone="bg-success/12 text-success" />
        <SummaryChip icon={<Clock className="size-4" />} label="In review" value={counts.pending} tone="bg-warning/12 text-warning" />
        <SummaryChip icon={<FileSearch className="size-4" />} label="Verified XP earned" value={formatNumber(totalApprovedXp)} tone="bg-accent/12 text-accent" />
      </div>

      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => {
            const active = statusFilter.key === f.key;
            const count = counts[f.key as keyof typeof counts] ?? 0;
            return (
              <Link
                key={f.key}
                href={hrefWith({ status: f.key, category: categoryFilter, q })}
                className={
                  active
                    ? "inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary-soft px-3 py-1.5 text-xs font-semibold text-foreground"
                    : "inline-flex items-center gap-1.5 rounded-full border border-border bg-elevated/50 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground"
                }
              >
                {f.label}
                <span className="tabular-nums text-faint">{count}</span>
              </Link>
            );
          })}
        </div>
        <form action="/achievements" method="get" className="mt-3 flex flex-wrap items-center gap-2">
          {statusFilter.key !== "all" ? <input type="hidden" name="status" value={statusFilter.key} /> : null}
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search your submissions…"
            aria-label="Search your submissions"
            className="h-9 min-w-48 flex-1 rounded-xl border border-border bg-background-soft px-3 text-sm placeholder:text-faint focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
          />
          <select
            name="category"
            defaultValue={categoryFilter}
            aria-label="Filter by category"
            className="h-9 cursor-pointer rounded-xl border border-border bg-background-soft px-3 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary" size="sm">
            Apply
          </Button>
        </form>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Award />}
          title={all.length === 0 ? "You haven't submitted anything yet" : "No submissions match these filters"}
          description={
            all.length === 0
              ? "Start with something concrete you finished recently — a course, a project, a competition, a fitness milestone. Attach proof and let a reviewer verify it."
              : "Try a different status or category, or clear your search."
          }
          action={
            all.length === 0 ? (
              <Button asChild>
                <Link href="/achievements/new">
                  <Plus /> Submit your first achievement
                </Link>
              </Button>
            ) : (
              <Button asChild variant="secondary">
                <Link href="/achievements">Clear filters</Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {filtered.map((a) => (
            <Link key={a.id} href={`/achievements/${a.id}`} className="group flex flex-col gap-3 p-4 transition-colors hover:bg-elevated/40 sm:flex-row sm:items-center sm:gap-4">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-xl"
                style={{ backgroundColor: `${a.category?.color ?? "#8b5cf6"}1f`, color: a.category?.color ?? "#8b5cf6" }}
              >
                <CategoryIcon icon={a.category?.icon ?? "sparkles"} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold group-hover:text-[#c4b5fd]">{a.title}</span>
                  {a.evidence.length === 0 && (a.status === "submitted" || a.status === "more_evidence_requested") ? (
                    <Badge variant="warning">No evidence</Badge>
                  ) : null}
                </span>
                <span className="mt-1 block truncate text-xs text-faint">
                  {a.category?.name} · {a.achievementType?.name} · submitted {relativeTime(a.submittedAt)}
                  {a.status === "approved" ? ` · approved ${relativeTime(a.approvedAt)}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                {a.status === "approved" && a.xpAwarded > 0 ? (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-success">
                    <ShieldCheck className="size-3.5" /> +{formatNumber(a.xpAwarded)} XP
                  </span>
                ) : a.status === "rejected" ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
                    <XCircle className="size-3.5" /> 0 XP
                  </span>
                ) : (
                  <span className="text-xs font-medium text-faint">pending review</span>
                )}
                <StatusBadge status={a.status} />
                <ArrowRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </span>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}

function SummaryChip({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone: string }) {
  return (
    <div className="card-surface flex items-center gap-3 rounded-2xl p-4">
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-bold uppercase tracking-wider text-faint">{label}</span>
        <span className="block font-display text-lg font-bold tabular-nums">{value}</span>
      </span>
    </div>
  );
}
