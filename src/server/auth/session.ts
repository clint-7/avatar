import { randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Profile, SessionUser, UserRole } from "@/lib/types";
import { MODERATOR_ROLES, REVIEWER_ROLES, STAFF_ROLES } from "@/lib/constants";
import { sha256Hex, randomToken } from "../crypto";
import { getDb } from "../db";
import { nowIso, toBool } from "../db/types";
import { authMode, supabaseAnonKey, supabaseUrl } from "../env";
import { ApiError } from "../errors";
import { mapProfile } from "../mappers";

export const SESSION_COOKIE = "avatar_session";
const SESSION_TTL_DAYS = 30;

// ---------------------------------------------------------------------------
// Supabase server client (used only when Supabase Auth is configured)
// ---------------------------------------------------------------------------

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component render — safe to ignore; proxy/route handlers refresh sessions.
        }
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Profile bootstrap for Supabase Auth users
// ---------------------------------------------------------------------------

export async function ensureProfileForAuthUser(userId: string, email: string, displayName?: string): Promise<Profile | null> {
  const db = await getDb();
  const existing = await db.get("SELECT * FROM profiles WHERE id = ?", [userId]);
  if (existing) return mapProfile(existing);

  const now = nowIso();
  const username = `user_${userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toLowerCase() || randomUUID().slice(0, 8)}`;
  const name = displayName?.trim() || email.split("@")[0]?.slice(0, 40) || "New Member";
  try {
    await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO profiles (id, username, display_name, avatar_url, role, onboarding_completed, interests, created_at, updated_at)
         VALUES (?, ?, ?, 'preset:violet', 'user', 0, '[]', ?, ?)`,
        [userId, username, name, now, now],
      );
      await tx.run("INSERT INTO profile_settings (profile_id, updated_at) VALUES (?, ?)", [userId, now]);
    });
  } catch (error) {
    const again = await db.get("SELECT * FROM profiles WHERE id = ?", [userId]);
    if (again) return mapProfile(again);
    console.error("[ascend:auth] failed to bootstrap profile", error instanceof Error ? error.message : error);
    return null;
  }
  const row = await db.get("SELECT * FROM profiles WHERE id = ?", [userId]);
  return row ? mapProfile(row) : null;
}

// ---------------------------------------------------------------------------
// Local cookie sessions
// ---------------------------------------------------------------------------

export function cookieIsSecure(): boolean {
  if (process.env.COOKIE_INSECURE === "1") return false;
  if (process.env.NODE_ENV !== "production") return false;
  return !(process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("http://");
}

export async function issueLocalSession(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<{ token: string; expiresAt: string }> {
  const db = await getDb();
  const token = randomToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86_400_000).toISOString();
  await db.run(
    `INSERT INTO local_sessions (token_hash, user_id, expires_at, created_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      sha256Hex(token),
      userId,
      expiresAt,
      now.toISOString(),
      meta.ip ?? null,
      meta.userAgent ? meta.userAgent.slice(0, 300) : null,
    ],
  );
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieIsSecure(),
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieIsSecure(),
    path: "/",
    maxAge: 0,
  });
}

// ---------------------------------------------------------------------------
// Session resolution
// ---------------------------------------------------------------------------

async function getLocalSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const row = await db.get(
    `SELECT s.expires_at AS session_expires_at, u.email AS account_email, p.*
     FROM local_sessions s
     JOIN local_users u ON u.id = s.user_id
     JOIN profiles p ON p.id = s.user_id
     WHERE s.token_hash = ?`,
    [sha256Hex(token)],
  );
  if (!row) return null;
  if (new Date(String(row.session_expires_at)).getTime() <= Date.now()) {
    await db.run("DELETE FROM local_sessions WHERE token_hash = ?", [sha256Hex(token)]);
    return null;
  }
  return { ...mapProfile(row), email: String(row.account_email ?? "") };
}

async function getSupabaseSessionUser(): Promise<SessionUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.display_name === "string" && meta.display_name) ||
    (typeof meta.full_name === "string" && meta.full_name) ||
    undefined;
  const profile = await ensureProfileForAuthUser(data.user.id, data.user.email ?? "", displayName);
  if (!profile) return null;
  return { ...profile, email: data.user.email ?? "" };
}

/** Resolve the signed-in member for the current request (cached per request). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  try {
    if (authMode() === "supabase") return await getSupabaseSessionUser();
    return await getLocalSessionUser();
  } catch (error) {
    // Next.js signals dynamic rendering by throwing a special error while it probes
    // routes for static generation. Let it propagate so pages are marked dynamic
    // instead of being logged (and rendered) as failed session lookups.
    const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest) : "";
    if (digest.startsWith("DYNAMIC_SERVER_USAGE") || (error instanceof Error && /Dynamic server usage|couldn't be rendered statically/i.test(error.message))) {
      throw error;
    }
    console.error("[ascend:auth] session lookup failed", error instanceof Error ? error.message : error);
    return null;
  }
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  if (user.isSuspended) throw new ApiError(403, "ACCOUNT_SUSPENDED", "Your account has been suspended.");
  return user;
}

export function hasAnyRole(user: Pick<Profile, "role"> | null | undefined, roles: readonly UserRole[]): boolean {
  return Boolean(user && roles.includes(user.role));
}

export async function requireRole(roles: readonly UserRole[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action.");
  }
  return user;
}

export function isStaff(user: Pick<Profile, "role"> | null | undefined): boolean {
  return hasAnyRole(user, STAFF_ROLES);
}

export function canReview(user: Pick<Profile, "role"> | null | undefined): boolean {
  return hasAnyRole(user, REVIEWER_ROLES);
}

export function canModerate(user: Pick<Profile, "role"> | null | undefined): boolean {
  return hasAnyRole(user, MODERATOR_ROLES);
}

/** Expire stale unverified local accounts helper: whether a cookie/session value looks present (proxy only). */
export function hasAnyAuthCookie(cookieNames: string[]): boolean {
  return cookieNames.some((n) => n === SESSION_COOKIE || (n.startsWith("sb-") && n.includes("-auth-token")));
}

export function toSafeProfileRow(row: Record<string, unknown>): Profile {
  return mapProfile(row);
}

export { toBool };
