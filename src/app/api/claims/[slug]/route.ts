import { claimSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { submitClaim } from "@/server/services/public-figures";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { slug } = await context.params;
    await rateLimit(`claim:${user.id}`, 10, 24 * 60 * 60_000);
    const input = await parseJsonBody(request, claimSchema);
    const result = await submitClaim(user, slug, input, { ip: clientIp(request) });
    return json({ ok: true, id: result.id }, { status: 201 });
  });
}
