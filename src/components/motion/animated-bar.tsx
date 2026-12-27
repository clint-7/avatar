"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Progress bar that eases to its value on mount and keeps a soft moving sheen. */
export function AnimatedBar({
  value,
  className,
  barClassName,
  barStyle,
  delay = 0.12,
  duration = 1.1,
  label,
}: {
  value: number;
  className?: string;
  barClassName?: string;
  barStyle?: React.CSSProperties;
  delay?: number;
  duration?: number;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const width = `${clamped}%`;
  return (
    <div
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-elevated", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-label={label}
    >
      <motion.div
        className={cn(
          "relative h-full overflow-hidden rounded-full bg-[linear-gradient(90deg,#7c3aed_0%,#a78bfa_45%,#38bdf8_100%)] shadow-[0_0_18px_-4px_rgba(139,92,246,0.9)]",
          barClassName,
        )}
        style={barStyle}
        initial={reduce ? false : { width: 0 }}
        animate={{ width }}
        transition={{ duration, delay, ease: [0.16, 1, 0.3, 1] }}
      >
        <span aria-hidden="true" className="xp-shine absolute inset-0 rounded-full" />
      </motion.div>
    </div>
  );
}
