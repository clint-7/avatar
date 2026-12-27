import { cn } from "@/lib/utils";

export function LevelRing({
  level,
  percent,
  size = 96,
  stroke = 7,
  className,
  caption,
}: {
  level: number;
  percent: number;
  size?: number;
  stroke?: number;
  className?: string;
  caption?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const dash = (clamped / 100) * circumference;

  return (
    <div
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Level ${level}, ${Math.round(clamped)}% toward the next level`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--elevated)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#a78bfa"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        <span className="text-center leading-none">
          <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-faint">Lv</span>
          <span className="font-display font-bold tabular-nums" style={{ fontSize: size * 0.3 }}>
            {level}
          </span>
          {caption ? <span className="mt-0.5 block text-[9px] font-semibold text-muted">{caption}</span> : null}
        </span>
      </span>
    </div>
  );
}
