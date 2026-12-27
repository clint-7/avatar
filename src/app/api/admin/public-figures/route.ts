import { publicFigureUpsertSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { upsertPublicFigure } from "@/server/services/admin";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const input = await parseJsonBody(request, publicFigureUpsertSchema);
    const meta = requestMeta(request);
    const result = await upsertPublicFigure(admin, input, undefined, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, ...result }, { status: 201 });
  });
}
