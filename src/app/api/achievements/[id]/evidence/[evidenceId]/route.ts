import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json } from "@/server/http";
import { removeEvidence } from "@/server/services/achievements";

export async function DELETE(request: Request, context: { params: Promise<{ id: string; evidenceId: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id, evidenceId } = await context.params;
    await removeEvidence(user, id, evidenceId);
    return json({ ok: true });
  });
}
