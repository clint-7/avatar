import { deleteAccountSchema } from "@/lib/validation";
import { clearSessionCookie, requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { deleteAccount } from "@/server/services/profiles";

export async function DELETE(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`account-delete:${user.id}`, 5, 60 * 60_000);
    const input = await parseJsonBody(request, deleteAccountSchema);
    await deleteAccount(user, input.password);
    await clearSessionCookie();
    return json({ ok: true, next: "/" });
  });
}
