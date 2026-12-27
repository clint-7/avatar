import { loginSchema } from "@/lib/validation";
import { loginUser } from "@/server/auth/service";
import { getSessionUser } from "@/server/auth/session";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit, requestMeta } from "@/server/http";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const input = await parseJsonBody(request, loginSchema);
    const ip = clientIp(request) ?? "unknown";
    await rateLimit(`login-ip:${ip}`, 30, 15 * 60_000);
    await rateLimit(`login-email:${input.email}`, 10, 15 * 60_000);
    await loginUser({ email: input.email, password: input.password }, requestMeta(request));
    const user = await getSessionUser();
    return json({
      ok: true,
      next: user?.onboardingCompleted ? "/dashboard" : "/onboarding",
    });
  });
}
