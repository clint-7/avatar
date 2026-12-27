import { onboardingSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { completeOnboarding } from "@/server/services/profiles";

export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`onboarding:${user.id}`, 20, 60 * 60_000);
    const input = await parseJsonBody(request, onboardingSchema);
    const profile = await completeOnboarding(user, input);
    return json({ ok: true, profile, next: "/dashboard" });
  });
}
