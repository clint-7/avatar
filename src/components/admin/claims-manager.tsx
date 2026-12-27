"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Check, ExternalLink, Loader2, ShieldQuestion, X } from "lucide-react";
import { toast } from "sonner";
import type { PublicFigureClaim } from "@/lib/types";
import { apiRequest, ApiClientError, errorMessage } from "@/lib/client";
import { cn, formatDate, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/input";

type Filter = "pending" | "approved" | "rejected" | "all";

const STATUS_BADGE: Record<PublicFigureClaim["verificationStatus"], { label: string; variant: "warning" | "success" | "danger" }> = {
  pending: { label: "Pending review", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
};

export function ClaimsManager({ claims }: { claims: PublicFigureClaim[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("pending");
  const [decision, setDecision] = useState<{ claim: PublicFigureClaim; verdict: "approved" | "rejected" } | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      pending: claims.filter((c) => c.verificationStatus === "pending").length,
      approved: claims.filter((c) => c.verificationStatus === "approved").length,
      rejected: claims.filter((c) => c.verificationStatus === "rejected").length,
      all: claims.length,
    }),
    [claims],
  );
  const visible = filter === "all" ? claims : claims.filter((c) => c.verificationStatus === filter);

  function openDecision(claim: PublicFigureClaim, verdict: "approved" | "rejected") {
    setDecision({ claim, verdict });
    setNotes("");
    setError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!decision || busy) return;
    setError(null);
    if (decision.verdict === "rejected" && notes.trim().length < 3) {
      setError("Add a short note for the claimant explaining why the claim was rejected.");
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/admin/claims/${decision.claim.id}`, {
        method: "PATCH",
        body: { decision: decision.verdict, adminNotes: notes.trim() },
      });
      toast.success(
        decision.verdict === "approved"
          ? `Claim approved. ${decision.claim.publicFigureName ?? "The profile"} is now linked to @${decision.claim.username ?? "the claimant"}.`
          : "Claim rejected. The claimant has been notified.",
      );
      setDecision(null);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) setError(Object.values(err.fieldErrors)[0]?.[0] ?? err.message);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(["pending", "approved", "rejected", "all"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition-colors",
                filter === f ? "border-primary/50 bg-primary-soft text-foreground" : "border-border bg-elevated/40 text-muted hover:text-foreground",
              )}
            >
              {f} <span className="ml-0.5 tabular-nums opacity-70">{counts[f]}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-faint">Approving a claim marks the profile as claimed and links it to the member — the estimated score stays an estimate.</p>
      </div>

      {visible.length === 0 ? (
        <div className="card-surface flex flex-col items-center rounded-2xl px-6 py-12 text-center">
          <ShieldQuestion className="mb-3 size-5 text-faint" />
          <p className="font-semibold">No {filter === "all" ? "" : filter} claims</p>
          <p className="mt-1 text-sm text-muted">Ownership claims submitted from benchmark profiles appear here for manual review.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((c) => {
            const badge = STATUS_BADGE[c.verificationStatus];
            return (
              <div key={c.id} className="card-surface rounded-2xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold">{c.publicFigureName ?? "Benchmark profile"}</h3>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <Badge variant="outline">{c.relationship === "self" ? "Claiming: self" : "Authorised representative"}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Claimant:{" "}
                      {c.username ? (
                        <Link href={`/@${c.username}`} className="font-semibold text-foreground hover:underline">
                          @{c.username}
                        </Link>
                      ) : (
                        "unknown member"
                      )}{" "}
                      · {c.contactEmail} · submitted {relativeTime(c.createdAt)} ({formatDate(c.createdAt)})
                    </p>
                  </div>
                  {c.verificationStatus === "pending" ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button type="button" size="sm" onClick={() => openDecision(c, "approved")}>
                        <Check /> Approve
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={() => openDecision(c, "rejected")} className="text-danger">
                        <X /> Reject
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div className="mt-3 rounded-xl border border-border bg-elevated/40 px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Claimant&apos;s statement</p>
                  <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{c.statement}</p>
                </div>

                {c.adminNotes || c.reviewedAt ? (
                  <p className="mt-2.5 flex flex-wrap items-center gap-x-2 text-xs text-faint">
                    <BadgeCheck className="size-3.5" />
                    {c.reviewedAt ? `Decided ${formatDate(c.reviewedAt)}` : "Decision recorded"}
                    {c.adminNotes ? <span className="text-muted">· Notes: {c.adminNotes}</span> : null}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(decision)} onOpenChange={(open) => !open && !busy && setDecision(null)}>
        {decision ? (
          <DialogContent
            title={decision.verdict === "approved" ? "Approve this claim?" : "Reject this claim?"}
            description={
              decision.verdict === "approved"
                ? `This links the benchmark profile “${decision.claim.publicFigureName ?? "profile"}” to @${decision.claim.username ?? "the claimant"} and marks it as claimed & verified.`
                : "The claim is marked rejected and the claimant is notified. They may submit a new claim later with better verification."
            }
          >
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <div className="rounded-xl border border-border bg-elevated/40 px-3.5 py-3 text-xs leading-relaxed text-muted">
                <p className="font-semibold text-foreground">Verify before approving</p>
                <p className="mt-1">
                  Check the contact email against an official website or verified account, and make sure you have actually verified the claimed identity or
                  authorisation. Do not approve based on the statement alone.
                </p>
                <p className="mt-2 flex items-center gap-1.5">
                  <ExternalLink className="size-3.5 shrink-0" /> Contact: <span className="font-medium text-foreground">{decision.claim.contactEmail}</span>
                </p>
              </div>
              <div>
                <Label htmlFor="claim-notes">Admin notes {decision.verdict === "rejected" ? "(required)" : "(optional)"}</Label>
                <Textarea
                  id="claim-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    decision.verdict === "approved"
                      ? "How you verified the identity (e.g. official website + email domain match)…"
                      : "Explain what additional verification is needed…"
                  }
                  maxLength={1000}
                  disabled={busy}
                  className="min-h-24"
                />
                <p className="mt-1 text-[11px] text-faint">These notes are shared with the claimant.</p>
              </div>
              {error ? <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p> : null}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDecision(null)} disabled={busy}>
                  Cancel
                </Button>
                <Button type="submit" variant={decision.verdict === "approved" ? "default" : "destructive"} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : decision.verdict === "approved" ? <BadgeCheck /> : <X />}
                  {decision.verdict === "approved" ? "Approve claim" : "Reject claim"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
