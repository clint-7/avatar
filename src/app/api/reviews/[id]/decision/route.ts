import { REVIEWER_ROLES } from "@/lib/constants";
import { reviewActionSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit, requestMeta } from "@/server/http";
import { startReview, submitReviewDecision } from "@/server/services/reviews";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const reviewer = await requireRole(REVIEWER_ROLES);
    const { id } = await context.params;
    await rateLimit(`review-decision:${reviewer.id}`, 120, 60 * 60_000);
    const input = await parseJsonBody(request, reviewActionSchema);
    const meta = requestMeta(request);
    const reviewMeta = { ip: clientIp(request), userAgent: meta.userAgent };

    if (input.action === "start_review") {
      const result = await startReview(reviewer, id, reviewMeta);
      return json({ ok: true, ...result });
    }
    const result = await submitReviewDecision(
      reviewer,
      id,
      { action: input.action, scores: input.scores, notes: input.notes },
      reviewMeta,
    );
    return json({ ok: true, ...result });
  });
}
