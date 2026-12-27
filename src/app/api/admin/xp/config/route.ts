import { xpConfigSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { updateXpConfig } from "@/server/services/admin";

export async function PUT(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const input = await parseJsonBody(request, xpConfigSchema);
    const meta = requestMeta(request);
    const result = await updateXpConfig(admin, input.xpWeights, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, xpWeights: result.xpWeights });
  });
}
