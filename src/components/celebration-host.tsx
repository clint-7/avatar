"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import { levelTitle } from "@/lib/levels";
import { LEVEL_UP_EVENT, type LevelUpDetail } from "@/lib/client";
import { Button } from "@/components/ui/button";

const PARTICLE_COLORS = ["#8b5cf6", "#c084fc", "#22d3ee", "#fbbf24", "#34d399", "#fb7185"];

/** Listens for `ascend:levelup` events and plays a celebratory overlay. */
export function CelebrationHost() {
  const [detail, setDetail] = useState<LevelUpDetail | null>(null);

  useEffect(() => {
    function onLevelUp(event: Event) {
      const custom = event as CustomEvent<LevelUpDetail>;
      if (custom.detail?.level) setDetail(custom.detail);
    }
    window.addEventListener(LEVEL_UP_EVENT, onLevelUp);
    return () => window.removeEventListener(LEVEL_UP_EVENT, onLevelUp);
  }, []);

  useEffect(() => {
    if (!detail) return;
    const timer = window.setTimeout(() => setDetail(null), 7000);
    return () => window.clearTimeout(timer);
  }, [detail]);

  // Deterministic pseudo-random burst so render stays pure (same level → same burst).
  const particles = useMemo(() => {
    const salt = detail?.level ?? 0;
    const rand = (i: number, k: number) => {
      const v = Math.sin((i + 1) * 127.1 + (k + 1) * 311.7 + salt * 74.7) * 43758.5453;
      return v - Math.floor(v);
    };
    return Array.from({ length: 28 }, (_, i) => ({
      id: i,
      x: (rand(i, 0) - 0.5) * 520,
      y: -120 - rand(i, 1) * 320,
      rotate: rand(i, 2) * 360,
      color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
      size: 6 + rand(i, 3) * 8,
      delay: rand(i, 4) * 0.25,
    }));
  }, [detail?.level]);

  return (
    <AnimatePresence>
      {detail ? (
        <motion.div
          className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label={`Level ${detail.level} reached`}
          onClick={() => setDetail(null)}
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {particles.map((p) => (
              <motion.span
                key={p.id}
                className="absolute left-1/2 top-1/2 rounded-sm"
                style={{ width: p.size, height: p.size, backgroundColor: p.color }}
                initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                animate={{ x: p.x, y: p.y, opacity: 0, rotate: p.rotate }}
                transition={{ duration: 1.6, delay: p.delay, ease: "easeOut" }}
              />
            ))}
          </div>
          <motion.div
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-primary/40 bg-card p-8 text-center shadow-[0_0_80px_-10px_rgba(139,92,246,0.7)]"
            initial={{ scale: 0.85, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pointer-events-none absolute inset-x-0 -top-24 h-48 bg-[radial-gradient(closest-side,rgba(139,92,246,0.45),transparent)]" />
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="absolute right-4 top-4 grid size-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-elevated hover:text-foreground"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
            <motion.div
              className="pulse-ring mx-auto grid size-24 place-items-center rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#22d3ee] font-display text-4xl font-bold text-white shadow-[0_18px_50px_-12px_rgba(139,92,246,0.9)]"
              initial={{ rotate: -12, scale: 0.6 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 12, delay: 0.1 }}
            >
              {detail.level}
            </motion.div>
            <p className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#c4b5fd]">
              <Sparkles className="size-3.5" /> Level up
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Level {detail.level}</h2>
            <p className="mt-1 text-sm text-muted">
              You are now a <span className="font-semibold text-foreground">{detail.title ?? levelTitle(detail.level)}</span>. Keep climbing — your next
              milestone is waiting.
            </p>
            <Button className="mt-6 w-full" size="lg" onClick={() => setDetail(null)}>
              Keep going
            </Button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
