import { commentSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { addComment } from "@/server/services/social";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    await rateLimit(`comment:${user.id}`, 30, 10 * 60_000);
    const input = await parseJsonBody(request, commentSchema);
    const comment = await addComment(user, id, input.body, { ip: clientIp(request) });
    return json({ ok: true, comment }, { status: 201 });
  });
}
