import { getSessionUser } from "@/server/auth/session";
import { ApiError } from "@/server/errors";
import { handleApi, json } from "@/server/http";
import { getAchievementDetail } from "@/server/services/achievements";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    const { id } = await context.params;
    const viewer = await getSessionUser();
    const detail = await getAchievementDetail(id, viewer);
    if (!detail) throw new ApiError(404, "ACHIEVEMENT_NOT_FOUND", "Achievement not found.");
    return json({ achievement: detail });
  });
}
