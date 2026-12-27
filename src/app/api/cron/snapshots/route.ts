import { timingSafeEqualStrings } from "@/server/crypto";
import { getSessionUser } from "@/server/auth/session";
import { ApiError } from "@/server/errors";
import { handleApi, json } from "@/server/http";
import { generateLeaderboardSnapshots } from "@/server/services/leaderboards";

/**
 * Periodic leaderboard snapshot job. Call from a scheduler (Vercel Cron,
 * GitHub Actions, etc.) with `Authorization: Bearer $CRON_SECRET`. When no
 * CRON_SECRET is configured, only a signed-in administrator may trigger it.
 */
async function handle(request: Request) {
  return handleApi(async () => {
    const secret = (process.env.CRON_SECRET ?? "").trim();
    const auth = request.headers.get("authorization") ?? "";
    let actorId: string | null = null;
    if (secret) {
      const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
      if (!token || !timingSafeEqualStrings(token, secret)) {
        throw new ApiError(401, "UNAUTHORIZED", "Invalid cron credentials.");
      }
    } else {
      const user = await getSessionUser();
      if (!user || user.role !== "admin") {
        throw new ApiError(401, "UNAUTHORIZED", "Configure CRON_SECRET or sign in as an administrator.");
      }
      actorId = user.id;
    }
    const count = await generateLeaderboardSnapshots(actorId);
    return json({ ok: true, snapshots: count });
  });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
