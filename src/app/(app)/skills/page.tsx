import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, GitFork, Plus, Sparkles } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { getUserSkills, listSkills } from "@/server/services/profiles";
import { SKILL_BRANCHES, skillBranch } from "@/lib/skills";
import { MAX_SKILL_LEVEL, SKILL_MILESTONES, skillProgress } from "@/lib/levels";
import { cn, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader, StatCard } from "@/components/ui/empty-state";
import { CategoryIcon } from "@/components/category-icon";

export const metadata: Metadata = { title: "Skill tree" };

export default async function SkillsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [allSkills, userSkills] = await Promise.all([listSkills(), getUserSkills(user.id)]);
  const owned = new Map(userSkills.map((us) => [us.skillId, us]));

  const practiced = userSkills.filter((us) => us.xp > 0);
  const totalSkillXp = userSkills.reduce((sum, us) => sum + us.xp, 0);
  const top = [...practiced].sort((a, b) => b.xp - a.xp)[0] ?? null;
  const mastered = practiced.filter((us) => us.level >= MAX_SKILL_LEVEL).length;

  const branches = SKILL_BRANCHES.map((branch) => ({
    branch,
    skills: allSkills.filter((s) => s.branch === branch.id),
  }));
  const knownBranches = new Set(SKILL_BRANCHES.map((b) => b.id));
  const extras = allSkills.filter((s) => !knownBranches.has(s.branch));
  if (extras.length > 0) {
    branches.push({ branch: { ...skillBranch("general"), id: "general", label: "More skills", tagline: "Additional ways to grow." }, skills: extras });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Skill tree"
        title="Grow your capabilities"
        description="Skills level up separately from your overall level. Every approved achievement you tag contributes XP to the skills it demonstrates."
        actions={
          <Button asChild>
            <Link href="/achievements/new">
              <Plus /> Tag skills on an achievement
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total skill XP" value={formatNumber(totalSkillXp)} hint="Verified XP credited to skills" icon={<GitFork />} tone="violet" />
        <StatCard label="Skills in motion" value={practiced.length} hint={`of ${allSkills.length} available skills`} icon={<Sparkles />} tone="cyan" />
        <StatCard
          label="Strongest skill"
          value={top ? top.skill.name : "—"}
          hint={top ? `Level ${top.level} · ${formatNumber(top.xp)} XP` : "Tag a skill on your first approved achievement"}
          icon={<Sparkles />}
          tone="amber"
        />
        <StatCard label="Mastered (Lv 20)" value={mastered} hint="Skills at the top of the tree" icon={<Sparkles />} tone="emerald" />
      </div>

      <Card className="mb-8 p-4 sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-faint">How skill levels work</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          {SKILL_MILESTONES.map(([level, xp], i) => (
            <span key={level} className="inline-flex items-center gap-2">
              {i > 0 ? <span className="text-faint">→</span> : null}
              <span className="rounded-lg border border-border bg-elevated/50 px-2.5 py-1">
                <span className="font-bold text-foreground">Lv {level}</span> · {formatNumber(xp)} XP
              </span>
            </span>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          When an achievement is approved, its verified XP is credited to each tagged skill on a 1–20 curve (tagging more skills splits the credit, so tag
          only what the achievement genuinely demonstrates).
        </p>
      </Card>

      <div className="flex flex-col gap-8">
        {branches.map(({ branch, skills }) => {
          const branchXp = skills.reduce((sum, s) => sum + (owned.get(s.id)?.xp ?? 0), 0);
          return (
            <section key={branch.id} aria-labelledby={`branch-${branch.id}`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl" style={{ backgroundColor: `${branch.color}1f`, color: branch.color }}>
                    <CategoryIcon icon={branch.icon} className="size-5" />
                  </span>
                  <div>
                    <h2 id={`branch-${branch.id}`} className="font-display text-lg font-bold tracking-tight">
                      {branch.label}
                    </h2>
                    <p className="text-xs text-muted">{branch.tagline}</p>
                  </div>
                </div>
                <Badge variant="secondary">{formatNumber(branchXp)} XP in this branch</Badge>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {skills.map((skill) => {
                  const us = owned.get(skill.id);
                  const xp = us?.xp ?? 0;
                  const level = us?.level ?? 1;
                  const sp = skillProgress(xp);
                  const started = xp > 0;
                  return (
                    <div
                      key={skill.id}
                      className={cn(
                        "card-surface relative overflow-hidden rounded-2xl p-4 transition-colors",
                        started ? "hover:border-line-strong" : "opacity-80",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 font-display text-[15px] font-semibold">
                            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: skill.color }} />
                            <span className="truncate">{skill.name}</span>
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{skill.description}</p>
                        </div>
                        <span
                          className="grid size-11 shrink-0 place-items-center rounded-xl text-center font-display leading-none"
                          style={{ backgroundColor: started ? `${skill.color}1f` : "var(--elevated)", color: started ? skill.color : "var(--faint)" }}
                        >
                          <span>
                            <span className="block text-[8px] font-bold uppercase tracking-wider opacity-70">Lv</span>
                            <span className="text-base font-bold tabular-nums">{level}</span>
                          </span>
                        </span>
                      </div>
                      <div className="mt-4">
                        <div className="mb-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-medium text-muted">{started ? `${formatNumber(xp)} XP` : "Not started"}</span>
                          <span className="text-faint">
                            {sp.isMax ? "Max level" : started ? `${formatNumber(sp.xpNeeded)} XP to Lv ${sp.nextLevel}` : "Tag on an achievement"}
                          </span>
                        </div>
                        <Progress value={sp.percent} className="h-1.5" barClassName="bg-[linear-gradient(90deg,var(--primary),#c084fc)]" style={{ background: skill.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-2xl border border-border bg-elevated/40 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-display text-sm font-semibold">Want to level a skill faster?</p>
          <p className="mt-0.5 text-sm text-muted">Submit achievements that genuinely demonstrate the skill and tag it. Verified results are the only way up.</p>
        </div>
        <Button asChild variant="secondary">
          <Link href="/achievements/new">
            Submit an achievement <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}
