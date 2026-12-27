import { missionUpsertSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { upsertMission } from "@/server/services/admin";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const input = await parseJsonBody(request, missionUpsertSchema);
    const meta = requestMeta(request);
    const result = await upsertMission(admin, input, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, id: result.id }, { status: 201 });
  });
}
