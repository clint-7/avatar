import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  total,
  pageSize,
  basePath,
  params = {},
  className,
}: {
  page: number;
  total: number;
  pageSize: number;
  basePath: string;
  params?: Record<string, string | undefined>;
  className?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  function hrefFor(p: number) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const visible = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  return (
    <nav className={cn("mt-6 flex flex-wrap items-center justify-between gap-3", className)} aria-label="Pagination">
      <p className="text-xs text-muted">
        Page {page} of {totalPages} · {total} result{total === 1 ? "" : "s"}
      </p>
      <div className="flex items-center gap-1.5">
        {page > 1 ? (
          <Link
            href={hrefFor(page - 1)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-muted hover:text-foreground"
          >
            <ChevronLeft className="size-3.5" /> Prev
          </Link>
        ) : (
          <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold text-faint opacity-50">
            <ChevronLeft className="size-3.5" /> Prev
          </span>
        )}
        {visible.map((p, i) => (
          <span key={p} className="flex items-center gap-1.5">
            {i > 0 && p - visible[i - 1] > 1 ? <span className="px-1 text-xs text-faint">…</span> : null}
            <Link
              href={hrefFor(p)}
              aria-current={p === page ? "page" : undefined}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums",
                p === page ? "border-primary/60 bg-primary-soft text-foreground" : "border-border bg-card text-muted hover:text-foreground",
              )}
            >
              {p}
            </Link>
          </span>
        ))}
        {page < totalPages ? (
          <Link
            href={hrefFor(page + 1)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-muted hover:text-foreground"
          >
            Next <ChevronRight className="size-3.5" />
          </Link>
        ) : (
          <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold text-faint opacity-50">
            Next <ChevronRight className="size-3.5" />
          </span>
        )}
      </div>
    </nav>
  );
}
