import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  Landmark,
  ScrollText,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { getAdminStats } from "@/server/services/admin";
import { listLeaderboardSnapshots } from "@/server/services/leaderboards";
import { cn, formatDateTime, formatNumber, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { SnapshotButton } from "@/components/admin/snapshot-button";

export const metadata: Metadata = { title: "Overview" };

const QUICK_LINKS = [
  {
    href: "/admin/users",
    icon: Users,
    title: "Users & roles",
    body: "Search members, change roles, suspend accounts and apply audited XP adjustments.",
  },
  {
    href: "/admin/economy",
    icon: Wallet,
    title: "XP economy",
    body: "Tune the five scoring weights (must total 100%) and all 100 level thresholds with live milestone checks.",
  },
  {
    href: "/admin/taxonomy",
    icon: Activity,
    title: "Taxonomy",
    body: "Edit the eight categories, add achievement types with base XP, manage skills and missions.",
  },
  {
    href: "/admin/figures",
    icon: Landmark,
    title: "Figures & claims",
    body: "Curate benchmark profiles with sourced milestones and approve or reject ownership claims.",
  },
  {
    href: "/admin/moderation",
    icon: Flag,
    title: "Moderation queue",
    body: "Work through reports on achievements, comments and profiles. Hide content and record resolutions.",
  },
  {
    href: "/admin/audit",
    icon: ScrollText,
    title: "Audit log",
    body: "Every review decision, XP award, role change, config edit and moderation action, append-only.",
  },
];

export default async function AdminOverviewPage() {
  const [stats, snapshots] = await Promise.all([getAdminStats(), listLeaderboardSnapshots(6)]);

  const cards: { label: string; value: string; hint: string; icon: React.ReactNode; tone: string; href?: string }[] = [
    {
      label: "Members",
      value: formatNumber(stats.users),
      hint: `+${formatNumber(stats.newUsers7d)} in the last 7 days`,
      icon: <Users className="size-4" />,
      tone: "bg-primary-soft text-[#c4b5fd]",
      href: "/admin/users",
    },
    {
      label: "Approved achievements",
      value: formatNumber(stats.approvedAchievements),
      hint: `${formatNumber(stats.approvals7d)} approvals in the last 7 days`,
      icon: <Award className="size-4" />,
      tone: "bg-success/12 text-success",
    },
    {
      label: "Pending reviews",
      value: formatNumber(stats.pendingReviews),
      hint: "Waiting in the human review queue",
      icon: <Clock className="size-4" />,
      tone: "bg-warning/12 text-warning",
      href: "/reviews",
    },
    {
      label: "Verified XP awarded",
      value: formatNumber(stats.verifiedXpAwarded),
      hint: "Append-only ledger · approved achievements",
      icon: <ShieldCheck className="size-4" />,
      tone: "bg-success/12 text-success",
    },
    {
      label: "Mission XP awarded",
      value: formatNumber(stats.missionXpAwarded),
      hint: "Unverified, capped, separate from verified XP",
      icon: <TrendingUp className="size-4" />,
      tone: "bg-accent/12 text-accent",
    },
    {
      label: "Open reports",
      value: formatNumber(stats.openReports),
      hint: "Awaiting moderator action",
      icon: <Flag className="size-4" />,
      tone: "bg-danger/12 text-danger",
      href: "/admin/moderation",
    },
    {
      label: "Benchmark profiles",
      value: formatNumber(stats.publicFigures),
      hint: "Curated, source-cited, never on member boards",
      icon: <Landmark className="size-4" />,
      tone: "bg-primary-soft text-[#c4b5fd]",
      href: "/admin/figures",
    },
    {
      label: "Pending claims",
      value: formatNumber(stats.pendingClaims),
      hint: "Ownership claims awaiting a decision",
      icon: <UserPlus className="size-4" />,
      tone: "bg-warning/12 text-warning",
      href: "/admin/figures",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => {
          const inner = (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-faint">{c.label}</span>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", c.tone)}>{c.icon}</span>
              </div>
              <p className="mt-2.5 font-display text-2xl font-bold tabular-nums">{c.value}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-faint">{c.hint}</p>
            </>
          );
          return c.href ? (
            <Link key={c.label} href={c.href} className="card-surface rounded-2xl p-4 transition-colors hover:border-line-strong">
              {inner}
            </Link>
          ) : (
            <div key={c.label} className="card-surface rounded-2xl p-4">
              {inner}
            </div>
          );
        })}
      </div>

      {/* Quick links */}
      <div>
        <h2 className="font-display text-lg font-bold tracking-tight">Console sections</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_LINKS.map((l) => {
            const Icon = l.icon;
            return (
              <Link key={l.href} href={l.href} className="card-surface group flex flex-col rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-line-strong">
                <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-[#c4b5fd]">
                  <Icon className="size-4" />
                </span>
                <h3 className="mt-3 font-display text-base font-bold">{l.title}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-muted">{l.body}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#c4b5fd]">
                  Open <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Snapshot job */}
      <div className="card-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Camera className="size-4 text-[#c4b5fd]" /> Leaderboard snapshots
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Snapshots freeze the current top 50 for the global and every category board. Schedule{" "}
              <code className="rounded bg-elevated px-1.5 py-0.5 text-[11px]">POST /api/cron/snapshots</code> with{" "}
              <code className="rounded bg-elevated px-1.5 py-0.5 text-[11px]">Authorization: Bearer $CRON_SECRET</code> (or run it manually here).
            </p>
          </div>
          <SnapshotButton />
        </div>

        {snapshots.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">
            No snapshots saved yet. Generate the first set to freeze the current standings.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
            {snapshots.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-elevated/30 px-3.5 py-2.5 text-xs">
                <Badge variant="secondary" className="capitalize">
                  {s.scope}
                </Badge>
                <span className="font-semibold">{s.scopeKey || "global"}</span>
                <span className="text-faint">
                  {s.period} · {s.metric} XP
                </span>
                <span className="ml-auto inline-flex items-center gap-1.5 text-faint" title={formatDateTime(s.generatedAt)}>
                  <CheckCircle2 className="size-3.5 text-success" /> {s.entries.length} entries · {relativeTime(s.generatedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
