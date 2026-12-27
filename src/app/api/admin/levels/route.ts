import { thresholdsSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { updateLevelThresholds } from "@/server/services/admin";

export async function PUT(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const input = await parseJsonBody(request, thresholdsSchema);
    const meta = requestMeta(request);
    const result = await updateLevelThresholds(admin, input.thresholds, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, changedProfiles: result.changedProfiles });
  });
}
