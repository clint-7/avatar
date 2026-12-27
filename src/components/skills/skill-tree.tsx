"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Briefcase,
  Check,
  Code2,
  Coins,
  Dumbbell,
  Globe2,
  GraduationCap,
  Lightbulb,
  Lock,
  Megaphone,
  MessagesSquare,
  Mic,
  Music2,
  Palette,
  PenLine,
  Sparkles,
  BarChart3,
  type LucideIcon,
} from "lucide-react";
import { MAX_SKILL_LEVEL, SKILL_MILESTONES, skillProgress } from "@/lib/levels";
import { SKILL_BRANCHES, skillBranch } from "@/lib/skills";
import { cn, formatNumber } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { AnimatedBar } from "@/components/motion/animated-bar";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SkillTreeAchievement {
  id: string;
  title: string;
  xpAwarded: number;
  approvedAt: string | null;
  categoryColor?: string;
  categoryName?: string;
}

export interface SkillTreeSkill {
  id: string;
  name: string;
  description: string;
  color: string;
  branch: string;
  level: number;
  xp: number;
  achievements: SkillTreeAchievement[];
}

export interface SkillTreeCore {
  level: number;
  name: string;
  avatarUrl: string;
}

interface SkillTreeProps {
  skills: SkillTreeSkill[];
  core: SkillTreeCore;
  /** Where the "submit an achievement" link points in the empty state. Null hides the CTA (public previews). */
  ctaHref?: string | null;
  className?: string;
}

// ---------------------------------------------------------------------------
// Layout (canvas coordinate space: 1000 x 640)
// ---------------------------------------------------------------------------

const CANVAS_W = 1000;
const CANVAS_H = 640;
const CORE_POINT: [number, number] = [500, 318];

interface BranchSlot {
  hub: [number, number];
  slots: [number, number][];
}

const BRANCH_LAYOUT: Record<string, BranchSlot> = {
  craft: {
    hub: [235, 150],
    slots: [
      [112, 92],
      [236, 56],
      [368, 100],
      [392, 190],
      [116, 212],
    ],
  },
  venture: {
    hub: [765, 150],
    slots: [
      [890, 86],
      [766, 56],
      [636, 100],
      [608, 190],
      [884, 212],
    ],
  },
  people: {
    hub: [186, 470],
    slots: [
      [96, 382],
      [106, 566],
      [246, 572],
      [310, 486],
      [334, 624],
    ],
  },
  expression: {
    hub: [814, 470],
    slots: [
      [904, 382],
      [894, 566],
      [754, 572],
      [690, 486],
      [666, 624],
    ],
  },
  vitality: {
    hub: [500, 594],
    slots: [
      [500, 498],
      [370, 560],
      [630, 560],
      [420, 618],
      [580, 618],
    ],
  },
  general: {
    hub: [500, 600],
    slots: [
      [390, 540],
      [500, 540],
      [610, 540],
      [440, 618],
      [560, 618],
    ],
  },
};

const SKILL_ICONS: Record<string, LucideIcon> = {
  programming: Code2,
  "data-analysis": BarChart3,
  design: Palette,
  business: Briefcase,
  finance: Coins,
  marketing: Megaphone,
  communication: MessagesSquare,
  leadership: Award,
  languages: Globe2,
  education: GraduationCap,
  writing: PenLine,
  creativity: Lightbulb,
  music: Music2,
  "public-speaking": Mic,
  fitness: Dumbbell,
};

const BRANCH_ICONS: Record<string, LucideIcon> = {
  craft: Code2,
  venture: Briefcase,
  people: MessagesSquare,
  expression: Lightbulb,
  vitality: Dumbbell,
  general: Sparkles,
};

function pctX(px: number) {
  return `${(px / CANVAS_W) * 100}%`;
}
function pctY(py: number) {
  return `${(py / CANVAS_H) * 100}%`;
}
/** Canvas px → viewBox units for the 100×100 SVG edge layer. */
function vx(px: number) {
  return (px / CANVAS_W) * 100;
}
function vy(py: number) {
  return (py / CANVAS_H) * 100;
}

function edgePath(from: [number, number], to: [number, number], bend = 0.14): string {
  const x1 = vx(from[0]);
  const y1 = vy(from[1]);
  const x2 = vx(to[0]);
  const y2 = vy(to[1]);
  const cx = (x1 + x2) / 2 + (y2 - y1) * bend;
  const cy = (y1 + y2) / 2 - (x2 - x1) * bend;
  return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

function shortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

interface PositionedSkill {
  skill: SkillTreeSkill;
  x: number;
  y: number;
}

interface BranchGroup {
  id: string;
  label: string;
  tagline: string;
  color: string;
  hub: [number, number];
  xp: number;
  nodes: PositionedSkill[];
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SkillTree({ skills, core, ctaHref = "/achievements/new", className }: SkillTreeProps) {
  const reduce = useReducedMotion();

  const groups = React.useMemo<BranchGroup[]>(() => {
    const byBranch = new Map<string, SkillTreeSkill[]>();
    for (const s of skills) {
      const list = byBranch.get(s.branch) ?? [];
      list.push(s);
      byBranch.set(s.branch, list);
    }
    const known = new Set(SKILL_BRANCHES.map((b) => b.id));
    const order = [...SKILL_BRANCHES.map((b) => b.id), ...[...byBranch.keys()].filter((id) => !known.has(id))];
    const out: BranchGroup[] = [];
    for (const id of order) {
      const list = byBranch.get(id) ?? [];
      if (id !== "craft" && id !== "venture" && id !== "people" && id !== "expression" && id !== "vitality" && list.length === 0) continue;
      const layout = BRANCH_LAYOUT[id] ?? BRANCH_LAYOUT.general;
      const meta = skillBranch(id);
      const nodes: PositionedSkill[] = list.map((skill, i) => {
        const slot = layout.slots[i % layout.slots.length];
        const wrap = Math.floor(i / layout.slots.length);
        return { skill, x: slot[0], y: slot[1] + wrap * 26 };
      });
      out.push({
        id,
        label: meta.label,
        tagline: meta.tagline,
        color: meta.color,
        hub: layout.hub,
        xp: list.reduce((sum, s) => sum + s.xp, 0),
        nodes,
      });
    }
    return out;
  }, [skills]);

  const allNodes = React.useMemo(() => groups.flatMap((g) => g.nodes), [groups]);

  // Default selection: the strongest skill; ties fall back to the first skill.
  const defaultId = React.useMemo(() => {
    if (allNodes.length === 0) return null;
    let best = allNodes[0].skill;
    for (const n of allNodes) if (n.skill.xp > best.xp) best = n.skill;
    return best.id;
  }, [allNodes]);

  const [selectedId, setSelectedId] = React.useState<string | null>(defaultId);
  const selectedNode = allNodes.find((n) => n.skill.id === selectedId) ?? allNodes.find((n) => n.skill.id === defaultId) ?? null;
  const selected = selectedNode?.skill ?? null;

  if (allNodes.length === 0) {
    return (
      <div className={cn("rounded-3xl border border-dashed border-line-strong px-6 py-12 text-center text-sm text-muted", className)}>
        No skills are active yet.
      </div>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      {/* ---------------------------------------------------------------- */}
      {/* Constellation canvas                                              */}
      {/* ---------------------------------------------------------------- */}
      <div className="relative overflow-hidden rounded-[1.75rem] border border-white/8 bg-[radial-gradient(120%_100%_at_50%_0%,rgba(33,29,70,0.85),rgba(8,8,18,0.96)_62%)]">
        <div aria-hidden="true" className="bg-dots pointer-events-none absolute inset-0 opacity-[0.35]" />
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[49%] size-[30rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.28),transparent_68%)] blur-2xl" />
        <div className="scrollbar-none relative overflow-x-auto">
          <div className="relative h-[640px] min-w-[940px]" role="group" aria-label="Interactive skill constellation. Select a skill to see its progress and achievements.">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {groups.map((g, gi) => {
                const lit = g.xp > 0;
                const dCenter = edgePath(CORE_POINT, g.hub, 0.12);
                return (
                  <g key={g.id}>
                    <motion.path
                      d={dCenter}
                      fill="none"
                      stroke={g.color}
                      strokeWidth={lit ? 1.6 : 1.1}
                      strokeOpacity={lit ? 0.6 : 0.25}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      strokeDasharray={lit ? undefined : "1 1.4"}
                      initial={reduce || !lit ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                      animate={reduce || !lit ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.9, delay: 0.08 * gi, ease: [0.16, 1, 0.3, 1] }}
                    />
                    {g.nodes.map((n) => {
                      const started = n.skill.xp > 0;
                      const active = selectedNode?.skill.id === n.skill.id;
                      return (
                        <motion.path
                          key={n.skill.id}
                          d={edgePath(g.hub, [n.x, n.y], 0.1)}
                          fill="none"
                          stroke={n.skill.color}
                          strokeWidth={active ? 2 : started ? 1.5 : 1}
                          strokeOpacity={active ? 0.95 : started ? 0.5 : 0.22}
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                          strokeDasharray={started ? undefined : "1 1.4"}
                          initial={reduce || !started ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                          animate={reduce || !started ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
                          transition={{ duration: 0.7, delay: 0.14 * gi + 0.05, ease: [0.16, 1, 0.3, 1] }}
                        />
                      );
                    })}
                  </g>
                );
              })}
            </svg>

            {/* Core hub */}
            <div
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: pctX(CORE_POINT[0]), top: pctY(CORE_POINT[1]) }}
            >
              <div className="relative">
                <motion.span
                  aria-hidden="true"
                  className="absolute -inset-6 rounded-full border border-[#a78bfa]/25"
                  animate={reduce ? undefined : { scale: [1, 1.18, 1], opacity: [0.55, 0.15, 0.55] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                />
                <motion.span
                  aria-hidden="true"
                  className="absolute -inset-3 rounded-full border border-[#38bdf8]/25"
                  animate={reduce ? undefined : { scale: [1, 1.12, 1], opacity: [0.7, 0.25, 0.7] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut", delay: 0.9 }}
                />
                <Avatar name={core.name} avatarUrl={core.avatarUrl} size="lg" idle ring showLevel level={core.level} />
              </div>
            </div>

            {/* Branch hubs */}
            {groups.map((g) => {
              const Icon = BRANCH_ICONS[g.id] ?? Sparkles;
              return (
                <div
                  key={g.id}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: pctX(g.hub[0]), top: pctY(g.hub[1]) }}
                >
                  <span
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-black/65 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] backdrop-blur-sm"
                    style={{ borderColor: `${g.color}55`, color: g.color }}
                    title={`${g.label} — ${g.tagline}`}
                  >
                    <Icon className="size-3" />
                    {g.label}
                  </span>
                </div>
              );
            })}

            {/* Skill nodes */}
            {allNodes.map((n, i) => {
              const { skill } = n;
              const sp = skillProgress(skill.xp);
              const started = skill.xp > 0;
              const active = selectedNode?.skill.id === skill.id;
              const Icon = SKILL_ICONS[skill.id] ?? Sparkles;
              return (
                <motion.button
                  key={skill.id}
                  type="button"
                  onClick={() => setSelectedId(skill.id)}
                  aria-pressed={active}
                  aria-label={`${skill.name}: level ${skill.level}, ${formatNumber(skill.xp)} skill XP`}
                  className="group absolute z-10 flex w-[100px] -translate-x-1/2 -translate-y-8 cursor-pointer flex-col items-center focus-visible:outline-none"
                  style={{ left: pctX(n.x), top: pctY(n.y) }}
                  initial={reduce ? false : { opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.04 * i }}
                >
                  <motion.span
                    className="relative grid size-16 place-items-center rounded-full border backdrop-blur-sm transition-colors group-focus-visible:ring-2 group-focus-visible:ring-[#a78bfa] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#0a0a16]"
                    style={{
                      borderColor: active ? skill.color : `${skill.color}55`,
                      background: started
                        ? `radial-gradient(circle at 32% 24%, ${skill.color}66, rgba(12,12,26,0.96) 72%)`
                        : "radial-gradient(circle at 32% 24%, rgba(60,60,90,0.45), rgba(12,12,26,0.96) 72%)",
                      boxShadow: active ? `0 0 0 3px ${skill.color}33, 0 0 34px -6px ${skill.color}` : started ? `0 0 24px -10px ${skill.color}` : undefined,
                    }}
                    animate={reduce ? undefined : { y: active ? -4 : 0 }}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 320, damping: 22 }}
                  >
                    <Icon className="size-6" style={{ color: started ? skill.color : "var(--faint)" }} aria-hidden="true" />
                    <span
                      className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-bold tabular-nums"
                      style={{
                        borderColor: `${skill.color}66`,
                        background: "#0b0b18",
                        color: started ? skill.color : "var(--muted)",
                      }}
                    >
                      Lv {skill.level}
                    </span>
                    {sp.isMax ? (
                      <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-amber-300 text-[#1a1300]">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    ) : null}
                  </motion.span>
                  <span
                    className={cn(
                      "mt-2 max-w-[96px] truncate rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors",
                      active ? "bg-white/10 text-white" : "text-muted group-hover:text-foreground",
                    )}
                  >
                    {skill.name}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
        <p className="relative flex items-center justify-between gap-2 border-t border-white/8 bg-black/25 px-4 py-2.5 text-[11px] text-faint">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-3 text-[#c4b5fd]" /> Tap any node to inspect its progress and achievements.
          </span>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <span className="h-px w-5 bg-[#a78bfa]/70" /> lit = XP earned
            <span className="ml-2 h-px w-5 border-t border-dashed border-white/35" /> dim = not started
          </span>
        </p>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Detail panel                                                      */}
      {/* ---------------------------------------------------------------- */}
      <AnimatePresence mode="wait" initial={false}>
        {selected && selectedNode ? (
          <SkillDetail key={selected.id} skill={selected} branchId={groups.find((g) => g.nodes.some((n) => n.skill.id === selected.id))?.id ?? selected.branch} ctaHref={ctaHref} />
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Detail panel
// ---------------------------------------------------------------------------

function SkillDetail({ skill, branchId, ctaHref }: { skill: SkillTreeSkill; branchId: string; ctaHref: string | null }) {
  const reduce = useReducedMotion();
  const sp = skillProgress(skill.xp);
  const branch = skillBranch(branchId);
  const Icon = SKILL_ICONS[skill.id] ?? Sparkles;
  const started = skill.xp > 0;

  return (
    <motion.section
      aria-live="polite"
      aria-label={`${skill.name} details`}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? undefined : { opacity: 0, y: -6 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-[1.75rem] border border-white/8 bg-[linear-gradient(150deg,rgba(22,20,44,0.85),rgba(10,10,22,0.92))] p-5 sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full opacity-40 blur-3xl"
        style={{ background: `radial-gradient(circle, ${skill.color}, transparent 68%)` }}
      />
      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Progress */}
        <div className="min-w-0">
          <div className="flex items-start gap-3.5">
            <span
              className="grid size-14 shrink-0 place-items-center rounded-2xl border"
              style={{ borderColor: `${skill.color}55`, background: `${skill.color}1c`, color: skill.color }}
            >
              <Icon className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: skill.color }}>
                {branch.label}
              </p>
              <h3 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{skill.name}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{skill.description}</p>
            </div>
            <span className="ml-auto shrink-0 rounded-2xl border border-white/10 bg-black/30 px-3 py-1.5 text-center">
              <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-faint">Level</span>
              <span className="font-display text-xl font-bold leading-none tabular-nums" style={{ color: started ? skill.color : "var(--muted)" }}>
                {skill.level}
                <span className="text-xs font-semibold text-faint">/{MAX_SKILL_LEVEL}</span>
              </span>
            </span>
          </div>

          <div className="mt-5">
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
              <span className="font-semibold text-foreground">
                {formatNumber(skill.xp)} <span className="font-normal text-muted">skill XP</span>
              </span>
              <span className="tabular-nums text-muted">
                {sp.isMax ? "Max skill level" : started ? `${formatNumber(sp.xpNeeded)} XP to Level ${sp.nextLevel}` : "Not started — tag this skill to begin"}
              </span>
            </div>
            <AnimatedBar
              key={`${skill.id}:${skill.xp}`}
              value={sp.percent}
              className="h-2.5 bg-black/45"
              barStyle={{ background: `linear-gradient(90deg, ${skill.color}, ${skill.color}cc 55%, #ffffffcc 130%)` }}
              label={`${skill.name} progress to next level`}
              duration={0.9}
            />
          </div>

          {/* Milestones */}
          <div className="mt-5">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-faint">Skill milestones</p>
            <ol className="flex flex-wrap gap-1.5">
              {SKILL_MILESTONES.map(([level, xp]) => {
                const reached = skill.xp >= xp;
                const currentLevel = sp.level >= level && !SKILL_MILESTONES.some(([l]) => l > level && sp.level >= l);
                return (
                  <li
                    key={level}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px]",
                      reached ? "text-foreground" : "text-faint",
                    )}
                    style={{
                      borderColor: reached ? `${skill.color}66` : "rgba(255,255,255,0.08)",
                      background: reached ? `${skill.color}14` : "rgba(0,0,0,0.22)",
                      boxShadow: currentLevel ? `0 0 22px -10px ${skill.color}` : undefined,
                    }}
                  >
                    {reached ? (
                      <Check className="size-3" style={{ color: skill.color }} strokeWidth={3} />
                    ) : (
                      <Lock className="size-3" />
                    )}
                    <span className="font-bold">Lv {level}</span>
                    <span className="tabular-nums opacity-80">{formatNumber(xp)} XP</span>
                  </li>
                );
              })}
            </ol>
          </div>

          {started ? (
            <p className="mt-4 text-[11px] leading-relaxed text-faint">
              Skill XP shows on this node as soon as an achievement crediting this skill is approved by a human reviewer. Verified XP is credited in full to
              each tagged skill (up to four per achievement).
            </p>
          ) : ctaHref ? (
            <Button asChild variant="secondary" size="sm" className="mt-4">
              <Link href={ctaHref}>
                Submit an achievement that shows {skill.name} <ArrowRight />
              </Link>
            </Button>
          ) : null}
        </div>

        {/* Achievement history */}
        <div className="min-w-0 lg:border-l lg:border-white/8 lg:pl-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-faint">Achievement history</p>
            <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted">
              {skill.achievements.length} verified
            </span>
          </div>
          {skill.achievements.length === 0 ? (
            <div className="flex h-[calc(100%-2.25rem)] min-h-28 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-black/20 px-4 py-6 text-center">
              <Award className="size-5 text-faint" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-foreground/85">{started ? "No tagged achievements yet" : "This branch is waiting for you"}</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                {started
                  ? "This skill has XP from verified submissions. Tag it on future achievements to keep the history growing."
                  : "When an achievement tagged with this skill is approved, it appears here with the XP it earned."}
              </p>
            </div>
          ) : (
            <ul className="flex max-h-[19rem] flex-col gap-2 overflow-y-auto pr-1">
              {skill.achievements.map((a, i) => (
                <motion.li
                  key={a.id}
                  initial={reduce ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.28, delay: Math.min(i, 6) * 0.04 }}
                >
                  <Link
                    href={`/achievements/${a.id}`}
                    className="group flex items-center gap-3 rounded-2xl border border-white/8 bg-black/25 px-3 py-2.5 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: a.categoryColor ?? skill.color, boxShadow: `0 0 12px ${a.categoryColor ?? skill.color}` }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold group-hover:text-white">{a.title}</span>
                      <span className="block truncate text-[11px] text-faint">
                        {a.categoryName ? `${a.categoryName} · ` : ""}
                        {shortDate(a.approvedAt)}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-bold tabular-nums" style={{ color: skill.color }}>
                      +{formatNumber(a.xpAwarded)} XP
                    </span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
                  </Link>
                </motion.li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </motion.section>
  );
}
