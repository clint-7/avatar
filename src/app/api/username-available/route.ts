import { usernameSchema } from "@/lib/validation";
import { getSessionUser } from "@/server/auth/session";
import { handleApi, json } from "@/server/http";
import { isUsernameAvailable } from "@/server/services/profiles";

export async function GET(request: Request) {
  return handleApi(async () => {
    const raw = new URL(request.url).searchParams.get("username") ?? "";
    const parsed = usernameSchema.safeParse(raw);
    if (!parsed.success) {
      return json({ available: false, reason: parsed.error.issues[0]?.message ?? "Invalid username" });
    }
    const user = await getSessionUser();
    const available = await isUsernameAvailable(parsed.data, user?.id);
    return json({ available, reason: available ? null : "That username is already taken." });
  });
}
