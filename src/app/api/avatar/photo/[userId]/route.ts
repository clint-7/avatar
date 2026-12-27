import { getSessionUser } from "@/server/auth/session";
import { getAvatarPhoto } from "@/server/avatars";
import { clientIp, handleApi, json, rateLimit } from "@/server/http";

/**
 * Serves an uploaded avatar photo after an access check (owner, staff, or the
 * profile's visibility setting — public / followers). Non-public photos are
 * deliberately indistinguishable from missing ones (404).
 */
export async function GET(request: Request, context: { params: Promise<{ userId: string }> }) {
  return handleApi(async () => {
    const { userId } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(userId)) {
      return json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
    }
    await rateLimit(`avatar-photo-view:${clientIp(request) ?? "anon"}`, 1500, 60_000);
    const viewer = await getSessionUser();
    const photo = await getAvatarPhoto(userId, viewer);
    if (!photo) {
      return json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
    }
    return new Response(new Uint8Array(photo.bytes), {
      status: 200,
      headers: {
        "Content-Type": photo.mime,
        "Content-Length": String(photo.bytes.length),
        "Cache-Control": "private, max-age=60",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  });
}
