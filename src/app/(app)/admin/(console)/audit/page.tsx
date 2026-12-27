import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText, Search } from "lucide-react";
import { listAuditLogs } from "@/server/services/admin";
import { formatDateTime, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/pagination";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 30;

const ACTION_FILTERS = [
  "auth.",
  "account.",
  "achievement.",
  "review.",
  "xp.",
  "admin.",
  "moderation.",
  "report.",
  "claim.",
  "social.",
];

const ACTION_TONE: { prefix: string; variant: "success" | "warning" | "danger" | "default" | "secondary" | "outline" }[] = [
  { prefix: "review.approve", variant: "success" },
  { prefix: "review.reject", variant: "danger" },
  { prefix: "xp.adjust", variant: "warning" },
  { prefix: "admin.", variant: "default" },
  { prefix: "moderation.", variant: "warning" },
  { prefix: "report.", variant: "warning" },
  { prefix: "claim.", variant: "default" },
  { prefix: "auth.", variant: "outline" },
  { prefix: "account.", variant: "danger" },
];

function toneFor(action: string) {
  return ACTION_TONE.find((t) => action.startsWith(t.prefix))?.variant ?? "secondary";
}

function previewMetadata(meta: Record<string, unknown>): string {
  const json = JSON.stringify(meta);
  if (json === "{}") return "—";
  return json.length > 110 ? `${json.slice(0, 110)}…` : json;
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const action = (sp.action ?? "").trim().slice(0, 60);
  const page = Math.max(1, Math.floor(Number(sp.page ?? "1")) || 1);

  const { items, total } = await listAuditLogs({ q, action, page, pageSize: PAGE_SIZE });

  return (
    <div>
      <div className="mb-4">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
          <ScrollText className="size-5 text-[#c4b5fd]" /> Audit log
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          An append-only record of every consequential action: registrations, submissions, review decisions, XP ledger writes, adjustments, role changes, config
          edits, claims and moderation. Rows can never be updated or deleted (enforced by database triggers).
        </p>
      </div>

      <form action="/admin/audit" method="get" className="card-surface mb-4 grid gap-2 rounded-2xl p-3.5 sm:grid-cols-[minmax(0,1fr)_200px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input name="q" defaultValue={q} placeholder="Search action, actor username or target id…" aria-label="Search audit log" className="pl-9" />
        </div>
        <Select name="action" defaultValue={action} aria-label="Filter by action prefix">
          <option value="">All actions</option>
          {ACTION_FILTERS.map((a) => (
            <option key={a} value={a}>
              {a}*
            </option>
          ))}
          {action && !ACTION_FILTERS.includes(action) ? <option value={action}>{action}</option> : null}
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          <span className="font-semibold text-foreground">{total.toLocaleString()}</span> log entr{total === 1 ? "y" : "ies"}
          {q ? ` matching “${q}”` : ""}
          {action ? ` with action starting “${action}”` : ""}
        </span>
        {(q || action) && (
          <Link href="/admin/audit" className="font-semibold text-[#c4b5fd] hover:underline">
            Clear filters
          </Link>
        )}
      </div>

      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-faint">
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Metadata</th>
                <th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((log) => (
                <tr key={log.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    <span className="block font-medium" title={formatDateTime(log.createdAt)}>
                      {relativeTime(log.createdAt)}
                    </span>
                    <span className="block text-[10px] text-faint">{formatDateTime(log.createdAt)}</span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {log.actorUsername ? (
                      <>
                        <Link href={`/@${log.actorUsername}`} className="font-semibold hover:underline">
                          @{log.actorUsername}
                        </Link>
                        <span className="block text-[10px] uppercase tracking-wider text-faint">{log.actorRole ?? "member"}</span>
                      </>
                    ) : (
                      <span className="text-faint">system</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={toneFor(log.action)} className="font-mono text-[10px] normal-case tracking-normal">
                      {log.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {log.targetType ? (
                      <>
                        <span className="block font-medium capitalize text-muted">{log.targetType.replace(/_/g, " ")}</span>
                        <span className="block max-w-40 truncate font-mono text-[10px] text-faint" title={log.targetId ?? ""}>
                          {log.targetId ?? "—"}
                        </span>
                      </>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {Object.keys(log.metadata).length > 0 ? (
                      <details className="group max-w-md">
                        <summary className="cursor-pointer list-none font-mono text-[11px] text-muted hover:text-foreground">
                          {previewMetadata(log.metadata)}
                        </summary>
                        <pre className="mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border bg-elevated/60 p-2.5 font-mono text-[10px] leading-relaxed text-muted">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                      </details>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-faint">{log.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-muted">No audit entries match these filters.</p>
        ) : null}
      </div>

      <Pagination page={page} total={total} pageSize={PAGE_SIZE} basePath="/admin/audit" params={{ q: q || undefined, action: action || undefined }} />
    </div>
  );
}
