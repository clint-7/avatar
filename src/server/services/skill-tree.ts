import type { SkillTreeAchievement, SkillTreeSkill } from "@/components/skills/skill-tree";
import { getDb } from "../db";
import { listOwnAchievements } from "./achievements";
import { getUserSkills, listSkills } from "./profiles";

/**
 * Builds the interactive skill-tree payload for a member: every active skill
 * with its XP/level and the verified (approved) achievements that credited it.
 * `publicOnly` restricts the achievement history to public entries, for profile
 * previews shown to visitors.
 */
export async function getSkillTreeForUser(userId: string, options: { publicOnly?: boolean } = {}): Promise<SkillTreeSkill[]> {
  const db = await getDb();
  void db;
  const [allSkills, userSkills, achievements] = await Promise.all([listSkills(), getUserSkills(userId), listOwnAchievements(userId)]);
  const owned = new Map(userSkills.map((us) => [us.skillId, us]));

  const approved = achievements.filter((a) => a.status === "approved" && (!options.publicOnly || a.isPublic));
  const history = new Map<string, SkillTreeAchievement[]>();
  for (const a of approved) {
    for (const skill of a.skills) {
      const list = history.get(skill.id) ?? [];
      list.push({
        id: a.id,
        title: a.title,
        xpAwarded: a.xpAwarded,
        approvedAt: a.approvedAt,
        categoryColor: a.category?.color,
        categoryName: a.category?.name,
      });
      history.set(skill.id, list);
    }
  }

  return allSkills.map((skill) => {
    const mine = owned.get(skill.id);
    const list = (history.get(skill.id) ?? []).sort((x, y) => (y.approvedAt ?? "").localeCompare(x.approvedAt ?? ""));
    return {
      id: skill.id,
      name: skill.name,
      description: skill.description,
      color: skill.color,
      branch: skill.branch,
      level: mine?.level ?? 1,
      xp: mine?.xp ?? 0,
      achievements: list,
    };
  });
}
