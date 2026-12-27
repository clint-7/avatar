import { reportSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit, requestMeta } from "@/server/http";
import { createReport } from "@/server/services/social";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`report:${user.id}`, 15, 60 * 60_000);
    const input = await parseJsonBody(request, reportSchema);
    const meta = requestMeta(request);
    const result = await createReport(user, input, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, id: result.id }, { status: 201 });
  });
}
