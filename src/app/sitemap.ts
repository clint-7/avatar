import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").trim().replace(/\/$/, "");
}

/** Public, indexable pages only: landing, benchmark directory and profiles, plus public member profiles. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = baseUrl();
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${base}/people`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
  ];

  try {
    const { getDb } = await import("@/server/db");
    const db = await getDb();
    const figures = await db.all<{ slug: string; updated_at: string }>("SELECT slug, updated_at FROM public_figures ORDER BY is_featured DESC, name ASC LIMIT 500");
    for (const f of figures) {
      entries.push({ url: `${base}/people/${f.slug}`, lastModified: f.updated_at ? new Date(f.updated_at) : now, changeFrequency: "weekly", priority: 0.7 });
    }
    const members = await db.all<{ username: string; updated_at: string }>(
      `SELECT p.username AS username, p.updated_at AS updated_at
       FROM profiles p LEFT JOIN profile_settings ps ON ps.profile_id = p.id
       WHERE p.onboarding_completed = 1 AND p.is_public = 1 AND p.is_suspended = 0 AND COALESCE(ps.profile_visibility, 'public') = 'public'
       ORDER BY p.verified_xp DESC LIMIT 1000`,
    );
    for (const m of members) {
      entries.push({ url: `${base}/@${m.username}`, lastModified: m.updated_at ? new Date(m.updated_at) : now, changeFrequency: "weekly", priority: 0.6 });
    }
  } catch (error) {
    console.error("[ascend:sitemap] falling back to static routes", error instanceof Error ? error.message : error);
  }

  return entries;
}
