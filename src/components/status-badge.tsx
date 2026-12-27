import { STATUS_META } from "@/lib/constants";
import type { AchievementStatus } from "@/lib/types";
import { Badge, type BadgeProps } from "@/components/ui/badge";

const TONE_TO_VARIANT: Record<string, NonNullable<BadgeProps["variant"]>> = {
  neutral: "secondary",
  violet: "default",
  amber: "warning",
  emerald: "success",
  rose: "danger",
  slate: "slate",
};

export function StatusBadge({ status, className }: { status: AchievementStatus; className?: string }) {
  const meta = STATUS_META[status] ?? STATUS_META.submitted;
  return (
    <Badge variant={TONE_TO_VARIANT[meta.tone] ?? "secondary"} className={className}>
      {meta.label}
    </Badge>
  );
}
