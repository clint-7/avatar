import * as React from "react";
import { cn } from "@/lib/utils";

export function Progress({
  value,
  className,
  barClassName,
  style,
}: {
  value: number;
  className?: string;
  barClassName?: string;
  style?: React.CSSProperties;
}) {
  const pct = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-elevated", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div
        className={cn("h-full rounded-full bg-gradient-to-r from-primary to-[#c084fc] transition-[width] duration-700 ease-out", barClassName)}
        style={{ width: `${pct}%`, ...style }}
      />
    </div>
  );
}

export function Separator({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-border", className)} role="separator" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-shimmer rounded-xl bg-elevated", className)} />;
}
