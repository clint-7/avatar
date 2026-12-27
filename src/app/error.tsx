"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Route-level error boundary. Next.js 16 passes `retry()` (re-fetch and
 * re-render the segment) alongside the error value.
 */
export default function ErrorBoundary({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[ascend] unexpected render error", error);
  }, [error]);

  return (
    <div className="relative flex min-h-[70dvh] flex-col items-center justify-center overflow-hidden px-4 py-16 text-center">
      <div className="pointer-events-none absolute -top-24 left-1/2 size-96 -translate-x-1/2 rounded-full bg-danger/10 blur-3xl" />
      <div className="relative flex max-w-md flex-col items-center">
        <span className="grid size-14 place-items-center rounded-2xl border border-danger/25 bg-danger/10 text-danger">
          <AlertTriangle className="size-6" />
        </span>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight">Something broke on our side</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          An unexpected error interrupted this page. Your data is safe — nothing was awarded, changed or deleted by this. Try again, or head back home if it keeps
          happening.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={() => retry()}>
            <RotateCcw /> Try again
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">
              <Home /> Back to home
            </Link>
          </Button>
        </div>
        {process.env.NODE_ENV !== "production" && error instanceof Error ? (
          <pre className="mt-6 max-h-40 w-full overflow-auto rounded-xl border border-border bg-elevated/60 p-3 text-left font-mono text-[11px] leading-relaxed text-muted">
            {error.message}
          </pre>
        ) : null}
      </div>
    </div>
  );
}
