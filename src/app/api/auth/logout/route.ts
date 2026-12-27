import { logoutUser } from "@/server/auth/service";
import { assertSameOrigin, handleApi, json } from "@/server/http";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    await logoutUser();
    return json({ ok: true });
  });
}
