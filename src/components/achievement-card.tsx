import Link from "next/link";
import { Award, Clock, Flame, MessageCircle, Sparkles } from "lucide-react";
import type { AchievementWithRelations } from "@/lib/types";
import { cn, formatNumber, relativeTime, truncate } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { CategoryChip } from "@/components/category-icon";
import { StatusBadge } from "@/components/status-badge";

export function AchievementCard({
  achievement: a,
  showAuthor = true,
  showStatus = false,
  className,
}: {
  achievement: AchievementWithRelations;
  showAuthor?: boolean;
  showStatus?: boolean;
  className?: string;
}) {
  const approved = a.status === "approved";
  return (
    <article
      className={cn(
        "card-surface group relative flex flex-col gap-3 rounded-2xl p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {a.category ? <CategoryChip name={a.category.name} icon={a.category.icon} color={a.category.color} /> : null}
        {a.isProject ? (
          <Badge variant="secondary" className="gap-1">
            <Sparkles className="size-3" /> Project
          </Badge>
        ) : null}
        {showStatus && !approved ? <StatusBadge status={a.status} /> : null}
        <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-faint">
          <Clock className="size-3" />
          {relativeTime(approved ? a.approvedAt : a.submittedAt)}
        </span>
      </div>

      <div>
        <h3 className="font-display text-[17px] font-semibold leading-snug tracking-tight">
          <Link href={`/achievements/${a.id}`} className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring/60">
            {a.title}
          </Link>
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{truncate(a.description, 170)}</p>
      </div>

      {a.skills.length ? (
        <div className="flex flex-wrap gap-1.5">
          {a.skills.map((s) => (
            <span key={s.id} className="rounded-md bg-elevated px-2 py-0.5 text-[11px] font-medium text-muted">
              {s.name}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
        {showAuthor ? (
          <Link
            href={`/@${a.author.username}`}
            className="relative z-10 flex min-w-0 items-center gap-2 rounded-lg outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Avatar name={a.author.displayName} avatarUrl={a.author.avatarUrl} size="sm" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                <span className="truncate">{a.author.displayName}</span>
                {a.author.isDemo ? <DemoBadge /> : null}
              </span>
              <span className="block truncate text-[11px] text-faint">
                @{a.author.username} · Lv {a.author.level}
              </span>
            </span>
          </Link>
        ) : (
          <span className="text-xs text-faint">Lv {a.author.level}</span>
        )}

        <div className="flex shrink-0 items-center gap-3 text-xs text-muted">
          {approved && a.xpAwarded > 0 ? (
            <span className="inline-flex items-center gap-1 font-bold text-[#c4b5fd]">
              <Award className="size-3.5" />+{formatNumber(a.xpAwarded)} XP
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1" title="Reactions">
            <Flame className="size-3.5" />
            {a.reactionCount}
          </span>
          <span className="inline-flex items-center gap-1" title="Comments">
            <MessageCircle className="size-3.5" />
            {a.commentCount}
          </span>
        </div>
      </div>
    </article>
  );
}
