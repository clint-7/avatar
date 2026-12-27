"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Award, BadgeCheck, Gem, Sparkles, TrendingUp } from "lucide-react";
import { DEFAULT_AVATAR_CONFIG, encodeArtAvatar } from "@/lib/avatar";
import { cn, formatNumber } from "@/lib/utils";
import { Avatar, DemoBadge } from "@/components/ui/avatar";
import { AnimatedBar } from "@/components/motion/animated-bar";
import { CountUp } from "@/components/motion/count-up";

export interface HeroMember {
  username: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  title: string;
  verifiedXp: number;
  totalXp: number;
  tierLabel: string;
  tierColor: string;
  percent: number;
  xpNeeded: number;
  nextLevel: number | null;
  achievements: number;
  isDemo: boolean;
  topSkills: { id: string; name: string; color: string; level: number; xp: number }[];
  latest: { title: string; xp: number; categoryName: string; categoryColor: string } | null;
}

const STARTER_AVATAR = encodeArtAvatar({
  ...DEFAULT_AVATAR_CONFIG,
  hair: "curls",
  hairColor: "chestnut",
  outfit: "blazer",
  background: "aurora",
});

export function HeroShowcase({ member }: { member: HeroMember | null }) {
  const reduce = useReducedMotion();

  if (!member) {
    return (
      <div className="relative mx-auto w-full max-w-sm">
        <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(160deg,rgba(28,24,58,0.95),rgba(10,10,22,0.98))] p-6 text-center shadow-[0_40px_120px_-50px_rgba(124,58,237,0.9)]">
          <div aria-hidden="true" className="pointer-events-none absolute -top-20 left-1/2 size-72 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl" />
          <div className="relative flex flex-col items-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">
              <Sparkles className="size-3 text-[#c4b5fd]" /> Your identity starts here
            </span>
            <div className="mt-6">
              <Avatar name="Your identity" avatarUrl={STARTER_AVATAR} size="4xl" idle ring showLevel level={1} />
            </div>
            <p className="mt-4 font-display text-xl font-bold tracking-tight">Your name</p>
            <p className="text-sm text-faint">@yourhandle · Level 1 · Initiate</p>
            <div className="mt-5 w-full">
              <AnimatedBar value={0} className="h-2.5 bg-black/40" label="XP progress" />
              <div className="mt-1.5 flex justify-between text-[11px] text-faint">
                <span>0 verified XP</span>
                <span>100 XP to Level 2</span>
              </div>
            </div>
            <p className="mt-5 rounded-2xl border border-dashed border-white/12 bg-black/20 px-3.5 py-3 text-xs leading-relaxed text-muted">
              Every member starts at Level 1 with 0 XP. Your first human-verified achievement lights this card up.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-md">
      {/* Glow behind the card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-8 rounded-[3rem] opacity-70 blur-3xl"
        style={{ background: `radial-gradient(circle at 30% 20%, ${member.tierColor}44, transparent 60%), radial-gradient(circle at 80% 85%, rgba(56,189,248,0.28), transparent 60%)` }}
      />

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 24, rotate: -1.2 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ type: "spring", stiffness: 120, damping: 18, delay: 0.15 }}
        className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(160deg,rgba(29,25,62,0.96),rgba(11,11,24,0.98))] p-5 shadow-[0_50px_140px_-60px_rgba(124,58,237,1)] sm:p-6"
      >
        <div aria-hidden="true" className="bg-grid pointer-events-none absolute inset-0 opacity-30 mask-fade-b" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(196,181,253,0.7),transparent)]" />

        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300">
            <BadgeCheck className="size-3" /> Human-verified profile
          </span>
          {member.isDemo ? <DemoBadge /> : null}
        </div>

        <div className="relative mt-5 flex items-center gap-4">
          <div className="relative shrink-0">
            <motion.div
              aria-hidden="true"
              className="absolute inset-0 rounded-full blur-2xl"
              style={{ background: `radial-gradient(circle, ${member.tierColor}66, transparent 70%)` }}
              animate={reduce ? undefined : { scale: [1, 1.1, 1], opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            />
            <Avatar name={member.displayName} avatarUrl={member.avatarUrl} size="4xl" className="relative size-32 sm:size-36" idle ring showLevel level={member.level} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-bold tracking-tight sm:text-2xl">{member.displayName}</p>
            <p className="mt-0.5 truncate text-sm text-faint">@{member.username}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]"
                style={{ borderColor: `${member.tierColor}55`, color: member.tierColor, background: `${member.tierColor}14` }}
              >
                <Gem className="size-3" /> {member.tierLabel}
              </span>
              <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/75">
                Lv {member.level} · {member.title}
              </span>
            </div>
          </div>
        </div>

        <div className="relative mt-5">
          <div className="mb-1.5 flex items-end justify-between gap-2">
            <span className="font-display text-3xl font-bold leading-none tracking-tight">
              <CountUp value={member.verifiedXp} delay={0.4} /> <span className="text-sm font-semibold text-muted">verified XP</span>
            </span>
            <span className="pb-0.5 text-[11px] font-semibold tabular-nums text-[#c4b5fd]">
              {member.nextLevel ? `${formatNumber(member.xpNeeded)} XP → Lv ${member.nextLevel}` : "Max level"}
            </span>
          </div>
          <AnimatedBar value={member.percent} className="h-2.5 border border-white/8 bg-black/45" delay={0.45} duration={1.3} label="Level progress" />
        </div>

        <div className="relative mt-4 grid grid-cols-3 gap-2">
          <StatPill icon={<Award className="size-3.5" />} label="Verified" value={String(member.achievements)} />
          <StatPill icon={<TrendingUp className="size-3.5" />} label="Total XP" value={formatNumber(member.totalXp)} />
          <StatPill icon={<Sparkles className="size-3.5" />} label="Top skills" value={String(member.topSkills.length)} />
        </div>

        {member.topSkills.length > 0 ? (
          <div className="relative mt-4 flex flex-wrap gap-1.5">
            {member.topSkills.slice(0, 4).map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-black/25 px-2 py-1 text-[11px] font-medium text-foreground/85"
              >
                <span className="size-1.5 rounded-full" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }} />
                {s.name}
                <span className="tabular-nums text-faint">Lv {s.level}</span>
              </span>
            ))}
          </div>
        ) : null}

        {member.latest ? (
          <div className="relative mt-4 flex items-center gap-3 rounded-2xl border border-white/8 bg-black/25 px-3 py-2.5">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-xl"
              style={{ background: `${member.latest.categoryColor}22`, color: member.latest.categoryColor }}
            >
              <Award className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-faint">Latest verified achievement</span>
              <span className="block truncate text-[13px] font-semibold">{member.latest.title}</span>
            </span>
            <span className="shrink-0 font-display text-sm font-bold text-[#c4b5fd]">+{formatNumber(member.latest.xp)} XP</span>
          </div>
        ) : null}

        <p className="relative mt-4 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
          Ranked profile · data shown live from AVATAR
        </p>
      </motion.div>

      {/* Floating chips */}
      {member.latest ? (
        <motion.div
          aria-hidden="true"
          className="absolute -right-3 -top-4 hidden items-center gap-2 rounded-2xl border border-emerald-400/25 bg-[#0d1a1a]/95 px-3 py-2 shadow-[0_20px_50px_-20px_rgba(52,211,153,0.6)] backdrop-blur sm:flex"
          animate={reduce ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        >
          <BadgeCheck className="size-4 text-emerald-300" />
          <span className="text-xs font-bold text-emerald-200">Achievement verified</span>
        </motion.div>
      ) : null}
      <motion.div
        aria-hidden="true"
        className="absolute -bottom-5 -left-3 hidden items-center gap-2 rounded-2xl border border-white/10 bg-[#0d0d1c]/95 px-3 py-2 shadow-[0_20px_50px_-20px_rgba(124,58,237,0.7)] backdrop-blur sm:flex"
        animate={reduce ? undefined : { y: [0, 7, 0] }}
        transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
      >
        <span className="grid size-7 place-items-center rounded-xl bg-primary/20 text-[#c4b5fd]">
          <Sparkles className="size-3.5" />
        </span>
        <span>
          <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-faint">Avatar tier</span>
          <span className={cn("block text-xs font-bold")} style={{ color: member.tierColor }}>
            {member.tierLabel} · evolving with every level
          </span>
        </span>
      </motion.div>
    </div>
  );
}

function StatPill({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.035] px-3 py-2 text-center">
      <span className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
        <span className="text-[#c4b5fd]">{icon}</span>
        {label}
      </span>
      <span className="mt-0.5 block font-display text-lg font-bold leading-tight tabular-nums">{value}</span>
    </div>
  );
}
