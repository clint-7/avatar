import { randomUUID } from "node:crypto";
import { __resetDbForTests, getDb } from "@/server/db";
import { nowIso } from "@/server/db/types";
import { hashPassword } from "@/server/crypto";
import { mapProfile } from "@/server/mappers";
import type { SessionUser, UserRole } from "@/lib/types";

export const TEST_PASSWORD = "TestPass!2026";

/** Fresh in-memory database with reference content seeded and no demo data. */
export async function resetTestDb(): Promise<void> {
  await __resetDbForTests();
  await getDb();
}

let counter = 0;

/** Insert a local user + profile + settings row directly (bypasses cookies). */
export async function createTestUser(
  opts: {
    username?: string;
    role?: UserRole;
    email?: string;
    password?: string;
    onboarded?: boolean;
    countryCode?: string | null;
    region?: string | null;
    isPublic?: boolean;
  } = {},
): Promise<SessionUser> {
  const db = await getDb();
  counter += 1;
  const username = (opts.username ?? `tester_${counter}_${randomUUID().slice(0, 4)}`).toLowerCase();
  const id = randomUUID();
  const now = nowIso();
  const email = opts.email ?? `${username}@test.avatar`;
  const password = opts.password ?? TEST_PASSWORD;
  await db.run("INSERT INTO local_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)", [id, email, hashPassword(password), now]);
  await db.run(
    `INSERT INTO profiles (id, username, display_name, avatar_url, role, onboarding_completed, is_public, country_code, region, interests, created_at, updated_at)
     VALUES (?, ?, ?, 'preset:violet', ?, ?, ?, ?, ?, '[]', ?, ?)`,
    [
      id,
      username,
      username.replace(/_/g, " "),
      opts.role ?? "user",
      opts.onboarded === false ? 0 : 1,
      opts.isPublic === false ? 0 : 1,
      opts.countryCode === undefined ? "IN" : opts.countryCode,
      opts.region === undefined ? "Test Region" : opts.region,
      now,
      now,
    ],
  );
  await db.run("INSERT INTO profile_settings (profile_id, updated_at) VALUES (?, ?)", [id, now]);
  const row = await db.get("SELECT * FROM profiles WHERE id = ?", [id]);
  if (!row) throw new Error("failed to create test user");
  return { ...mapProfile(row), email };
}

/** First category + achievement type pair from the seeded reference content. */
export async function firstType(): Promise<{ categoryId: string; typeId: string; baseXp: number }> {
  const db = await getDb();
  const row = await db.get<{ category_id: string; id: string; base_xp: number }>(
    "SELECT category_id, id, base_xp FROM achievement_types WHERE active = 1 ORDER BY base_xp ASC LIMIT 1",
  );
  if (!row) throw new Error("no achievement types seeded");
  return { categoryId: row.category_id, typeId: row.id, baseXp: Number(row.base_xp) };
}

/** Minimal valid PDF bytes (magic header + padding so length >= 12). */
export function pdfBytes(extra = "AVATAR test evidence"): Uint8Array {
  return new TextEncoder().encode(`%PDF-1.4\n${extra}\n%%EOF\n`);
}

/** Minimal PNG bytes (8-byte signature + padding). */
export function pngBytes(): Uint8Array {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
}

export const FULL_SCORES = { difficulty: 80, impact: 80, consistency: 80, originality: 80, evidence_quality: 80 };
