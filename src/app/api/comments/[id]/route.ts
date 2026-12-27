import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handleApi, json } from "@/server/http";
import { deleteComment } from "@/server/services/social";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    await deleteComment(user, id);
    return json({ ok: true });
  });
}
