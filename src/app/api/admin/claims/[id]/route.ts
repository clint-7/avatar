import { claimDecisionSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody } from "@/server/http";
import { decideClaim } from "@/server/services/public-figures";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const { id } = await context.params;
    const input = await parseJsonBody(request, claimDecisionSchema);
    const claim = await decideClaim(admin, id, input, { ip: clientIp(request) });
    return json({ ok: true, claim });
  });
}
