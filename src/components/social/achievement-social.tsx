"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Flag, Loader2, MessageCircle, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AchievementComment, ReactionType, ReportReason, ReportTargetType } from "@/lib/types";
import { REACTION_META, REACTION_TYPES, REPORT_REASONS } from "@/lib/constants";
import { MAX_COMMENT_LENGTH } from "@/lib/constants";
import { apiRequest, errorMessage } from "@/lib/client";
import { cn, relativeTime } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Label, Select, Textarea } from "@/components/ui/input";

// ---------------------------------------------------------------------------
// Reactions
// ---------------------------------------------------------------------------

export function ReactionBar({
  achievementId,
  initialCounts,
  initialMine,
  signedIn,
  allowReactions = true,
}: {
  achievementId: string;
  initialCounts: Record<ReactionType, number>;
  initialMine: ReactionType | null;
  signedIn: boolean;
  allowReactions?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState<ReactionType | null>(initialMine);
  const [busy, setBusy] = useState<ReactionType | null>(null);

  async function react(type: ReactionType) {
    if (!allowReactions) {
      toast.info("Reactions are turned off for this achievement.");
      return;
    }
    if (!signedIn) {
      toast.info("Sign in to react to achievements.");
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (busy) return;
    setBusy(type);
    try {
      const result = await apiRequest<{ reactions: Record<ReactionType, number>; myReaction: ReactionType | null }>(
        `/api/achievements/${achievementId}/reactions`,
        { body: { type } },
      );
      setCounts(result.reactions);
      setMine(result.myReaction);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {REACTION_TYPES.map((type) => {
        const meta = REACTION_META[type];
        const active = mine === type;
        return (
          <button
            key={type}
            type="button"
            onClick={() => react(type)}
            disabled={busy === type}
            aria-pressed={active}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 disabled:opacity-60",
              active
                ? "border-primary/60 bg-primary-soft text-foreground shadow-[0_0_0_1px_rgba(139,92,246,0.25)]"
                : "border-border bg-elevated text-muted hover:border-line-strong hover:text-foreground",
            )}
          >
            <span aria-hidden="true">{meta.emoji}</span>
            {meta.label}
            <span className="tabular-nums text-faint">{counts[type] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export function CommentThread({
  achievementId,
  initialComments,
  currentUser,
  allowComments = true,
}: {
  achievementId: string;
  initialComments: AchievementComment[];
  currentUser: { id: string; role: string } | null;
  allowComments?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [comments, setComments] = useState(initialComments);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const canModerate = currentUser?.role === "moderator" || currentUser?.role === "admin";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!currentUser) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    const trimmed = body.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const result = await apiRequest<{ comment: AchievementComment }>(`/api/achievements/${achievementId}/comments`, {
        body: { body: trimmed },
      });
      setComments((list) => [...list, result.comment]);
      setBody("");
      toast.success("Comment posted.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (deletingId) return;
    if (!window.confirm("Delete this comment?")) return;
    setDeletingId(id);
    try {
      await apiRequest(`/api/comments/${id}`, { method: "DELETE" });
      setComments((list) => list.filter((c) => c.id !== id));
      toast.success("Comment deleted.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {comments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">
          No comments yet. Be the first to say something useful.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3">
              <Link href={`/@${c.author.username}`} className="shrink-0">
                <Avatar name={c.author.displayName} avatarUrl={c.author.avatarUrl} size="sm" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                  <Link href={`/@${c.author.username}`} className="font-semibold hover:text-[#c4b5fd]">
                    {c.author.displayName}
                  </Link>
                  {c.author.isDemo ? <DemoBadge /> : null}
                  <span className="text-xs text-faint">
                    @{c.author.username} · Lv {c.author.level} · {relativeTime(c.createdAt)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{c.body}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  {(currentUser?.id === c.userId || canModerate) ? (
                    <button
                      type="button"
                      onClick={() => remove(c.id)}
                      disabled={deletingId === c.id}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-faint transition-colors hover:text-danger disabled:opacity-50"
                    >
                      {deletingId === c.id ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />} Delete
                    </button>
                  ) : null}
                  {currentUser?.id !== c.userId ? <ReportButton targetType="comment" targetId={c.id} signedIn={Boolean(currentUser)} iconOnly /> : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {allowComments ? (
        currentUser ? (
          <form onSubmit={submit} className="flex flex-col gap-2 border-t border-border pt-4">
            <Label htmlFor="comment-body" className="mb-0">
              Add a comment
            </Label>
            <Textarea
              id="comment-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share specific feedback or ask a thoughtful question…"
              maxLength={MAX_COMMENT_LENGTH}
              className="min-h-20"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-faint">
                {body.length}/{MAX_COMMENT_LENGTH}
              </span>
              <Button type="submit" size="sm" disabled={busy || !body.trim()}>
                {busy ? <Loader2 className="animate-spin" /> : <Send />} Post comment
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="flex items-center gap-2 text-sm text-muted">
              <MessageCircle className="size-4" /> Sign in to join the conversation.
            </p>
            <Button asChild size="sm" variant="secondary">
              <Link href={`/login?next=${encodeURIComponent(pathname)}`}>Sign in</Link>
            </Button>
          </div>
        )
      ) : (
        <p className="border-t border-border pt-4 text-sm text-muted">Comments are turned off for this achievement.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

export function ReportButton({
  targetType,
  targetId,
  signedIn,
  iconOnly = false,
  label = "Report",
  className,
}: {
  targetType: ReportTargetType;
  targetId: string;
  signedIn: boolean;
  iconOnly?: boolean;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("spam");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function trigger() {
    if (!signedIn) {
      toast.info("Sign in to report content.");
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setOpen(true);
    setDone(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest("/api/reports", { body: { targetType, targetId, reason, details: details.trim() } });
      setDone(true);
      toast.success("Report submitted. A moderator will review it.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={trigger}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-lg text-xs font-medium text-faint transition-colors hover:text-danger",
          !iconOnly && "border border-border bg-elevated px-3 py-1.5 hover:border-danger/40",
          iconOnly && "p-1",
          className,
        )}
        aria-label={iconOnly ? "Report comment" : undefined}
        title={iconOnly ? "Report" : undefined}
      >
        <Flag className="size-3.5" />
        {iconOnly ? null : label}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Report content"
          description="Reports go to human moderators. False reports may be ignored or actioned."
        >
          {done ? (
            <>
              <p className="rounded-xl border border-success/25 bg-success/10 px-4 py-3 text-sm text-foreground">
                Thanks — your report is in the moderation queue.
              </p>
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div>
                <Label htmlFor="report-reason">Reason</Label>
                <Select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
                  {REPORT_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="report-details">Details (optional)</Label>
                <Textarea
                  id="report-details"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="What should the moderator know?"
                  maxLength={1000}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : <Flag />} Submit report
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
