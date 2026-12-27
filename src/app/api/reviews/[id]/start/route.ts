import { REVIEWER_ROLES } from "@/lib/constants";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, rateLimit, requestMeta } from "@/server/http";
import { startReview } from "@/server/services/reviews";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const reviewer = await requireRole(REVIEWER_ROLES);
    const { id } = await context.params;
    await rateLimit(`review-start:${reviewer.id}`, 120, 60 * 60_000);
    const meta = requestMeta(request);
    const result = await startReview(reviewer, id, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, ...result });
  });
}
