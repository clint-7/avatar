export interface SkillBranch {
  id: string;
  label: string;
  tagline: string;
  color: string;
  icon: string;
}

export const SKILL_BRANCHES: SkillBranch[] = [
  { id: "craft", label: "Craft & Technology", tagline: "Build things that work.", color: "#a78bfa", icon: "cpu" },
  { id: "venture", label: "Venture & Finance", tagline: "Turn value into momentum.", color: "#fbbf24", icon: "rocket" },
  { id: "people", label: "People & Leadership", tagline: "Grow yourself by growing others.", color: "#38bdf8", icon: "users" },
  { id: "expression", label: "Expression & Media", tagline: "Make ideas impossible to ignore.", color: "#f472b6", icon: "palette" },
  { id: "vitality", label: "Body & Vitality", tagline: "Show up for yourself, daily.", color: "#34d399", icon: "dumbbell" },
];

export const SKILL_BRANCH_MAP = new Map(SKILL_BRANCHES.map((b) => [b.id, b]));

export function skillBranch(id: string): SkillBranch {
  return (
    SKILL_BRANCH_MAP.get(id) ?? { id, label: "General", tagline: "Broad, transferable capabilities.", color: "#a78bfa", icon: "sparkles" }
  );
}
