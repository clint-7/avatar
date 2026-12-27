import { registerSchema } from "@/lib/validation";
import { registerUser } from "@/server/auth/service";
import { assertSameOrigin, clientIp, handleApi, json, parseJsonBody, rateLimit, requestMeta } from "@/server/http";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    await rateLimit(`register:${clientIp(request) ?? "unknown"}`, 10, 60 * 60_000);
    const input = await parseJsonBody(request, registerSchema);
    const meta = requestMeta(request);
    const result = await registerUser({ email: input.email, password: input.password, displayName: input.displayName }, meta);
    return json(
      {
        ok: true,
        needsEmailConfirmation: result.needsEmailConfirmation,
        next: result.needsEmailConfirmation ? "/login?checkEmail=1" : "/onboarding",
      },
      { status: 201 },
    );
  });
}
