import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  info: { cls: "border-primary/25 bg-primary-soft text-foreground", Icon: Info, iconCls: "text-[#c4b5fd]" },
  success: { cls: "border-success/25 bg-success/10 text-foreground", Icon: CheckCircle2, iconCls: "text-success" },
  warning: { cls: "border-warning/25 bg-warning/10 text-foreground", Icon: AlertTriangle, iconCls: "text-warning" },
  danger: { cls: "border-danger/25 bg-danger/10 text-foreground", Icon: ShieldAlert, iconCls: "text-danger" },
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  className,
  action,
}: {
  tone?: keyof typeof TONES;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}) {
  const { cls, Icon, iconCls } = TONES[tone];
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm", cls, className)} role="note">
      <Icon className={cn("mt-0.5 size-4 shrink-0", iconCls)} />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title ? <div className="font-semibold">{title}</div> : null}
        {children ? <div className={cn(title && "mt-0.5", "text-[13px] text-muted")}>{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
