import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, GitFork, Lock, Plus, Sparkles, Star } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { getUserSkills, listSkills } from "@/server/services/profiles";
import { getSkillTreeForUser } from "@/server/services/skill-tree";
import { MAX_SKILL_LEVEL, SKILL_MILESTONES } from "@/lib/levels";
import { cn, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SkillTree } from "@/components/skills/skill-tree";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  title: "Skill tree",
  description: "Explore your skill constellation — connected skills, separate levels, milestones and the verified achievements behind each node.",
};

export default async function SkillsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [allSkills, userSkills, tree] = await Promise.all([listSkills(), getUserSkills(user.id), getSkillTreeForUser(user.id)]);

  const practiced = userSkills.filter((us) => us.xp > 0);
  const totalSkillXp = userSkills.reduce((sum, us) => sum + us.xp, 0);
  const top = [...practiced].sort((a, b) => b.xp - a.xp)[0] ?? null;
  const mastered = practiced.filter((us) => us.level >= MAX_SKILL_LEVEL).length;
  const activeNodes = tree.filter((t) => t.xp > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Skill tree</p>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Grow your <span className="text-gradient">capabilities</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
            Every skill is its own constellation node with a separate level, milestones and verified achievement history. Approved achievements credit verified
            XP to each skill they tag — select a node to explore it.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button asChild>
            <Link href="/achievements/new">
              <Plus /> Tag skills on an achievement
            </Link>
          </Button>
        </div>
      </div>

      {/* Headline numbers */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PulseStat
          label="Total skill XP"
          value={formatNumber(totalSkillXp)}
          hint="Verified XP credited to skills"
          icon={<GitFork />}
          color="#a78bfa"
        />
        <PulseStat
          label="Nodes active"
          value={`${activeNodes} / ${allSkills.length}`}
          hint="Skills with at least one verified credit"
          icon={<Sparkles />}
          color="#38bdf8"
        />
        <PulseStat
          label="Strongest skill"
          value={top ? top.skill.name : "—"}
          hint={top ? `Level ${top.level} · ${formatNumber(top.xp)} XP` : "Tag a skill on your first approved achievement"}
          icon={<Star />}
          color="#fbbf24"
        />
        <PulseStat
          label="Mastered"
          value={`${mastered}`}
          hint={`Skills at Level ${MAX_SKILL_LEVEL}`}
          icon={<Sparkles />}
          color="#34d399"
        />
      </div>

      <Reveal delay={0.05}>
        <SkillTree
          skills={tree}
          core={{ level: user.level, name: user.displayName, avatarUrl: user.avatarUrl }}
          className="card-surface rounded-[1.75rem] p-3 sm:p-5"
        />
      </Reveal>

      <Reveal delay={0.08}>
        <section className="card-surface rounded-[1.75rem] p-5 sm:p-6" aria-labelledby="how-skills-work">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#c4b5fd]">Rules of the tree</p>
          <h2 id="how-skills-work" className="mt-1 font-display text-lg font-bold tracking-tight">
            How skill levels work
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
            {SKILL_MILESTONES.map(([level, xp], i) => (
              <span key={level} className="inline-flex items-center gap-2">
                {i > 0 ? <span className="text-faint">→</span> : null}
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/8 bg-black/25 px-2.5 py-1.5">
                  {i === 0 ? <Sparkles className="size-3 text-[#c4b5fd]" /> : <Lock className="size-3 text-faint" />}
                  <span className="font-bold text-foreground">Lv {level}</span>
                  <span className="tabular-nums text-faint">{formatNumber(xp)} XP</span>
                </span>
              </span>
            ))}
          </div>
          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-muted">
            When an achievement is approved, its verified XP is credited in full to each tagged skill (up to four per achievement) on a 1–{MAX_SKILL_LEVEL} curve.
            Skill levels never come from missions or adjustments — only human-verified results move a node.
          </p>
        </section>
      </Reveal>

      <div className="flex flex-col items-start justify-between gap-3 rounded-[1.75rem] border border-white/8 bg-[linear-gradient(120deg,rgba(124,58,237,0.16),rgba(14,165,233,0.08))] p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <p className="font-display text-base font-semibold tracking-tight">Want to level a skill faster?</p>
          <p className="mt-0.5 text-sm text-muted">
            Submit achievements that genuinely demonstrate the skill and tag it. Verified results are the only way up.
          </p>
        </div>
        <Button asChild variant="secondary" className="shrink-0">
          <Link href="/achievements/new">
            Submit an achievement <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function PulseStat({
  label,
  value,
  hint,
  icon,
  color,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-[1.5rem] border border-white/8 bg-[linear-gradient(160deg,rgba(22,20,44,0.8),rgba(10,10,22,0.92))] p-4 sm:p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full opacity-30 blur-2xl"
        style={{ background: `radial-gradient(circle, ${color}, transparent 70%)` }}
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-faint">{label}</p>
        <span className="grid size-8 shrink-0 place-items-center rounded-xl border" style={{ borderColor: `${color}45`, background: `${color}14`, color }}>
          {icon}
        </span>
      </div>
      <p className={cn("relative mt-2 truncate font-display text-2xl font-bold tracking-tight")}>{value}</p>
      <p className="relative mt-1 truncate text-[11px] text-muted" title={hint}>
        {hint}
      </p>
    </div>
  );
}
