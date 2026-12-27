import { blockSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { setBlock } from "@/server/services/social";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`block:${user.id}`, 30, 60 * 60_000);
    const input = await parseJsonBody(request, blockSchema);
    const result = await setBlock(user, input.username, input.action);
    return json({ ok: true, ...result });
  });
}
