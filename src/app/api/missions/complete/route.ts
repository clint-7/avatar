import { missionCompleteSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { completeMission } from "@/server/services/missions";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`mission-complete:${user.id}`, 40, 60 * 60_000);
    const input = await parseJsonBody(request, missionCompleteSchema);
    const result = await completeMission(user, input);
    return json({ ok: true, ...result });
  });
}
