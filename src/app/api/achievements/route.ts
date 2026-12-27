import { achievementCreateSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { createAchievement } from "@/server/services/achievements";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`achievement-create:${user.id}`, 20, 60 * 60_000);
    const input = await parseJsonBody(request, achievementCreateSchema);
    const result = await createAchievement(user, input);
    return json({ ok: true, id: result.id, next: `/achievements/${result.id}` }, { status: 201 });
  });
}
