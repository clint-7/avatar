import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/server/db";
import { getPlatformSettings } from "@/server/services/settings";
import { listSkills } from "@/server/services/profiles";
import { listAchievementTypes, listCategories } from "@/server/services/taxonomy";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/empty-state";
import { AchievementForm } from "@/components/achievements/achievement-form";

export const metadata: Metadata = { title: "Submit achievement" };

export default async function NewAchievementPage() {
  const db = await getDb();
  const [categories, types, skills, settings] = await Promise.all([
    listCategories(),
    listAchievementTypes(),
    listSkills(),
    getPlatformSettings(db),
  ]);

  return (
    <div>
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href="/achievements">
            <ArrowLeft /> My achievements
          </Link>
        </Button>
      </div>
      <PageHeader
        eyebrow="New submission"
        title="Submit an achievement"
        description="Document something real you've done. A human reviewer verifies your evidence and assigns scores — then XP lands in your ledger."
      />
      <AchievementForm categories={categories} types={types} skills={skills} weights={settings.xpWeights} />
    </div>
  );
}
