import { getSessionUser } from "@/server/auth/session";
import { handleApi, json } from "@/server/http";
import { unreadCount } from "@/server/services/notifications";

export async function GET() {
  return handleApi(async () => {
    const user = await getSessionUser();
    if (!user) return json({ user: null, unread: 0 });
    return json({ user, unread: await unreadCount(user.id) });
  });
}
