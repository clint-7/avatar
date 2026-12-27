import { MODERATOR_ROLES } from "@/lib/constants";
import { reportUpdateSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { updateReport } from "@/server/services/social";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const moderator = await requireRole(MODERATOR_ROLES);
    const { id } = await context.params;
    await rateLimit(`report-update:${moderator.id}`, 120, 60 * 60_000);
    const input = await parseJsonBody(request, reportUpdateSchema);
    const report = await updateReport(moderator, id, input, { ip: clientIp(request) });
    return json({ ok: true, report });
  });
}
