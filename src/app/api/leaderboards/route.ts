import { handleApi, json } from "@/server/http";
import { getLeaderboard, normalizeLeaderboardQuery } from "@/server/services/leaderboards";

export async function GET(request: Request) {
  return handleApi(async () => {
    const params = new URL(request.url).searchParams;
    const query = normalizeLeaderboardQuery({
      scope: params.get("scope"),
      scopeKey: params.get("scopeKey"),
      period: params.get("period"),
      metric: params.get("metric"),
      page: params.get("page"),
      pageSize: params.get("pageSize"),
      season: params.get("season"),
    });
    const result = await getLeaderboard(query);
    return json(result);
  });
}
