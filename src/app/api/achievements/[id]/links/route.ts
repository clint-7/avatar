import { evidenceLinkSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json, parseJsonBody, rateLimit } from "@/server/http";
import { addEvidenceLink } from "@/server/services/achievements";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    await rateLimit(`evidence-link:${user.id}`, 40, 60 * 60_000);
    const input = await parseJsonBody(request, evidenceLinkSchema);
    const evidence = await addEvidenceLink(user, id, input);
    return json({ ok: true, evidence }, { status: 201 });
  });
}
