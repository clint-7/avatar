import type { MetadataRoute } from "next";

function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").trim().replace(/\/$/, "");
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/people", "/people/", "/@", "/search"],
        // Member-only and API surfaces are not for crawlers. Evidence files are private anyway.
        disallow: ["/api/", "/admin", "/reviews", "/dashboard", "/feed", "/achievements", "/skills", "/missions", "/leaderboard", "/discover", "/compare", "/notifications", "/settings", "/onboarding", "/login", "/register", "/forgot-password", "/reset-password"],
      },
    ],
    sitemap: `${baseUrl()}/sitemap.xml`,
  };
}
