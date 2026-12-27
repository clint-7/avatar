import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Next.js 16 Proxy (formerly middleware).
 *
 * Two jobs, neither of which is an authorisation decision:
 *
 * 1. When Supabase Auth is configured, refresh the Supabase session cookie on
 *    navigations so Server Components always see a valid session.
 * 2. When a signed-out visitor hits a member-only page, bounce them to
 *    `/login?next=<path>` so they land where they intended after signing in.
 *
 * Every protected page and API route still re-checks the session and role on
 * the server — the proxy is only a convenience redirect.
 */

const APP_PREFIXES = [
  "/dashboard",
  "/avatar",
  "/feed",
  "/skills",
  "/missions",
  "/leaderboard",
  "/discover",
  "/compare",
  "/notifications",
  "/settings",
  "/reviews",
  "/admin",
];

// `/achievements/<id>` is intentionally absent: approved, public achievements are
// readable by signed-out visitors, and the page itself 404s for anything else.
// The list and submission form still require a session.
const APP_EXACT = ["/achievements", "/achievements/new"];

function isAppPath(pathname: string): boolean {
  if (APP_EXACT.includes(pathname)) return true;
  return APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function redirectToLogin(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export async function proxy(request: NextRequest) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  const { pathname } = request.nextUrl;
  const isNavigation = request.method === "GET" || request.method === "HEAD";
  const wantsAppPage = isNavigation && isAppPath(pathname);

  // Zero-config local backend: opaque, database-backed session cookies.
  if (!url || !anonKey) {
    if (wantsAppPage && !request.cookies.get("avatar_session")?.value) return redirectToLogin(request);
    return NextResponse.next();
  }

  if (wantsAppPage && !request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"))) {
    return redirectToLogin(request);
  }

  let response = NextResponse.next({ request });
  try {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });
    // Touching auth.getUser() refreshes the token if needed.
    await supabase.auth.getUser();
  } catch (error) {
    console.error("[ascend:proxy] session refresh failed", error instanceof Error ? error.message : error);
  }
  return response;
}

export const config = {
  matcher: [
    // Skip static assets, image optimisation and the evidence file endpoint.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/evidence/file|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
