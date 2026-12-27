import { requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { ApiError } from "@/server/errors";
import { handleApi, json } from "@/server/http";
import { getAchievementDetail } from "@/server/services/achievements";
import { getEvidenceStorage } from "@/server/storage";

const SIGNED_URL_TTL_SECONDS = 120;

/**
 * Issues a short-lived signed URL for a private evidence file. Only the owner,
 * reviewers, moderators and admins can obtain one; everyone else gets 404 so
 * the existence of private evidence is not disclosed.
 */
export async function GET(_request: Request, context: { params: Promise<{ id: string; evidenceId: string }> }) {
  return handleApi(async () => {
    const user = await requireUser();
    const { id, evidenceId } = await context.params;
    const detail = await getAchievementDetail(id, user);
    if (!detail || !detail.canViewEvidence) {
      throw new ApiError(404, "EVIDENCE_NOT_FOUND", "Evidence not found.");
    }
    const db = await getDb();
    const row = await db.get<{ storage_path: string | null; kind: string; file_name: string | null }>(
      "SELECT storage_path, kind, file_name FROM achievement_evidence WHERE id = ? AND achievement_id = ?",
      [evidenceId, id],
    );
    if (!row || row.kind !== "file" || !row.storage_path) {
      throw new ApiError(404, "EVIDENCE_NOT_FOUND", "Evidence not found.");
    }
    const url = await getEvidenceStorage().createSignedUrl(row.storage_path, SIGNED_URL_TTL_SECONDS);
    return json({ url, expiresIn: SIGNED_URL_TTL_SECONDS, fileName: row.file_name });
  });
}
