import { followSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { toggleFollow } from "@/server/services/social";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`follow:${user.id}`, 60, 60 * 60_000);
    const input = await parseJsonBody(request, followSchema);
    const result = await toggleFollow(user, input.username, { ip: clientIp(request) });
    return json({ ok: true, ...result });
  });
}
