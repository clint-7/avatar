import { forgotPasswordSchema } from "@/lib/validation";
import { requestPasswordReset } from "@/server/auth/service";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit, requestMeta } from "@/server/http";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    await rateLimit(`forgot:${clientIp(request) ?? "unknown"}`, 8, 30 * 60_000);
    const input = await parseJsonBody(request, forgotPasswordSchema);
    const result = await requestPasswordReset(input.email, requestMeta(request));
    // The response is identical whether or not the email exists (no account enumeration).
    // `devResetUrl` is only ever returned by the local backend when no email provider is configured.
    return json({ ok: true, devResetUrl: result.devResetUrl ?? null });
  });
}
