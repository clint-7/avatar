"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/**
 * Animated number that counts from its previous value to `value` with an
 * ease-out curve. Respects `prefers-reduced-motion` (renders the final value).
 */
export function CountUp({
  value,
  duration = 1.1,
  delay = 0,
  className,
  format = (n: number) => Math.round(n).toLocaleString("en-US"),
}: {
  value: number;
  duration?: number;
  delay?: number;
  className?: string;
  format?: (value: number) => string;
}) {
  const reduce = useReducedMotion();
  const fromRef = useRef(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (reduce) {
      const id = requestAnimationFrame(() => setDisplay(value));
      fromRef.current = value;
      return () => cancelAnimationFrame(id);
    }
    const from = fromRef.current;
    fromRef.current = value;
    if (from === value) return;
    const controls = animate(from, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
  }, [value, duration, delay, reduce]);

  return (
    <span className={className} aria-label={format(value)}>
      {format(reduce ? value : display)}
    </span>
  );
}
