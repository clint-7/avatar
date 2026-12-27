import { NextResponse } from "next/server";
import { createSupabaseServerClient, ensureProfileForAuthUser } from "@/server/auth/session";
import { authMode, appUrl } from "@/server/env";
import { safeNextPath } from "@/lib/utils";

/**
 * OAuth / email-link callback for Supabase Auth (Google sign-in, email
 * confirmation, password recovery). Exchanges the one-time code for a session
 * cookie and forwards the member to a safe in-app path.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"), "/dashboard");
  const origin = appUrl(url.origin);

  if (authMode() !== "supabase") {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      return NextResponse.redirect(new URL("/login?error=oauth", origin));
    }
    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const displayName =
      (typeof meta.display_name === "string" && meta.display_name) ||
      (typeof meta.full_name === "string" && meta.full_name) ||
      undefined;
    const profile = await ensureProfileForAuthUser(data.user.id, data.user.email ?? "", displayName);
    if (profile?.isSuspended) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login?error=suspended", origin));
    }
    const destination = profile && !profile.onboardingCompleted && next === "/dashboard" ? "/onboarding" : next;
    return NextResponse.redirect(new URL(destination, origin));
  } catch (error) {
    console.error("[ascend:auth] callback failed", error instanceof Error ? error.message : error);
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }
}
