import { profileUpdateSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { updateProfile } from "@/server/services/profiles";

export async function PATCH(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`profile-update:${user.id}`, 30, 60 * 60_000);
    const input = await parseJsonBody(request, profileUpdateSchema);
    const profile = await updateProfile(user, input);
    return json({ ok: true, profile });
  });
}
