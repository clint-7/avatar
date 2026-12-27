import { requireUser } from "@/server/auth/session";
import { handleApi, json, rateLimit } from "@/server/http";
import { exportAccountData } from "@/server/services/profiles";

export async function GET() {
  return handleApi(async () => {
    const user = await requireUser();
    await rateLimit(`account-export:${user.id}`, 5, 60 * 60_000);
    const data = await exportAccountData(user);
    const filename = `avatar-account-${user.username}-${new Date().toISOString().slice(0, 10)}.json`;
    return json(data, {
      headers: {
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  });
}
