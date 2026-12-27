import { reactionSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { toggleReaction } from "@/server/services/social";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    await rateLimit(`reaction:${user.id}`, 120, 60 * 60_000);
    const input = await parseJsonBody(request, reactionSchema);
    const result = await toggleReaction(user, id, input.type);
    return json({ ok: true, ...result });
  });
}
