import { levelProgress, levelTitle, type LevelThreshold } from "@/lib/levels";
import { formatNumber, cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";

export function XpBar({
  totalXp,
  thresholds,
  className,
  compact = false,
}: {
  totalXp: number;
  thresholds: LevelThreshold[];
  className?: string;
  compact?: boolean;
}) {
  const p = levelProgress(totalXp, thresholds);
  return (
    <div className={cn("w-full", className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
        <span className="font-semibold text-foreground">
          Level {p.level} <span className="font-normal text-muted">· {levelTitle(p.level)}</span>
        </span>
        <span className="tabular-nums text-muted">
          {p.isMax ? "Max level reached" : `${formatNumber(p.xpNeeded)} XP to Level ${p.nextLevel}`}
        </span>
      </div>
      <Progress value={p.percent} className={compact ? "h-1.5" : "h-2"} />
      {!compact ? (
        <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-faint">
          <span>{formatNumber(totalXp)} total XP</span>
          <span>
            {p.isMax ? "100%" : `${formatNumber(p.xpIntoLevel)} / ${formatNumber(p.xpForNextLevel)} into level`}
          </span>
        </div>
      ) : null}
    </div>
  );
}
