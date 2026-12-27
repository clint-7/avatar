import { xpAdjustSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { adjustXp } from "@/server/services/xp";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const input = await parseJsonBody(request, xpAdjustSchema);
    const meta = requestMeta(request);
    const result = await adjustXp({
      userId: input.userId,
      amount: input.amount,
      reason: input.reason,
      admin: { id: admin.id, username: admin.username, role: admin.role },
      ip: clientIp(request),
      userAgent: meta.userAgent,
    });
    return json({ ok: true, entry: result.entry, newLevel: result.newLevel, newTotalXp: result.newTotalXp });
  });
}
