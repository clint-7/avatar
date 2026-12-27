"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Coins, Loader2, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import type { UserRole } from "@/lib/types";
import type { AdminUserRow } from "@/server/services/admin";
import { USER_ROLES } from "@/lib/constants";
import { apiRequest, ApiClientError, errorMessage } from "@/lib/client";
import { countryFlag } from "@/lib/countries";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";

const ROLE_LABEL: Record<UserRole, string> = {
  user: "Member",
  reviewer: "Reviewer",
  moderator: "Moderator",
  admin: "Admin",
};

export function UsersManager({
  users,
  total,
  page,
  pageSize,
  query,
  currentAdminId,
}: {
  users: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
  query: { q: string; role: string };
  currentAdminId: string;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<AdminUserRow | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);

  async function updateUser(user: AdminUserRow, input: { role?: UserRole; suspended?: boolean }, successMessage: string) {
    if (busyId) return;
    setBusyId(user.id);
    try {
      await apiRequest(`/api/admin/users/${user.id}`, { body: input });
      toast.success(successMessage);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  function openAdjust(user: AdminUserRow) {
    setAdjustTarget(user);
    setAmount("");
    setReason("");
    setErrors({});
    setFormError(null);
  }

  async function submitAdjust(event: React.FormEvent) {
    event.preventDefault();
    if (!adjustTarget || adjusting) return;
    setErrors({});
    setFormError(null);
    const parsed = Number(amount);
    if (!Number.isInteger(parsed) || parsed === 0) {
      setErrors({ amount: ["Enter a non-zero whole number (positive adds XP, negative removes it)."] });
      return;
    }
    if (reason.trim().length < 5) {
      setErrors({ reason: ["Explain the reason for this adjustment (at least 5 characters) — it goes in the audit log."] });
      return;
    }
    setAdjusting(true);
    try {
      const result = await apiRequest<{ newTotalXp: number; newLevel: number }>("/api/admin/xp/adjust", {
        body: { userId: adjustTarget.id, amount: parsed, reason: reason.trim() },
      });
      toast.success(`Adjusted @${adjustTarget.username} by ${parsed > 0 ? "+" : ""}${formatNumber(parsed)} XP`, {
        description: `New total ${formatNumber(result.newTotalXp)} XP · Level ${result.newLevel}. Recorded as unverified XP with an audit entry.`,
      });
      setAdjustTarget(null);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) setErrors(error.fieldErrors);
      setFormError(errorMessage(error));
    } finally {
      setAdjusting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function pageHref(p: number) {
    const sp = new URLSearchParams();
    if (query.q) sp.set("q", query.q);
    if (query.role && query.role !== "all") sp.set("role", query.role);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `/admin/users?${qs}` : "/admin/users";
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Filters */}
      <form action="/admin/users" method="get" className="card-surface grid gap-2 rounded-2xl p-3.5 sm:grid-cols-[minmax(0,1fr)_170px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input name="q" defaultValue={query.q} placeholder="Search username or display name…" aria-label="Search users" className="pl-9" />
        </div>
        <Select name="role" defaultValue={query.role} aria-label="Filter by role">
          <option value="all">All roles</option>
          {USER_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          <span className="font-semibold text-foreground">{formatNumber(total)}</span> user{total === 1 ? "" : "s"}
          {query.q ? ` matching “${query.q}”` : ""}
        </span>
        <span>Role changes and suspensions take effect immediately and are written to the audit log.</span>
      </div>

      {/* Table (desktop) */}
      <div className="card-surface hidden overflow-hidden rounded-2xl lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-faint">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Level</th>
                <th className="px-4 py-3 text-right">Verified XP</th>
                <th className="px-4 py-3 text-right">Total XP</th>
                <th className="px-4 py-3 text-right">Achievements</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => {
                const self = u.id === currentAdminId;
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} className={cn("align-middle", u.isSuspended && "bg-danger/[0.04]")}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.displayName} avatarUrl={u.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <Link href={`/@${u.username}`} className="flex items-center gap-1.5 truncate font-semibold hover:underline">
                            {u.displayName} {u.isDemo ? <DemoBadge /> : null} {self ? <Badge variant="default">You</Badge> : null}
                          </Link>
                          <p className="truncate text-xs text-faint">
                            @{u.username}
                            {u.email ? ` · ${u.email}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        aria-label={`Role for @${u.username}`}
                        disabled={self || busy}
                        onChange={(e) => {
                          const role = e.target.value as UserRole;
                          void updateUser(u, { role }, `@${u.username} is now ${ROLE_LABEL[role]}.`);
                        }}
                        className="h-9 cursor-pointer rounded-lg border border-border bg-background-soft px-2 text-xs font-semibold focus-visible:border-primary/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {USER_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {u.isSuspended ? <Badge variant="danger">Suspended</Badge> : <Badge variant="success">Active</Badge>}
                      {!u.onboardingCompleted ? (
                        <span className="ml-1 text-[10px] text-faint">onboarding</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right font-display font-bold tabular-nums">{u.level}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNumber(u.verifiedXp)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(u.totalXp)}
                      {u.adminAdjustmentXp !== 0 ? (
                        <span className={cn("block text-[10px] font-semibold", u.adminAdjustmentXp > 0 ? "text-accent" : "text-warning")}>
                          {u.adminAdjustmentXp > 0 ? "+" : ""}
                          {formatNumber(u.adminAdjustmentXp)} adj
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums">
                      <span className="font-semibold text-success">{u.approvedAchievements}</span> approved
                      <span className="block text-faint">{u.pendingAchievements} pending</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button type="button" size="sm" variant="secondary" onClick={() => openAdjust(u)} disabled={busy}>
                          <Coins /> Adjust XP
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={self || busy}
                          onClick={() => {
                            if (
                              !u.isSuspended &&
                              !window.confirm(`Suspend @${u.username}? They will be signed out and their public content hidden until reactivated.`)
                            ) {
                              return;
                            }
                            void updateUser(
                              u,
                              { suspended: !u.isSuspended },
                              u.isSuspended ? `@${u.username} was reactivated.` : `@${u.username} was suspended.`,
                            );
                          }}
                          className={u.isSuspended ? "text-success" : "text-danger"}
                        >
                          {busy ? <Loader2 className="animate-spin" /> : u.isSuspended ? <RotateCcw /> : <Ban />}
                          {u.isSuspended ? "Reactivate" : "Suspend"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {users.length === 0 ? <p className="px-4 py-10 text-center text-sm text-muted">No users match these filters.</p> : null}
      </div>

      {/* Cards (mobile / tablet) */}
      <div className="flex flex-col gap-3 lg:hidden">
        {users.map((u) => {
          const self = u.id === currentAdminId;
          const busy = busyId === u.id;
          return (
            <div key={u.id} className="card-surface rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <Avatar name={u.displayName} avatarUrl={u.avatarUrl} size="md" />
                <div className="min-w-0 flex-1">
                  <Link href={`/@${u.username}`} className="flex flex-wrap items-center gap-1.5 font-semibold hover:underline">
                    {u.displayName} {u.isDemo ? <DemoBadge /> : null} {self ? <Badge variant="default">You</Badge> : null}
                  </Link>
                  <p className="truncate text-xs text-faint">@{u.username}{u.email ? ` · ${u.email}` : ""}</p>
                </div>
                {u.isSuspended ? <Badge variant="danger">Suspended</Badge> : <Badge variant="success">Active</Badge>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-elevated/60 px-2 py-1.5">
                  <p className="font-display text-sm font-bold tabular-nums">{u.level}</p>
                  <p className="text-[10px] text-faint">Level</p>
                </div>
                <div className="rounded-lg bg-elevated/60 px-2 py-1.5">
                  <p className="font-display text-sm font-bold tabular-nums">{formatNumber(u.verifiedXp)}</p>
                  <p className="text-[10px] text-faint">Verified XP</p>
                </div>
                <div className="rounded-lg bg-elevated/60 px-2 py-1.5">
                  <p className="font-display text-sm font-bold tabular-nums">{formatNumber(u.totalXp)}</p>
                  <p className="text-[10px] text-faint">Total XP</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-faint">
                {u.approvedAchievements} approved · {u.pendingAchievements} pending · joined {formatDate(u.createdAt)}
                {u.countryCode ? ` · ${countryFlag(u.countryCode)} ${u.countryCode}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  aria-label={`Role for @${u.username}`}
                  disabled={self || busy}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    void updateUser(u, { role }, `@${u.username} is now ${ROLE_LABEL[role]}.`);
                  }}
                  className="h-9 cursor-pointer rounded-lg border border-border bg-background-soft px-2 text-xs font-semibold disabled:opacity-50"
                >
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <Button type="button" size="sm" variant="secondary" onClick={() => openAdjust(u)} disabled={busy}>
                  <Coins /> Adjust XP
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={self || busy}
                  onClick={() => {
                    if (
                      !u.isSuspended &&
                      !window.confirm(`Suspend @${u.username}? They will be signed out and their public content hidden until reactivated.`)
                    ) {
                      return;
                    }
                    void updateUser(u, { suspended: !u.isSuspended }, u.isSuspended ? `@${u.username} was reactivated.` : `@${u.username} was suspended.`);
                  }}
                  className={u.isSuspended ? "text-success" : "text-danger"}
                >
                  {u.isSuspended ? "Reactivate" : "Suspend"}
                </Button>
              </div>
            </div>
          );
        })}
        {users.length === 0 ? (
          <p className="card-surface rounded-2xl px-4 py-10 text-center text-sm text-muted">No users match these filters.</p>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:text-foreground">
                Previous
              </Link>
            ) : null}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
              .map((p, i, arr) => (
                <span key={p} className="flex items-center gap-1.5">
                  {i > 0 && p - arr[i - 1] > 1 ? <span className="text-faint">…</span> : null}
                  <Link
                    href={pageHref(p)}
                    aria-current={p === page ? "page" : undefined}
                    className={cn(
                      "inline-flex size-8 items-center justify-center rounded-lg border font-semibold tabular-nums",
                      p === page ? "border-primary/60 bg-primary-soft text-foreground" : "border-border bg-card hover:text-foreground",
                    )}
                  >
                    {p}
                  </Link>
                </span>
              ))}
            {page < totalPages ? (
              <Link href={pageHref(page + 1)} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:text-foreground">
                Next
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Adjust XP dialog */}
      <Dialog open={Boolean(adjustTarget)} onOpenChange={(open) => !open && !adjusting && setAdjustTarget(null)}>
        {adjustTarget ? (
          <DialogContent
            title={`Adjust XP for @${adjustTarget.username}`}
            description="Admin adjustments are written as unverified XP in the append-only ledger with an idempotency key and an audit entry. They never count as verified XP."
          >
            <form onSubmit={submitAdjust} className="flex flex-col gap-4" noValidate>
              <div className="flex items-center gap-3 rounded-xl border border-border bg-elevated/50 px-3.5 py-3 text-sm">
                <Avatar name={adjustTarget.displayName} avatarUrl={adjustTarget.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{adjustTarget.displayName}</p>
                  <p className="text-xs text-faint">
                    Total {formatNumber(adjustTarget.totalXp)} XP · verified {formatNumber(adjustTarget.verifiedXp)} XP · Lv {adjustTarget.level}
                  </p>
                </div>
              </div>

              <div>
                <Label htmlFor="adjust-amount">Amount (positive adds, negative removes)</Label>
                <Input
                  id="adjust-amount"
                  type="number"
                  inputMode="numeric"
                  step={1}
                  min={-10000}
                  max={10000}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 250 or -100"
                  disabled={adjusting}
                  aria-invalid={Boolean(errors.amount)}
                />
                <FieldError>{errors.amount?.[0]}</FieldError>
                <FieldHint>Whole number between −10,000 and +10,000. Total XP can never drop below verified XP.</FieldHint>
              </div>

              <div>
                <Label htmlFor="adjust-reason">Reason (audit log)</Label>
                <Textarea
                  id="adjust-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Support goodwill credit for a verification outage on 12 March"
                  maxLength={500}
                  disabled={adjusting}
                  aria-invalid={Boolean(errors.reason)}
                />
                <FieldError>{errors.reason?.[0]}</FieldError>
              </div>

              {formError ? (
                <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{formError}</p>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setAdjustTarget(null)} disabled={adjusting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={adjusting}>
                  {adjusting ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Record adjustment
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
