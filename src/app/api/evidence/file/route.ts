import path from "node:path";
import { storageMode } from "@/server/env";
import { handleApi, json } from "@/server/http";
import { readLocalEvidenceFile, verifyLocalEvidenceSignature } from "@/server/storage";

const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

/**
 * Serves a private evidence file in local storage mode. Access requires a
 * valid, unexpired HMAC signature that was minted server-side for an
 * authorised viewer (see /api/achievements/[id]/evidence/[evidenceId]/url).
 */
export async function GET(request: Request) {
  return handleApi(async () => {
    if (storageMode() !== "local") {
      return json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
    }
    const params = new URL(request.url).searchParams;
    const storagePath = params.get("path") ?? "";
    const exp = params.get("exp") ?? "";
    const sig = params.get("sig") ?? "";
    if (!storagePath || !exp || !sig || !verifyLocalEvidenceSignature(storagePath, exp, sig)) {
      return json({ error: { code: "INVALID_SIGNATURE", message: "This evidence link is invalid or has expired." } }, { status: 403 });
    }
    const bytes = readLocalEvidenceFile(storagePath);
    if (!bytes) {
      return json({ error: { code: "NOT_FOUND", message: "File not found." } }, { status: 404 });
    }
    const ext = path.extname(storagePath).toLowerCase();
    const mime = MIME_BY_EXT[ext] ?? "application/octet-stream";
    const fileName = path.basename(storagePath);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `inline; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      },
    });
  });
}
