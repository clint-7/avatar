import type { Metadata } from "next";
import { getDb } from "@/server/db";
import { getPlatformSettings } from "@/server/services/settings";
import { getThresholds } from "@/server/services/levels";
import { EconomyForm } from "@/components/admin/economy-form";

export const metadata: Metadata = { title: "XP economy" };

export default async function AdminEconomyPage() {
  const db = await getDb();
  const [settings, thresholds] = await Promise.all([getPlatformSettings(db), getThresholds(db)]);

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-display text-xl font-bold tracking-tight">XP economy configuration</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          The scoring formula and the level curve are data, not code. Changes apply to future reviews and recalculate stored levels immediately. Existing ledger
          entries are never rewritten — XP amounts are fixed at the moment a reviewer approves.
        </p>
      </div>
      <EconomyForm initialWeights={settings.xpWeights} initialThresholds={thresholds} savedWeightsAt={null} />
    </div>
  );
}
