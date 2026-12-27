import { settingsUpdateSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { updateSettings } from "@/server/services/profiles";

export async function PATCH(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`settings-update:${user.id}`, 60, 60 * 60_000);
    const input = await parseJsonBody(request, settingsUpdateSchema);
    const settings = await updateSettings(user, input);
    return json({ ok: true, settings });
  });
}
