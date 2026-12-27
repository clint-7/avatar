import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody } from "@/server/http";
import { markNotificationsRead } from "@/server/services/notifications";

const schema = z.object({ ids: z.array(z.string().min(1).max(80)).max(200).optional() });

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const input = await parseJsonBody(request, schema);
    const updated = await markNotificationsRead(user.id, input.ids);
    return json({ ok: true, updated });
  });
}
