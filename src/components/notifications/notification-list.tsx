"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  BellOff,
  CheckCheck,
  CircleAlert,
  FileSearch,
  Gauge,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Notification } from "@/lib/types";
import { apiRequest, errorMessage } from "@/lib/client";
import { cn, relativeTime } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

const TYPE_META: Record<string, { icon: React.ReactNode; tone: string }> = {
  achievement_approved: { icon: <Award className="size-4" />, tone: "bg-success/12 text-success" },
  achievement_rejected: { icon: <XCircle className="size-4" />, tone: "bg-danger/12 text-danger" },
  more_evidence_requested: { icon: <FileSearch className="size-4" />, tone: "bg-warning/12 text-warning" },
  level_up: { icon: <TrendingUp className="size-4" />, tone: "bg-primary-soft text-[#c4b5fd]" },
  new_follower: { icon: <UserPlus className="size-4" />, tone: "bg-accent/12 text-accent" },
  new_reaction: { icon: <Sparkles className="size-4" />, tone: "bg-accent/12 text-accent" },
  new_comment: { icon: <MessageCircle className="size-4" />, tone: "bg-accent/12 text-accent" },
  admin_adjustment: { icon: <Gauge className="size-4" />, tone: "bg-warning/12 text-warning" },
  claim_decision: { icon: <ShieldCheck className="size-4" />, tone: "bg-primary-soft text-[#c4b5fd]" },
  claim_submitted: { icon: <CircleAlert className="size-4" />, tone: "bg-warning/12 text-warning" },
  account_update: { icon: <ShieldCheck className="size-4" />, tone: "bg-elevated text-muted" },
};

export function NotificationList({ initialItems, initialUnread }: { initialItems: Notification[]; initialUnread: number }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [unread, setUnread] = useState(initialUnread);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [busyAll, setBusyAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => (tab === "unread" ? items.filter((n) => !n.readAt) : items), [items, tab]);

  async function markAll() {
    if (busyAll || unread === 0) return;
    setBusyAll(true);
    try {
      await apiRequest("/api/notifications/read", { body: {} });
      const now = new Date().toISOString();
      setItems((list) => list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
      setUnread(0);
      toast.success("All notifications marked as read.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyAll(false);
    }
  }

  async function markOne(n: Notification) {
    if (n.readAt || busyId) return;
    setBusyId(n.id);
    try {
      await apiRequest("/api/notifications/read", { body: { ids: [n.id] } });
      const now = new Date().toISOString();
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: now } : x)));
      setUnread((c) => Math.max(0, c - 1));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={cn(
              "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "all" ? "bg-elevated text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            All <span className="ml-1 tabular-nums text-faint">{items.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("unread")}
            className={cn(
              "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "unread" ? "bg-elevated text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            Unread <span className="ml-1 tabular-nums text-faint">{unread}</span>
          </button>
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={markAll} disabled={busyAll || unread === 0}>
          {busyAll ? <Loader2 className="animate-spin" /> : <CheckCheck />} Mark all as read
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={tab === "unread" ? <BellOff /> : <Bell />}
          title={tab === "unread" ? "You're all caught up" : "No notifications yet"}
          description={
            tab === "unread"
              ? "New follows, reactions, comments and review decisions will appear here."
              : "When someone follows you, reacts to your work, or a reviewer makes a decision, you'll hear about it here."
          }
          action={
            tab === "unread" ? (
              <Button type="button" variant="secondary" onClick={() => setTab("all")}>
                View all notifications
              </Button>
            ) : (
              <Button asChild variant="secondary">
                <Link href="/feed">Explore the feed</Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {visible.map((n) => {
            const meta = TYPE_META[n.type] ?? { icon: <Bell className="size-4" />, tone: "bg-elevated text-muted" };
            const unreadItem = !n.readAt;
            return (
              <div key={n.id} className={cn("relative flex items-start gap-3 px-4 py-3.5 transition-colors sm:px-5", unreadItem ? "bg-primary-soft/35" : "hover:bg-elevated/30")}>
                {unreadItem ? <span className="absolute left-1.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-[#a78bfa]" aria-label="Unread" /> : null}
                <span className="relative shrink-0">
                  {n.actorUsername ? (
                    <Avatar name={n.actorUsername} avatarUrl={n.actorAvatarUrl} size="md" />
                  ) : (
                    <span className={cn("grid size-10 place-items-center rounded-full", meta.tone)}>{meta.icon}</span>
                  )}
                  {n.actorUsername ? (
                    <span className={cn("absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full ring-2 ring-card", meta.tone)}>{meta.icon}</span>
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm leading-snug", unreadItem ? "font-semibold text-foreground" : "font-medium text-muted")}>{n.title}</p>
                  {n.body ? <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{n.body}</p> : null}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
                    <span>{relativeTime(n.createdAt)}</span>
                    {n.link ? (
                      <Link href={n.link} onClick={() => void markOne(n)} className="font-semibold text-[#c4b5fd] hover:underline">
                        Open
                      </Link>
                    ) : null}
                    {unreadItem ? (
                      <button
                        type="button"
                        onClick={() => void markOne(n)}
                        disabled={busyId === n.id}
                        className="inline-flex cursor-pointer items-center gap-1 font-medium text-faint transition-colors hover:text-foreground disabled:opacity-50"
                      >
                        {busyId === n.id ? <Loader2 className="size-3 animate-spin" /> : <CheckCheck className="size-3" />} Mark read
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
