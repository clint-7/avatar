import { requireUser } from "@/server/auth/session";
import { handleApi, json } from "@/server/http";
import { listNotifications } from "@/server/services/notifications";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireUser();
    const params = new URL(request.url).searchParams;
    const unreadOnly = params.get("unread") === "1";
    const limit = Math.min(100, Math.max(1, Number(params.get("limit") ?? "40") || 40));
    const result = await listNotifications(user.id, { limit, unreadOnly });
    return json(result);
  });
}
