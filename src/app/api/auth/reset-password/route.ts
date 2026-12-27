import { resetPasswordSchema } from "@/lib/validation";
import { resetLocalPassword, updateSupabasePassword } from "@/server/auth/service";
import { authMode } from "@/server/env";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    await rateLimit(`reset:${clientIp(request) ?? "unknown"}`, 10, 30 * 60_000);
    const input = await parseJsonBody(request, resetPasswordSchema);
    if (authMode() === "supabase") {
      // In Supabase mode the recovery session comes from the emailed link via /auth/callback.
      await updateSupabasePassword(input.password);
    } else {
      await resetLocalPassword(input.token, input.password);
    }
    return json({ ok: true, next: "/login?reset=1" });
  });
}
