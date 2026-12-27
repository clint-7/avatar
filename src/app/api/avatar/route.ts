import { avatarSaveSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { getAvatarState, saveAvatarLook } from "@/server/avatars";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";

/** Current member's avatar state: look, unlock context, catalog with lock states. */
export async function GET() {
  return handleApi(async () => {
    const user = await requireUser();
    const state = await getAvatarState(user.id);
    return json({ state });
  });
}

/** Save the illustrated look or switch photo mode styling. Lock rules enforced server-side. */
export async function PUT(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`avatar-save:${user.id}`, 60, 60 * 60_000);
    const input = await parseJsonBody(request, avatarSaveSchema);
    const state = await saveAvatarLook(user, input);
    return json({ ok: true, state });
  });
}
