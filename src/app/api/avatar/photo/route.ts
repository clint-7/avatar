import { AVATAR_MAX_BYTES } from "@/lib/constants";
import { requireUser } from "@/server/auth/session";
import { removeAvatarPhoto, uploadAvatarPhoto } from "@/server/avatars";
import { ApiError } from "@/server/errors";
import { assertSameOrigin, clientIp, handleApi, json, rateLimit, requestMeta } from "@/server/http";

/** Upload a profile photo (JPG/PNG/WebP, <= 4 MB, magic-byte validated, private storage). */
export async function POST(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`avatar-photo-upload:${user.id}`, 15, 60 * 60_000);

    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (declaredLength > AVATAR_MAX_BYTES + 256 * 1024) {
      throw new ApiError(413, "FILE_TOO_LARGE", "Profile photos must be 4 MB or smaller.", {
        file: ["Profile photos must be 4 MB or smaller."],
      });
    }
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Upload the image as multipart/form-data.");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "INVALID_UPLOAD", "The upload could not be read. Try again.");
    }
    const file = form.get("file");
    if (!file || typeof file === "string") {
      throw new ApiError(422, "FILE_REQUIRED", "Choose an image to upload.", { file: ["Choose an image to upload."] });
    }
    if (file.size > AVATAR_MAX_BYTES) {
      throw new ApiError(413, "FILE_TOO_LARGE", "Profile photos must be 4 MB or smaller.", {
        file: ["Profile photos must be 4 MB or smaller."],
      });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const meta = requestMeta(request);
    const state = await uploadAvatarPhoto(
      user,
      { name: file.name || "avatar", declaredType: file.type || "", bytes },
      { ip: clientIp(request), userAgent: meta.userAgent },
    );
    return json({ ok: true, state }, { status: 201 });
  });
}

/** Remove the uploaded photo and return to the illustrated look. */
export async function DELETE(request: Request) {
  return handleApi(async () => {
    assertSameOrigin(request);
    const user = await requireUser();
    await rateLimit(`avatar-photo-delete:${user.id}`, 20, 60 * 60_000);
    const meta = requestMeta(request);
    const state = await removeAvatarPhoto(user, { ip: clientIp(request), userAgent: meta.userAgent });
    return json({ ok: true, state });
  });
}
