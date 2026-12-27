import type { UserRole } from "@/lib/types";
import { adminUserUpdateSchema } from "@/lib/validation";
import { requireRole } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, requestMeta } from "@/server/http";
import { adminUpdateUser } from "@/server/services/admin";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const admin = await requireRole(["admin"]);
    const { id } = await context.params;
    const input = await parseJsonBody(request, adminUserUpdateSchema);
    const meta = requestMeta(request);
    const profile = await adminUpdateUser(
      admin,
      id,
      { role: input.role as UserRole | undefined, suspended: input.suspended },
      { ip: clientIp(request), userAgent: meta.userAgent },
    );
    return json({ ok: true, profile });
  });
}
