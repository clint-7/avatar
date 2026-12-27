"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Award, Compass, Gem, Plus, ShieldCheck, Sparkles, Target, Trophy, UserRound } from "lucide-react";
import type { LevelProgress } from "@/lib/levels";
import { cn, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/motion/count-up";
import { AnimatedBar } from "@/components/motion/animated-bar";

export interface DashboardHeroProps {
  user: {
    username: string;
    displayName: string;
    avatarUrl: string;
    level: number;
    totalXp: number;
    verifiedXp: number;
    countryCode: string | null;
    isDemo: boolean;
  };
  progress: LevelProgress;
  title: string;
  nextTitle: string | null;
  tier: { label: string; color: string; blurb: string };
  nextTier: { label: string; minLevel: number; color: string } | null;
  nextAnchor: { level: number; xp: number; remaining: number } | null;
  rank: {
    globalRank: number | null;
    globalTotal: number;
    countryRank: number | null;
    countryLabel: string | null;
  };
  neighbor: { username: string; displayName: string; avatarUrl: string; gap: number } | null;
  counts: { approved: number; inReview: number };
}

export function DashboardHero({
  user,
  progress,
  title,
  nextTitle,
  tier,
  nextTier,
  nextAnchor,
  rank,
  neighbor,
  counts,
}: DashboardHeroProps) {
  const reduce = useReducedMotion();
  const firstName = user.displayName.split(/\s+/)[0] || user.displayName;
  const unverifiedXp = Math.max(0, user.totalXp - user.verifiedXp);

  return (
    <section
      aria-label="Your identity and progression"
      className="relative overflow-hidden rounded-[2rem] border border-white/8 bg-[linear-gradient(155deg,rgba(25,22,52,0.94)_0%,rgba(13,12,28,0.96)_46%,rgba(8,8,18,0.98)_100%)] p-5 shadow-[0_40px_120px_-60px_rgba(124,58,237,0.8)] sm:p-7 lg:p-8"
    >
      {/* Atmosphere */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="bg-grid absolute inset-0 opacity-[0.35] mask-fade-b" />
        <motion.div
          className="absolute -left-24 -top-28 size-[26rem] rounded-full blur-[110px]"
          style={{ background: `radial-gradient(circle, ${tier.color}55, transparent 68%)` }}
          animate={reduce ? undefined : { scale: [1, 1.12, 1], opacity: [0.55, 0.8, 0.55] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute -bottom-36 right-[-6rem] size-[24rem] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.4),transparent_68%)] blur-[100px]"
          animate={reduce ? undefined : { scale: [1.08, 1, 1.08], opacity: [0.45, 0.7, 0.45] }}
          transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(196,181,253,0.6),transparent)]" />
      </div>

      <div className="relative grid gap-7 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-10">
        {/* 1 — Identity */}
        <div className="flex flex-col items-center gap-4 text-center lg:w-[16rem]">
          <div className="relative">
            <motion.div
              aria-hidden="true"
              className="absolute inset-0 -z-0 rounded-full blur-2xl"
              style={{ background: `radial-gradient(circle, ${tier.color}66, transparent 70%)` }}
              animate={reduce ? undefined : { scale: [1, 1.08, 1] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            />
            <Avatar
              name={user.displayName}
              avatarUrl={user.avatarUrl}
              size="4xl"
              className="relative size-40 sm:size-48 lg:size-52"
              idle
              ring
              showLevel
              level={user.level}
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#c4b5fd]">Welcome back, {firstName}</p>
            <h1 className="mt-1 flex items-center justify-center gap-1.5 font-display text-2xl font-bold tracking-tight sm:text-[1.7rem]">
              <span className="truncate">{user.displayName}</span>
              {user.isDemo ? <DemoBadge /> : null}
            </h1>
            <p className="mt-0.5 text-sm text-faint">@{user.username}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em]"
                style={{ borderColor: `${tier.color}55`, color: tier.color, background: `${tier.color}14` }}
              >
                <Gem className="size-3" /> {tier.label} tier
              </span>
              {user.countryCode ? (
                <Badge variant="secondary">
                  {rank.countryLabel ?? user.countryCode}
                </Badge>
              ) : null}
            </div>
          </div>
          <Button asChild variant="secondary" size="sm" className="rounded-full">
            <Link href="/avatar">
              <UserRound /> Customize avatar
            </Link>
          </Button>
        </div>

        {/* 2–3 — Level, XP, next milestone */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-white/80">
              <Sparkles className="size-3 text-[#c4b5fd]" /> Level {progress.level}
            </span>
            <span className="font-display text-sm font-semibold tracking-tight text-white/90">{title}</span>
            {!progress.isMax && nextTitle ? <span className="text-xs text-faint">→ next: {nextTitle}</span> : null}
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
            <CountUp
              value={user.totalXp}
              className="font-display text-5xl font-bold leading-none tracking-tight text-white sm:text-6xl"
            />
            <span className="pb-1 text-sm font-semibold text-muted">total XP</span>
            <span className="mb-1 ml-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="size-3.5" />
              <CountUp value={user.verifiedXp} /> verified
            </span>
          </div>
          {unverifiedXp > 0 ? (
            <p className="mt-1.5 text-xs text-faint">
              + {formatNumber(unverifiedXp)} XP from missions &amp; adjustments (unverified — never counted on verified boards)
            </p>
          ) : null}

          <div className="mt-5">
            <div className="mb-2 flex items-baseline justify-between gap-3 text-xs">
              <span className="font-semibold text-white/85 tabular-nums">
                {progress.isMax ? "Maximum level reached" : `${formatNumber(progress.xpIntoLevel)} / ${formatNumber(progress.xpForNextLevel)} XP into Level ${progress.level}`}
              </span>
              <span className="font-bold tabular-nums text-[#c4b5fd]">
                {progress.isMax ? "100%" : `${formatNumber(progress.xpNeeded)} XP to Level ${progress.nextLevel}`}
              </span>
            </div>
            <AnimatedBar value={progress.percent} className="h-3 border border-white/8 bg-black/40" label={`Level ${progress.level} progress`} duration={1.4} />
            <div className="mt-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
              <span>{formatNumber(progress.currentThreshold)} XP</span>
              <span>{progress.nextThreshold !== null ? `${formatNumber(progress.nextThreshold)} XP` : "Max"}</span>
            </div>
          </div>

          {/* Milestone strip */}
          <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
            <MilestoneTile
              icon={<Target className="size-3.5" />}
              kicker="Next level"
              value={progress.isMax ? "Max level" : `Level ${progress.nextLevel}`}
              hint={progress.isMax ? "You have reached the top." : `${formatNumber(progress.xpNeeded)} XP to go`}
              percent={progress.percent}
            />
            <MilestoneTile
              icon={<Award className="size-3.5" />}
              kicker="Next milestone"
              value={nextAnchor ? `Level ${nextAnchor.level}` : "All reached"}
              hint={nextAnchor ? `${formatNumber(nextAnchor.xp)} XP · ${formatNumber(nextAnchor.remaining)} to go` : "Every anchor milestone is behind you."}
              percent={nextAnchor ? Math.min(100, Math.max(0, Math.round((user.totalXp / Math.max(1, nextAnchor.xp)) * 100))) : 100}
            />
            <MilestoneTile
              icon={<Gem className="size-3.5" />}
              kicker="Avatar tier"
              value={nextTier ? nextTier.label : tier.label}
              hint={nextTier ? `Unlocks at Level ${nextTier.minLevel}` : "Highest avatar tier reached."}
              percent={nextTier ? Math.min(100, Math.round(((user.level - 1) / Math.max(1, nextTier.minLevel - 1)) * 100)) : 100}
              accent={nextTier?.color ?? tier.color}
            />
          </div>

          {/* Rank + actions */}
          <div className="mt-5 flex flex-col gap-3 border-t border-white/8 pt-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              {rank.globalRank ? (
                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="size-3.5 text-amber-300" />
                  Global verified rank <span className="font-display text-base font-bold text-white">#{rank.globalRank}</span>
                  <span className="text-faint">of {formatNumber(rank.globalTotal)}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-faint">
                  <Trophy className="size-3.5" /> No verified rank yet — your first approved achievement puts you on the board.
                </span>
              )}
              {rank.countryRank && rank.countryLabel ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-display text-sm font-bold text-white">#{rank.countryRank}</span> in {rank.countryLabel}
                </span>
              ) : null}
              {neighbor ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-faint">
                  <span className="text-[#7dd3fc]">{formatNumber(neighbor.gap)} verified XP</span> behind
                  <span className="truncate font-semibold text-foreground/85">@{neighbor.username}</span>
                </span>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button asChild variant="secondary" size="sm">
                <Link href={`/@${user.username}`}>
                  <Compass /> View profile
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/achievements/new">
                  <Plus /> Submit achievement
                </Link>
              </Button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-faint">
            <span>
              <span className="font-bold text-foreground/80">{counts.approved}</span> verified achievement{counts.approved === 1 ? "" : "s"}
            </span>
            <span>
              <span className="font-bold text-foreground/80">{counts.inReview}</span> in review
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full" style={{ background: tier.color }} /> {tier.blurb}
            </span>
            <Link href="/leaderboard" className="ml-auto inline-flex items-center gap-1 font-semibold text-[#c4b5fd] hover:text-white">
              Leaderboard <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function MilestoneTile({
  icon,
  kicker,
  value,
  hint,
  percent,
  accent,
}: {
  icon: React.ReactNode;
  kicker: string;
  value: string;
  hint: string;
  percent: number;
  accent?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.035] px-3.5 py-3 backdrop-blur-sm transition-colors hover:border-white/15 hover:bg-white/[0.055]">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
        <span className="text-[#c4b5fd]">{icon}</span>
        {kicker}
      </p>
      <p className="mt-1 font-display text-lg font-bold leading-tight tracking-tight" style={accent ? { color: accent } : undefined}>
        {value}
      </p>
      <p className="mt-0.5 truncate text-[11px] text-muted" title={hint}>
        {hint}
      </p>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-black/40">
        <motion.div
          className={cn("h-full rounded-full", !accent && "bg-[linear-gradient(90deg,#7c3aed,#38bdf8)]")}
          style={accent ? { background: accent } : undefined}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
        />
      </div>
    </div>
  );
}
