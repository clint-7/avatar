import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card/50 px-6 py-12 text-center", className)}>
      {icon ? <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-elevated text-muted [&_svg]:size-5">{icon}</div> : null}
      <h3 className="font-display text-base font-semibold">{title}</h3>
      {description ? <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">{eyebrow}</p> : null}
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "violet" | "emerald" | "amber" | "cyan";
  className?: string;
}) {
  const tones: Record<string, string> = {
    default: "bg-elevated text-muted",
    violet: "bg-primary-soft text-[#c4b5fd]",
    emerald: "bg-success/12 text-success",
    amber: "bg-warning/12 text-warning",
    cyan: "bg-accent/12 text-accent",
  };
  return (
    <div className={cn("card-surface rounded-2xl p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-faint">{label}</p>
        {icon ? <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl [&_svg]:size-4", tones[tone])}>{icon}</span> : null}
      </div>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums tracking-tight sm:text-[28px]">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}
