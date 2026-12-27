import { publicFigureUpsertSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { upsertPublicFigure } from "@/server/services/admin";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const { id } = await context.params;
    const input = await parseJsonBody(request, publicFigureUpsertSchema);
    const meta = requestMeta(request);
    const result = await upsertPublicFigure(admin, input, id, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, ...result });
  });
}
