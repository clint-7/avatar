import { EVIDENCE_MAX_BYTES } from "@/lib/constants";
import { requireUser } from "@/server/auth/session";
import { ApiError } from "@/server/errors";
import { assertSameOrigin, clientIp, handleApi, json, rateLimit } from "@/server/http";
import { addEvidenceFile } from "@/server/services/achievements";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    await rateLimit(`evidence-upload:${user.id}`, 40, 60 * 60_000);

    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (declaredLength > EVIDENCE_MAX_BYTES + 256 * 1024) {
      throw new ApiError(413, "FILE_TOO_LARGE", "Evidence files must be 10 MB or smaller.");
    }
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Upload the file as multipart/form-data.");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "INVALID_UPLOAD", "The upload could not be read. Try again.");
    }
    const file = form.get("file");
    if (!file || typeof file === "string") {
      throw new ApiError(422, "FILE_REQUIRED", "Choose a file to upload.", { file: ["Choose a file to upload."] });
    }
    if (file.size === 0) {
      throw new ApiError(422, "EMPTY_FILE", "That file is empty.", { file: ["That file is empty."] });
    }
    if (file.size > EVIDENCE_MAX_BYTES) {
      throw new ApiError(413, "FILE_TOO_LARGE", "Evidence files must be 10 MB or smaller.", {
        file: ["Evidence files must be 10 MB or smaller."],
      });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const evidence = await addEvidenceFile(
      user,
      id,
      { name: file.name || "evidence", declaredType: file.type || "", bytes },
      { ip: clientIp(request) },
    );
    return json({ ok: true, evidence }, { status: 201 });
  });
}
