"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Eye, Flag, Loader2, MessageSquareOff, ShieldCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { Report, ReportStatus } from "@/lib/types";
import { REPORT_REASONS, REPORT_TARGET_LABELS } from "@/lib/constants";
import { ApiClientError, apiRequest, errorMessage } from "@/lib/client";
import { cn, formatDateTime, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

const STATUS_META: Record<ReportStatus, { label: string; variant: "warning" | "default" | "success" | "outline" }> = {
  open: { label: "Open", variant: "warning" },
  reviewing: { label: "Reviewing", variant: "default" },
  resolved: { label: "Resolved", variant: "success" },
  dismissed: { label: "Dismissed", variant: "outline" },
};

const REASON_LABEL = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label])) as Record<string, string>;

const TABS: { key: string; label: string }[] = [
  { key: "active", label: "Needs attention" },
  { key: "open", label: "Open" },
  { key: "reviewing", label: "Reviewing" },
  { key: "resolved", label: "Resolved" },
  { key: "dismissed", label: "Dismissed" },
  { key: "all", label: "All" },
];

function targetHref(report: Report): string | null {
  if (report.targetType === "achievement") return `/achievements/${report.targetId}`;
  if (report.targetType === "profile" && report.preview?.startsWith("Profile: @")) return `/@${report.preview.slice("Profile: @".length)}`;
  return null;
}

export function ModerationManager({
  reports,
  total,
  page,
  pageSize,
  status,
}: {
  reports: Report[];
  total: number;
  page: number;
  pageSize: number;
  status: string;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ report: Report; status: "reviewing" | "resolved" | "dismissed" } | null>(null);
  const [notes, setNotes] = useState("");
  const [hideComment, setHideComment] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function hrefFor(overrides: { status?: string; page?: number }) {
    const next = { status, page, ...overrides };
    const sp = new URLSearchParams();
    if (next.status !== "active") sp.set("status", next.status ?? "active");
    if ((next.page ?? 1) > 1) sp.set("page", String(next.page));
    const qs = sp.toString();
    return qs ? `/admin/moderation?${qs}` : "/admin/moderation";
  }

  function openDialog(report: Report, next: "reviewing" | "resolved" | "dismissed") {
    setDialog({ report, status: next });
    setNotes("");
    setHideComment(false);
    setError(null);
  }

  async function quickReviewing(report: Report) {
    if (busyId) return;
    setBusyId(report.id);
    try {
      await apiRequest(`/api/reports/${report.id}`, { method: "PATCH", body: { status: "reviewing", resolutionNotes: "" } });
      toast.success("Report marked as reviewing.");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!dialog || saving) return;
    setError(null);
    if (dialog.status !== "reviewing" && notes.trim().length < 3) {
      setError("Add a short resolution note so other moderators understand what was decided.");
      return;
    }
    setSaving(true);
    try {
      const hiding = dialog.report.targetType === "comment" && hideComment && dialog.status !== "reviewing";
      await apiRequest(`/api/reports/${dialog.report.id}`, {
        method: "PATCH",
        body: { status: dialog.status, resolutionNotes: notes.trim(), ...(hiding ? { hideComment: true } : {}) },
      });
      toast.success(
        dialog.status === "resolved"
          ? hiding
            ? "Report resolved and the comment was hidden."
            : "Report resolved."
          : dialog.status === "dismissed"
            ? "Report dismissed."
            : "Report marked as reviewing.",
      );
      setDialog(null);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) setError(Object.values(err.fieldErrors)[0]?.[0] ?? err.message);
      else setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Status tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={hrefFor({ status: t.key, page: 1 })}
              aria-current={status === t.key ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                status === t.key ? "border-primary/50 bg-primary-soft text-foreground" : "border-border bg-elevated/40 text-muted hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <p className="text-xs text-muted">
          <span className="font-semibold text-foreground">{total}</span> report{total === 1 ? "" : "s"} in this view
        </p>
      </div>

      {reports.length === 0 ? (
        <div className="card-surface flex flex-col items-center rounded-2xl px-6 py-14 text-center">
          <ShieldCheck className="mb-3 size-6 text-success" />
          <p className="font-display text-base font-bold">Nothing to moderate here</p>
          <p className="mt-1 max-w-sm text-sm text-muted">
            {status === "active"
              ? "No open or in-review reports. New reports from members appear here automatically."
              : "No reports with this status yet."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {reports.map((r) => {
            const meta = STATUS_META[r.status];
            const active = r.status === "open" || r.status === "reviewing";
            const busy = busyId === r.id;
            const href = targetHref(r);
            return (
              <article key={r.id} className={cn("card-surface rounded-2xl p-4", !active && "opacity-85")}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">{REPORT_TARGET_LABELS[r.targetType]}</Badge>
                      <Badge variant="outline">{REASON_LABEL[r.reason] ?? r.reason}</Badge>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      <span className="text-[11px] text-faint" title={formatDateTime(r.createdAt)}>
                        {relativeTime(r.createdAt)}
                      </span>
                    </div>

                    <div className="mt-2.5 rounded-xl border border-border bg-elevated/40 px-3.5 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Reported {REPORT_TARGET_LABELS[r.targetType].toLowerCase()}</p>
                      <p className="mt-0.5 break-words text-sm font-medium">
                        {r.preview ?? `${r.targetType} ${r.targetId}`}
                        {href ? (
                          <Link href={href} className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-[#c4b5fd] hover:underline" target="_blank">
                            <Eye className="size-3" /> Open
                          </Link>
                        ) : null}
                      </p>
                    </div>

                    {r.details ? (
                      <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-faint">Details: </span>
                        {r.details}
                      </p>
                    ) : null}

                    <p className="mt-2 text-xs text-faint">
                      Reported by{" "}
                      {r.reporterUsername ? (
                        <Link href={`/@${r.reporterUsername}`} className="font-semibold text-muted hover:underline">
                          @{r.reporterUsername}
                        </Link>
                      ) : (
                        "a former member"
                      )}{" "}
                      · <span className="font-mono text-[10px]">#{r.id.slice(0, 8)}</span>
                    </p>

                    {r.resolutionNotes ? (
                      <p className="mt-2 rounded-xl bg-success/[0.07] px-3.5 py-2 text-xs leading-relaxed text-muted">
                        <span className="font-semibold text-foreground">Resolution: </span>
                        {r.resolutionNotes}
                      </p>
                    ) : null}
                  </div>

                  {active ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {r.status === "open" ? (
                        <Button type="button" size="sm" variant="secondary" onClick={() => void quickReviewing(r)} disabled={busy}>
                          {busy ? <Loader2 className="animate-spin" /> : <Clock />} Reviewing
                        </Button>
                      ) : null}
                      <Button type="button" size="sm" onClick={() => openDialog(r, "resolved")}>
                        <CheckCircle2 /> Resolve
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => openDialog(r, "dismissed")}>
                        <XCircle /> Dismiss
                      </Button>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            {page > 1 ? (
              <Link href={hrefFor({ page: page - 1 })} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:text-foreground">
                Previous
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link href={hrefFor({ page: page + 1 })} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:text-foreground">
                Next
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && !saving && setDialog(null)}>
        {dialog ? (
          <DialogContent
            title={dialog.status === "resolved" ? "Resolve this report?" : dialog.status === "dismissed" ? "Dismiss this report?" : "Mark as reviewing?"}
            description={
              dialog.status === "resolved"
                ? "Resolving closes the report. Add a note describing what you found or did; the reporter is not shown your identity."
                : dialog.status === "dismissed"
                  ? "Dismissing closes the report with no action against the reported content."
                  : "Marking as reviewing tells other moderators you are looking into it."
            }
          >
            <form onSubmit={submit} noValidate className="flex flex-col gap-4">
              <div className="rounded-xl border border-border bg-elevated/40 px-3.5 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Flag className="size-3.5 text-warning" />
                  <Badge variant="secondary">{REPORT_TARGET_LABELS[dialog.report.targetType]}</Badge>
                  <Badge variant="outline">{REASON_LABEL[dialog.report.reason] ?? dialog.report.reason}</Badge>
                </div>
                <p className="mt-1.5 break-words text-sm text-muted">{dialog.report.preview ?? dialog.report.targetId}</p>
              </div>

              <div>
                <Label htmlFor="mod-notes">{dialog.status === "reviewing" ? "Internal note (optional)" : "Resolution note"}</Label>
                <Textarea
                  id="mod-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    dialog.status === "resolved"
                      ? "What did you find, and what action was taken?"
                      : dialog.status === "dismissed"
                        ? "Why is no action needed?"
                        : "Who is looking into this?"
                  }
                  maxLength={1000}
                  disabled={saving}
                  className="min-h-24"
                />
                <p className="mt-1 text-[11px] text-faint">Stored on the report and in the audit log, visible to staff only.</p>
              </div>

              {dialog.report.targetType === "comment" && dialog.status !== "reviewing" ? (
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-border bg-elevated/40 px-3.5 py-3">
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <MessageSquareOff className="size-4 text-danger" /> Hide the reported comment
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      Sets the comment to hidden so it disappears from the achievement page for everyone except its author and staff.
                    </span>
                  </span>
                  <Switch checked={hideComment} onCheckedChange={setHideComment} aria-label="Hide the reported comment" />
                </label>
              ) : null}

              {error ? <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p> : null}

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDialog(null)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" variant={dialog.status === "dismissed" ? "secondary" : "default"} disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" /> : dialog.status === "dismissed" ? <XCircle /> : <CheckCircle2 />}
                  {dialog.status === "resolved" ? "Resolve report" : dialog.status === "dismissed" ? "Dismiss report" : "Mark reviewing"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
