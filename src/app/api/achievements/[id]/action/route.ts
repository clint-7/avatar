import { achievementActionSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { resubmitAchievement, toggleProject, withdrawAchievement } from "@/server/services/achievements";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    await rateLimit(`achievement-action:${user.id}`, 60, 60 * 60_000);
    const input = await parseJsonBody(request, achievementActionSchema);
    if (input.action === "withdraw") {
      await withdrawAchievement(user, id);
      return json({ ok: true, action: "withdraw", next: `/achievements/${id}` });
    }
    if (input.action === "resubmit") {
      await resubmitAchievement(user, id);
      return json({ ok: true, action: "resubmit", next: `/achievements/${id}` });
    }
    const result = await toggleProject(user, id);
    return json({ ok: true, action: "toggle_project", isProject: result.isProject });
  });
}
