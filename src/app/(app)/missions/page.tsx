import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { getMissionBoard } from "@/server/services/missions";
import { PageHeader } from "@/components/ui/empty-state";
import { MissionBoardView } from "@/components/missions/mission-board";

export const metadata: Metadata = { title: "Daily missions" };

export default async function MissionsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const board = await getMissionBoard(user);

  return (
    <div>
      <PageHeader
        eyebrow="Missions"
        title="Small steps, every day"
        description="Daily and weekly missions nudge you to keep momentum between verified achievements. Their XP is capped and tracked separately from verified XP."
      />
      <MissionBoardView initialBoard={board} />
    </div>
  );
}
