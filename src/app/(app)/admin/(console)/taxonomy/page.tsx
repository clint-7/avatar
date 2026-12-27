import type { Metadata } from "next";
import { listAchievementTypes, listCategories, listMissions } from "@/server/services/taxonomy";
import { listSkills } from "@/server/services/profiles";
import { TaxonomyManager } from "@/components/admin/taxonomy-manager";

export const metadata: Metadata = { title: "Taxonomy" };

export default async function AdminTaxonomyPage() {
  const [categories, types, skills, missions] = await Promise.all([
    listCategories(true),
    listAchievementTypes({ includeInactive: true }),
    listSkills(true),
    listMissions(true),
  ]);

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-display text-xl font-bold tracking-tight">Taxonomy: categories, types, skills &amp; missions</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Everything members can choose when submitting an achievement or completing a mission lives here. Edits are version-safe: they change what future
          submissions offer and are written to the audit log, but never rewrite past achievements or ledger entries.
        </p>
      </div>
      <TaxonomyManager categories={categories} types={types} skills={skills} missions={missions} />
    </div>
  );
}
