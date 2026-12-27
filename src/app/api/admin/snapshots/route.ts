import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json } from "@/server/http";
import { generateLeaderboardSnapshots } from "@/server/services/leaderboards";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const count = await generateLeaderboardSnapshots(admin.id);
    return json({ ok: true, snapshots: count });
  });
}
