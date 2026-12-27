import { achievementTypeCreateSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { createAchievementType } from "@/server/services/admin";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const input = await parseJsonBody(request, achievementTypeCreateSchema);
    const meta = requestMeta(request);
    const result = await createAchievementType(admin, input, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, id: result.id }, { status: 201 });
  });
}
