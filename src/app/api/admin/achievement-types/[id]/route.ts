import { achievementTypeUpdateSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { updateAchievementType } from "@/server/services/admin";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const { id } = await context.params;
    const input = await parseJsonBody(request, achievementTypeUpdateSchema);
    const meta = requestMeta(request);
    await updateAchievementType(admin, id, input, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true });
  });
}
