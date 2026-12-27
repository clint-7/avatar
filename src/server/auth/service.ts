import { randomUUID } from "node:crypto";
import { getDb } from "../db";
import { nowIso, toBool } from "../db/types";
import { ApiError } from "../errors";
import { logAudit } from "../services/audit";
import { hashPassword, randomToken, sha256Hex, verifyPassword } from "../crypto";
import { sendEmail } from "../email";
import { authMode } from "../env";
import {
  clearSessionCookie,
  createSupabaseServerClient,
  ensureProfileForAuthUser,
  issueLocalSession,
  setSessionCookie,
  SESSION_COOKIE,
} from "./session";
import { cookies } from "next/headers";

export interface RequestMeta {
  ip?: string | null;
  userAgent?: string | null;
  origin?: string | null;
}

const SESSION_TTL_MS = 30 * 86_400_000;
const RESET_TTL_MS = 30 * 60_000;

function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique|duplicate/i.test(message);
}

function originOf(meta: RequestMeta): string {
  return (meta.origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export async function registerUser(
  input: { email: string; password: string; displayName: string },
  meta: RequestMeta,
): Promise<{ needsEmailConfirmation: boolean }> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { display_name: input.displayName },
        emailRedirectTo: `${originOf(meta)}/auth/callback?next=/onboarding`,
      },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) {
        throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists. Try signing in.");
      }
      throw new ApiError(400, "SIGNUP_FAILED", error.message || "Could not create your account.");
    }
    if (data.user && data.session) {
      await ensureProfileForAuthUser(data.user.id, input.email, input.displayName);
    }
    return { needsEmailConfirmation: !data.session };
  }

  const db = await getDb();
  const existing = await db.get<{ id: string }>("SELECT id FROM local_users WHERE email = ?", [input.email]);
  if (existing) {
    throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists. Try signing in.");
  }

  const userId = randomUUID();
  const username = `user_${userId.replace(/-/g, "").slice(0, 8)}`;
  const now = nowIso();
  const passwordHash = hashPassword(input.password);
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  try {
    await db.transaction(async (tx) => {
      await tx.run("INSERT INTO local_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)", [
        userId,
        input.email,
        passwordHash,
        now,
      ]);
      await tx.run(
        `INSERT INTO profiles (id, username, display_name, avatar_url, role, onboarding_completed, interests, created_at, updated_at)
         VALUES (?, ?, ?, 'preset:violet', 'user', 0, '[]', ?, ?)`,
        [userId, username, input.displayName, now, now],
      );
      await tx.run("INSERT INTO profile_settings (profile_id, updated_at) VALUES (?, ?)", [userId, now]);
      await tx.run(
        "INSERT INTO local_sessions (token_hash, user_id, expires_at, created_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)",
        [sha256Hex(token), userId, expiresAt, now, meta.ip ?? null, meta.userAgent?.slice(0, 300) ?? null],
      );
      await logAudit(tx, {
        action: "auth.register",
        targetType: "profile",
        targetId: userId,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists. Try signing in.");
    }
    throw error;
  }

  await setSessionCookie(token, expiresAt);
  return { needsEmailConfirmation: false };
}

export async function loginUser(
  input: { email: string; password: string },
  meta: RequestMeta,
): Promise<void> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: input.email, password: input.password });
    if (error || !data.user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Incorrect email or password.");
    }
    const profile = await ensureProfileForAuthUser(
      data.user.id,
      data.user.email ?? input.email,
      typeof data.user.user_metadata?.display_name === "string" ? data.user.user_metadata.display_name : undefined,
    );
    if (profile?.isSuspended) {
      await supabase.auth.signOut();
      throw new ApiError(403, "ACCOUNT_SUSPENDED", "Your account has been suspended. Contact support.");
    }
    return;
  }

  const db = await getDb();
  const row = await db.get<Record<string, unknown>>(
    `SELECT u.id, u.email, u.password_hash, p.is_suspended, p.username
     FROM local_users u JOIN profiles p ON p.id = u.id WHERE u.email = ?`,
    [input.email],
  );
  const ok = row ? verifyPassword(input.password, String(row.password_hash)) : false;
  if (!row || !ok) {
    if (row) {
      await logAudit(db, {
        action: "auth.login_failed",
        targetType: "profile",
        targetId: String(row.id),
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    }
    throw new ApiError(401, "INVALID_CREDENTIALS", "Incorrect email or password.");
  }
  if (toBool(row.is_suspended)) {
    throw new ApiError(403, "ACCOUNT_SUSPENDED", "Your account has been suspended. Contact support.");
  }

  const session = await issueLocalSession(String(row.id), meta);
  await setSessionCookie(session.token, session.expiresAt);
  await logAudit(db, {
    actor: { id: String(row.id), username: String(row.username), role: "user" },
    action: "auth.login",
    targetType: "profile",
    targetId: String(row.id),
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
}

export async function logoutUser(): Promise<void> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
    return;
  }
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.run("DELETE FROM local_sessions WHERE token_hash = ?", [sha256Hex(token)]);
  }
  await clearSessionCookie();
}

export async function requestPasswordReset(email: string, meta: RequestMeta): Promise<{ devResetUrl?: string }> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${originOf(meta)}/auth/callback?next=/reset-password`,
    });
    return {};
  }

  const db = await getDb();
  const user = await db.get<{ id: string }>("SELECT id FROM local_users WHERE email = ?", [email]);
  if (!user) return {};

  const token = randomToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_TTL_MS).toISOString();
  await db.run("DELETE FROM password_resets WHERE user_id = ? AND (used_at IS NOT NULL OR expires_at < ?)", [
    user.id,
    now.toISOString(),
  ]);
  await db.run("INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", [
    sha256Hex(token),
    user.id,
    expiresAt,
    now.toISOString(),
  ]);

  const resetUrl = `${originOf(meta)}/reset-password?token=${encodeURIComponent(token)}`;
  const sent = await sendEmail({
    to: email,
    subject: "Reset your AVATAR password",
    html: `<p>Someone requested a password reset for your AVATAR account.</p><p><a href="${resetUrl}">Reset your password</a> — this link expires in 30 minutes.</p><p>If this wasn't you, you can ignore this email.</p>`,
  });

  if (!sent) {
    // Local development convenience: no email provider configured, so the link is returned to the requester.
    // Never do this over a real mail provider; configure Supabase Auth or RESEND_API_KEY in production.
    console.info(`[ascend:auth] password reset link for ${email}: ${resetUrl}`);
    return { devResetUrl: resetUrl };
  }
  return {};
}

export async function resetLocalPassword(token: string, newPassword: string): Promise<void> {
  if (authMode() === "supabase") {
    throw new ApiError(400, "USE_SUPABASE_RESET", "Password resets are handled by Supabase Auth in this deployment.");
  }
  const db = await getDb();
  const tokenHash = sha256Hex(token);
  await db.transaction(async (tx) => {
    const row = await tx.get<{ user_id: string; expires_at: string; used_at: string | null }>(
      "SELECT user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?",
      [tokenHash],
    );
    const now = nowIso();
    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      throw new ApiError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired. Request a new one.");
    }
    await tx.run("UPDATE local_users SET password_hash = ? WHERE id = ?", [hashPassword(newPassword), row.user_id]);
    await tx.run("UPDATE password_resets SET used_at = ? WHERE token_hash = ?", [now, tokenHash]);
    await tx.run("DELETE FROM local_sessions WHERE user_id = ?", [row.user_id]);
    await logAudit(tx, { action: "auth.password_reset", targetType: "profile", targetId: row.user_id, at: now });
  });
  await clearSessionCookie();
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error || !data.user) throw new ApiError(400, "PASSWORD_UPDATE_FAILED", error?.message ?? "Could not update password.");
    return;
  }
  const db = await getDb();
  const user = await db.get<{ password_hash: string }>("SELECT password_hash FROM local_users WHERE id = ?", [userId]);
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    throw new ApiError(400, "WRONG_PASSWORD", "Your current password is incorrect.");
  }
  await db.transaction(async (tx) => {
    await tx.run("UPDATE local_users SET password_hash = ? WHERE id = ?", [hashPassword(newPassword), userId]);
    await logAudit(tx, { action: "auth.password_changed", targetType: "profile", targetId: userId });
  });
}

export async function updateSupabasePassword(newPassword: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new ApiError(401, "UNAUTHENTICATED", "Open the reset link from your email again.");
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new ApiError(400, "PASSWORD_UPDATE_FAILED", error.message || "Could not update password.");
}
