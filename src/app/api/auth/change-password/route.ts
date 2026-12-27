import { z } from "zod";
import { passwordSchema } from "@/lib/validation";
import { changePassword } from "@/server/auth/service";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";

const schema = z.object({
  currentPassword: z.string().max(128).optional().default(""),
  newPassword: passwordSchema,
});

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`change-password:${user.id}`, 8, 30 * 60_000);
    const input = await parseJsonBody(request, schema);
    await changePassword(user.id, input.currentPassword, input.newPassword);
    return json({ ok: true });
  });
}
