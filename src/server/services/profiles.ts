import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR,
  MAX_BIO_LENGTH,
  RESERVED_USERNAMES,
  USERNAME_REGEX,
} from "@/lib/constants";
import { isStorableAvatarValue, parseAvatar, type AvatarConfig } from "@/lib/avatar";
import { mirrorAvatarRecord, resolveAvatarToken } from "../avatars";
import type { onboardingSchema, profileUpdateSchema, settingsUpdateSchema } from "@/lib/validation";
import type {
  AchievementWithRelations,
  Category,
  Profile,
  ProfileSettings,
  SessionUser,
  Skill,
  UserSkill,
} from "@/lib/types";
import { authMode } from "../env";
import { getDb } from "../db";
import type { SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";
import { ApiError } from "../errors";
import { mapProfile, mapSettings } from "../mappers";
import { sha256Hex, verifyPassword } from "../crypto";
import { getEvidenceStorage } from "../storage";
import { logAudit } from "./audit";
import { listAchievementsByUser } from "./achievements";
import { getThresholds } from "./levels";

export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;

const USERNAME_TAKEN_MESSAGE = "That username is already taken. Try another.";

export async function isUsernameAvailable(username: string, exceptUserId?: string): Promise<boolean> {
  const clean = username.trim().toLowerCase();
  if (!USERNAME_REGEX.test(clean) || RESERVED_USERNAMES.has(clean)) return false;
  const db = await getDb();
  const row = await db.get<{ id: string }>("SELECT id FROM profiles WHERE username = ?", [clean]);
  return !row || row.id === exceptUserId;
}

export async function getProfileById(id: string, tx?: SqlExecutor): Promise<Profile | null> {
  const exec = tx ?? (await getDb());
  const row = await exec.get("SELECT * FROM profiles WHERE id = ?", [id]);
  return row ? mapProfile(row) : null;
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const db = await getDb();
  const row = await db.get("SELECT * FROM profiles WHERE username = ?", [username.trim().toLowerCase()]);
  return row ? mapProfile(row) : null;
}

export async function getSettings(profileId: string, tx?: SqlExecutor): Promise<ProfileSettings> {
  const exec = tx ?? (await getDb());
  const row = await exec.get("SELECT * FROM profile_settings WHERE profile_id = ?", [profileId]);
  if (!row) {
    return {
      profileId,
      profileVisibility: "public",
      discoverable: true,
      showCountry: true,
      showRegion: true,
      showSkills: true,
      showFollowers: true,
      allowComments: true,
      allowReactions: true,
      allowFollows: true,
      notifyFollows: true,
      notifyReactions: true,
      notifyComments: true,
      notifyReviews: true,
    };
  }
  return mapSettings(row);
}

export async function completeOnboarding(user: SessionUser, input: OnboardingInput): Promise<Profile> {
  const username = input.username.trim().toLowerCase();
  if (!USERNAME_REGEX.test(username) || RESERVED_USERNAMES.has(username)) {
    throw new ApiError(422, "INVALID_USERNAME", "Username must be 3–20 characters using lowercase letters, numbers or underscores.", {
      username: ["Choose a valid username."],
    });
  }
  const db = await getDb();

  return db.transaction(async (tx) => {
    const taken = await tx.get<{ id: string }>("SELECT id FROM profiles WHERE username = ?", [username]);
    if (taken && taken.id !== user.id) {
      throw new ApiError(409, "USERNAME_TAKEN", USERNAME_TAKEN_MESSAGE, { username: [USERNAME_TAKEN_MESSAGE] });
    }

    // Validate skills exist and are active.
    const uniqueSkillIds = [...new Set(input.skillIds)].slice(0, 10);
    const validSkills: string[] = [];
    for (const skillId of uniqueSkillIds) {
      const skill = await tx.get<{ id: string }>("SELECT id FROM skills WHERE id = ? AND active = 1", [skillId]);
      if (skill) validSkills.push(skillId);
    }

    // Resolve the avatar chosen in the wizard: illustrated looks must be unlocked
    // for this member, photos must belong to them. Without a choice, keep whatever
    // avatar they already saved (e.g. from the avatar studio) or the default.
    let avatarToken: string = isStorableAvatarValue(user.avatarUrl) ? user.avatarUrl : DEFAULT_AVATAR;
    let artConfig: AvatarConfig | undefined;
    if (input.avatarUrl !== undefined) {
      const resolved = await resolveAvatarToken(tx, user, input.avatarUrl);
      avatarToken = resolved.token;
      artConfig = resolved.artConfig;
    } else {
      const parsed = parseAvatar(avatarToken);
      if (parsed.kind === "art") artConfig = parsed.config;
    }
    const now = nowIso();
    await tx.run(
      `UPDATE profiles
       SET username = ?, display_name = ?, bio = ?, country_code = ?, region = ?, avatar_url = ?,
           interests = ?, onboarding_completed = 1, updated_at = ?
       WHERE id = ?`,
      [
        username,
        input.displayName.trim(),
        input.bio.trim().slice(0, MAX_BIO_LENGTH),
        input.countryCode ? input.countryCode.toUpperCase() : null,
        input.region.trim() || null,
        avatarToken,
        JSON.stringify([...new Set(input.interests)].slice(0, 8)),
        now,
        user.id,
      ],
    );
    await mirrorAvatarRecord(tx, user.id, avatarToken, artConfig, now);
    for (const skillId of validSkills) {
      const exists = await tx.get("SELECT 1 AS x FROM user_skills WHERE user_id = ? AND skill_id = ?", [user.id, skillId]);
      if (!exists) {
        await tx.run(
          "INSERT INTO user_skills (user_id, skill_id, xp, level, created_at, updated_at) VALUES (?, ?, 0, 1, ?, ?)",
          [user.id, skillId, now, now],
        );
      }
    }
    await logAudit(tx, {
      actor: { id: user.id, username, role: user.role },
      action: "profile.onboarding_completed",
      targetType: "profile",
      targetId: user.id,
      metadata: { username, skills: validSkills.length },
    });
    const row = await tx.get("SELECT * FROM profiles WHERE id = ?", [user.id]);
    return mapProfile(row!);
  });
}

export async function updateProfile(user: SessionUser, input: ProfileUpdateInput): Promise<Profile> {
  const db = await getDb();
  const now = nowIso();
  return db.transaction(async (tx) => {
    // Validate avatar changes (unlock rules, photo ownership) inside the same transaction.
    const resolved = await resolveAvatarToken(tx, user, input.avatarUrl);
    await tx.run(
      `UPDATE profiles SET display_name = ?, bio = ?, country_code = ?, region = ?, avatar_url = ?, updated_at = ? WHERE id = ?`,
      [
        input.displayName.trim(),
        input.bio.trim().slice(0, MAX_BIO_LENGTH),
        input.countryCode ? input.countryCode.toUpperCase() : null,
        input.region.trim() || null,
        resolved.token,
        now,
        user.id,
      ],
    );
    await mirrorAvatarRecord(tx, user.id, resolved.token, resolved.artConfig, now);
    const row = await tx.get("SELECT * FROM profiles WHERE id = ?", [user.id]);
    if (!row) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profile not found.");
    return mapProfile(row);
  });
}

export async function updateSettings(user: SessionUser, input: SettingsUpdateInput): Promise<ProfileSettings> {
  const db = await getDb();
  const now = nowIso();
  const bool = (v: boolean) => (v ? 1 : 0);
  await db.run(
    `INSERT INTO profile_settings (profile_id, profile_visibility, discoverable, show_country, show_region, show_skills, show_followers,
        allow_comments, allow_reactions, allow_follows, notify_follows, notify_reactions, notify_comments, notify_reviews, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(profile_id) DO UPDATE SET
       profile_visibility = excluded.profile_visibility, discoverable = excluded.discoverable,
       show_country = excluded.show_country, show_region = excluded.show_region, show_skills = excluded.show_skills,
       show_followers = excluded.show_followers, allow_comments = excluded.allow_comments, allow_reactions = excluded.allow_reactions,
       allow_follows = excluded.allow_follows, notify_follows = excluded.notify_follows, notify_reactions = excluded.notify_reactions,
       notify_comments = excluded.notify_comments, notify_reviews = excluded.notify_reviews, updated_at = excluded.updated_at`,
    [
      user.id,
      input.profileVisibility,
      bool(input.discoverable),
      bool(input.showCountry),
      bool(input.showRegion),
      bool(input.showSkills),
      bool(input.showFollowers),
      bool(input.allowComments),
      bool(input.allowReactions),
      bool(input.allowFollows),
      bool(input.notifyFollows),
      bool(input.notifyReactions),
      bool(input.notifyComments),
      bool(input.notifyReviews),
      now,
    ],
  );
  return getSettings(user.id);
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

export async function listSkills(includeInactive = false): Promise<Skill[]> {
  const db = await getDb();
  const rows = await db.all(`SELECT * FROM skills ${includeInactive ? "" : "WHERE active = 1"} ORDER BY sort_order ASC, name ASC`);
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description ?? ""),
    icon: String(r.icon ?? "sparkles"),
    color: String(r.color ?? "#a78bfa"),
    branch: String(r.branch ?? "general"),
    sortOrder: Number(r.sort_order ?? 0),
    active: Number(r.active ?? 0) === 1,
  }));
}

export async function getUserSkills(userId: string): Promise<UserSkill[]> {
  const db = await getDb();
  const rows = await db.all(
    `SELECT s.*, us.xp AS user_xp, us.level AS user_level
     FROM user_skills us JOIN skills s ON s.id = us.skill_id
     WHERE us.user_id = ? ORDER BY s.branch ASC, s.sort_order ASC`,
    [userId],
  );
  return rows.map((r) => ({
    skillId: String(r.id),
    xp: Number(r.user_xp ?? 0),
    level: Number(r.user_level ?? 1),
    skill: {
      id: String(r.id),
      name: String(r.name),
      description: String(r.description ?? ""),
      icon: String(r.icon ?? "sparkles"),
      color: String(r.color ?? "#a78bfa"),
      branch: String(r.branch ?? "general"),
      sortOrder: Number(r.sort_order ?? 0),
      active: Number(r.active ?? 0) === 1,
    },
  }));
}

// ---------------------------------------------------------------------------
// Public profile view
// ---------------------------------------------------------------------------

export interface PublicProfileView {
  profile: Profile;
  settings: Pick<
    ProfileSettings,
    "profileVisibility" | "showCountry" | "showRegion" | "showSkills" | "showFollowers" | "allowFollows"
  >;
  canViewContent: boolean;
  isSelf: boolean;
  isStaffViewer: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  isBlockedByViewer: boolean;
  hasBlockedViewer: boolean;
  followersCount: number;
  followingCount: number;
  rank: { global: number | null; country: number | null; total: number | null; totalGlobal: number | null };
  levelProgressInfo: { thresholdsLoaded: boolean };
  skills: UserSkill[];
  categoryXp: { category: Category; xp: number; achievements: number }[];
  achievements: AchievementWithRelations[];
  isProjectCount: number;
  approvedCount: number;
  joinedAt: string;
}

async function hasBlockBetween(tx: SqlExecutor, a: string, b: string, direction: "a_blocks_b" | "b_blocks_a"): Promise<boolean> {
  const row =
    direction === "a_blocks_b"
      ? await tx.get("SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?", [a, b])
      : await tx.get("SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?", [b, a]);
  return Boolean(row);
}

export async function getPublicProfile(username: string, viewer: SessionUser | null): Promise<PublicProfileView | null> {
  const db = await getDb();
  const row = await db.get("SELECT * FROM profiles WHERE username = ?", [username.trim().toLowerCase()]);
  if (!row) return null;
  const profile = mapProfile(row);
  const settings = await getSettings(profile.id);

  const isSelf = viewer?.id === profile.id;
  const isStaffViewer = Boolean(viewer && (viewer.role === "admin" || viewer.role === "moderator" || viewer.role === "reviewer"));

  let isFollowing = false;
  let followsYou = false;
  let isBlockedByViewer = false;
  let hasBlockedViewer = false;
  if (viewer && !isSelf) {
    isFollowing = Boolean(
      await db.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [viewer.id, profile.id]),
    );
    followsYou = Boolean(
      await db.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [profile.id, viewer.id]),
    );
    isBlockedByViewer = await hasBlockBetween(db, viewer.id, profile.id, "a_blocks_b");
    hasBlockedViewer = await hasBlockBetween(db, viewer.id, profile.id, "b_blocks_a");
  }

  const followersCountRow = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE following_id = ?", [
    profile.id,
  ]);
  const followingCountRow = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE follower_id = ?", [
    profile.id,
  ]);

  let canViewContent = true;
  if (!isSelf && !isStaffViewer) {
    if (isBlockedByViewer || hasBlockedViewer) canViewContent = false;
    else if (settings.profileVisibility === "private") canViewContent = false;
    else if (settings.profileVisibility === "followers" && !isFollowing) canViewContent = false;
    if (profile.isSuspended) canViewContent = false;
  }

  // Rank (global verified, country verified, global total)
  const rank = { global: null as number | null, country: null as number | null, total: null as number | null, totalGlobal: null as number | null };
  if (canViewContent) {
    const g = await db.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles WHERE is_public = 1 AND is_suspended = 0 AND verified_xp > ?",
      [profile.verifiedXp],
    );
    rank.global = profile.verifiedXp > 0 ? Number(g?.c ?? 0) + 1 : null;
    const t = await db.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles WHERE is_public = 1 AND is_suspended = 0 AND total_xp > ?",
      [profile.totalXp],
    );
    rank.totalGlobal = profile.totalXp > 0 ? Number(t?.c ?? 0) + 1 : null;
    if (profile.countryCode) {
      const c = await db.get<{ c: number }>(
        "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles WHERE is_public = 1 AND is_suspended = 0 AND country_code = ? AND verified_xp > ?",
        [profile.countryCode, profile.verifiedXp],
      );
      rank.country = profile.verifiedXp > 0 ? Number(c?.c ?? 0) + 1 : null;
    }
  }

  const skills = canViewContent && settings.showSkills ? await getUserSkills(profile.id) : [];
  const achievements = canViewContent
    ? await listAchievementsByUser(profile.id, viewer?.id ?? null, { publicOnly: !isSelf && !isStaffViewer })
    : [];

  const catRows = await db.all<{ category_id: string; xp: number; c: number }>(
    `SELECT a.category_id AS category_id, CAST(COALESCE(SUM(l.amount), 0) AS INTEGER) AS xp, CAST(COUNT(DISTINCT a.id) AS INTEGER) AS c
     FROM achievements a
     LEFT JOIN xp_ledger l ON l.source_id = a.id AND l.kind = 'achievement' AND l.verified = 1
     WHERE a.user_id = ? AND a.status = 'approved' ${!isSelf && !isStaffViewer ? "AND a.is_public = 1" : ""}
     GROUP BY a.category_id`,
    [profile.id],
  );
  const categoryRows = await db.all("SELECT * FROM categories ORDER BY sort_order ASC");
  const catById = new Map(categoryRows.map((c) => [String(c.id), c]));
  const categoryXp = catRows
    .map((r) => {
      const c = catById.get(String(r.category_id));
      if (!c) return null;
      return {
        category: {
          id: String(c.id),
          name: String(c.name),
          description: String(c.description ?? ""),
          icon: String(c.icon ?? "sparkles"),
          color: String(c.color ?? "#8b5cf6"),
          sortOrder: Number(c.sort_order ?? 0),
          active: Number(c.active ?? 0) === 1,
        } satisfies Category,
        xp: Number(r.xp ?? 0),
        achievements: Number(r.c ?? 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.xp - a.xp);

  return {
    profile,
    settings: {
      profileVisibility: settings.profileVisibility,
      showCountry: settings.showCountry,
      showRegion: settings.showRegion,
      showSkills: settings.showSkills,
      showFollowers: settings.showFollowers,
      allowFollows: settings.allowFollows,
    },
    canViewContent,
    isSelf,
    isStaffViewer,
    isFollowing,
    followsYou,
    isBlockedByViewer,
    hasBlockedViewer,
    followersCount: Number(followersCountRow?.c ?? 0),
    followingCount: Number(followingCountRow?.c ?? 0),
    rank,
    levelProgressInfo: { thresholdsLoaded: true },
    skills,
    categoryXp,
    achievements,
    isProjectCount: achievements.filter((a) => a.isProject).length,
    approvedCount: achievements.filter((a) => a.status === "approved").length,
    joinedAt: profile.createdAt,
  };
}

/** Rich summary used in lists (followers, discover, compare, admin). */
export interface ProfileSummary {
  profile: Profile;
  followersCount: number;
  followingCount: number;
  approvedAchievements: number;
  skills: { id: string; name: string; color: string; branch: string; level: number; xp: number }[];
  isFollowing?: boolean;
  isFollowedBy?: boolean;
  categoryTop?: { categoryId: string; name: string; color: string; xp: number }[];
}

export async function summarizeProfiles(profiles: Profile[], viewerId?: string | null): Promise<ProfileSummary[]> {
  const db = await getDb();
  const out: ProfileSummary[] = [];
  for (const profile of profiles) {
    const followers = await db.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE following_id = ?",
      [profile.id],
    );
    const following = await db.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM follows WHERE follower_id = ?",
      [profile.id],
    );
    const approved = await db.get<{ c: number }>(
      "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE user_id = ? AND status = 'approved'",
      [profile.id],
    );
    const skillRows = await db.all(
      `SELECT s.id, s.name, s.color, s.branch, us.level, us.xp FROM user_skills us JOIN skills s ON s.id = us.skill_id
       WHERE us.user_id = ? ORDER BY us.xp DESC, s.sort_order ASC LIMIT 6`,
      [profile.id],
    );
    const summary: ProfileSummary = {
      profile,
      followersCount: Number(followers?.c ?? 0),
      followingCount: Number(following?.c ?? 0),
      approvedAchievements: Number(approved?.c ?? 0),
      skills: skillRows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        color: String(r.color ?? "#a78bfa"),
        branch: String(r.branch ?? "general"),
        level: Number(r.level ?? 1),
        xp: Number(r.xp ?? 0),
      })),
    };
    if (viewerId && viewerId !== profile.id) {
      summary.isFollowing = Boolean(
        await db.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [viewerId, profile.id]),
      );
      summary.isFollowedBy = Boolean(
        await db.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [profile.id, viewerId]),
      );
    }
    out.push(summary);
  }
  return out;
}

/** Raw ledger lines used for the "skill tree" XP attribution table. */
export async function getCategoryBreakdown(userId: string): Promise<{ category: Category; xp: number; count: number }[]> {
  const db = await getDb();
  const rows = await db.all<{ id: string; name: string; description: string; icon: string; color: string; sort_order: number; active: number; xp: number; c: number }>(
    `SELECT c.id, c.name, c.description, c.icon, c.color, c.sort_order, c.active,
            CAST(COALESCE(SUM(CASE WHEN a.status = 'approved' AND a.is_public = 1 THEN l.amount ELSE 0 END), 0) AS INTEGER) AS xp,
            CAST(COALESCE(SUM(CASE WHEN a.status = 'approved' AND a.is_public = 1 THEN 1 ELSE 0 END), 0) AS INTEGER) AS c
     FROM categories c
     LEFT JOIN achievements a ON a.category_id = c.id AND a.user_id = ?
     LEFT JOIN xp_ledger l ON l.source_id = a.id AND l.kind = 'achievement' AND l.verified = 1
     WHERE c.active = 1
     GROUP BY c.id, c.name, c.description, c.icon, c.color, c.sort_order, c.active
     ORDER BY xp DESC, c.sort_order ASC`,
    [userId],
  );
  return rows.map((r) => ({
    category: {
      id: String(r.id),
      name: String(r.name),
      description: String(r.description ?? ""),
      icon: String(r.icon ?? "sparkles"),
      color: String(r.color ?? "#8b5cf6"),
      sortOrder: Number(r.sort_order ?? 0),
      active: Number(r.active ?? 0) === 1,
    },
    xp: Number(r.xp ?? 0),
    count: Number(r.c ?? 0),
  }));
}

// ---------------------------------------------------------------------------
// Account export & deletion
// ---------------------------------------------------------------------------

export async function exportAccountData(user: SessionUser): Promise<Record<string, unknown>> {
  const db = await getDb();
  const profile = await getProfileById(user.id);
  const settings = await getSettings(user.id);
  const achievements = await db.all("SELECT * FROM achievements WHERE user_id = ? ORDER BY submitted_at DESC", [user.id]);
  const achievementIds = achievements.map((a) => String(a.id));
  const evidence: Record<string, unknown>[] = [];
  const reviews: Record<string, unknown>[] = [];
  const links: Record<string, unknown>[] = [];
  for (const id of achievementIds) {
    const ev = await db.all(
      "SELECT id, achievement_id, kind, label, file_name, mime_type, size_bytes, link_url, created_at FROM achievement_evidence WHERE achievement_id = ?",
      [id],
    );
    evidence.push(...ev);
    const rv = await db.all(
      "SELECT id, achievement_id, reviewer_type, action, scores, weighted_score, recommendation, notes, created_at FROM achievement_reviews WHERE achievement_id = ?",
      [id],
    );
    reviews.push(...rv);
    const sk = await db.all("SELECT skill_id FROM achievement_skills WHERE achievement_id = ?", [id]);
    links.push(...sk.map((r) => ({ achievementId: id, skillId: r.skill_id })));
  }
  const ledger = await db.all("SELECT * FROM xp_ledger WHERE user_id = ? ORDER BY created_at ASC", [user.id]);
  const userSkills = await db.all("SELECT * FROM user_skills WHERE user_id = ?", [user.id]);
  const followsOut = await db.all("SELECT following_id, created_at FROM follows WHERE follower_id = ?", [user.id]);
  const followsIn = await db.all("SELECT follower_id, created_at FROM follows WHERE following_id = ?", [user.id]);
  const reactions = await db.all("SELECT achievement_id, type, created_at FROM reactions WHERE user_id = ?", [user.id]);
  const comments = await db.all("SELECT achievement_id, body, status, created_at FROM comments WHERE user_id = ?", [user.id]);
  const missions = await db.all("SELECT * FROM user_missions WHERE user_id = ?", [user.id]);
  const notifications = await db.all("SELECT type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ?", [user.id]);
  const claims = await db.all("SELECT * FROM public_figure_claims WHERE user_id = ?", [user.id]);
  const avatar = await db.get(
    "SELECT mode, config, frame, effect, photo_mime, photo_updated_at, created_at, updated_at FROM user_avatars WHERE user_id = ?",
    [user.id],
  );
  const thresholds = await getThresholds(db);

  return {
    exportedAt: nowIso(),
    notice:
      "This export contains your personal data stored by AVATAR. Evidence file contents and your uploaded avatar photo are not embedded; private files can be downloaded individually from your achievement pages while your account is active.",
    account: { id: user.id, email: user.email, createdAt: profile?.createdAt },
    profile: profile ? { ...profile, thresholds } : null,
    avatar: avatar ?? null,
    settings,
    achievements,
    achievementSkills: links,
    evidence,
    reviews,
    xpLedger: ledger,
    userSkills,
    missions,
    follows: { following: followsOut, followers: followsIn },
    reactions,
    comments,
    notifications,
    publicFigureClaims: claims,
  };
}

export async function deleteAccount(user: SessionUser, password: string): Promise<void> {
  const db = await getDb();
  if (authMode() === "local") {
    const row = await db.get<{ password_hash: string }>("SELECT password_hash FROM local_users WHERE id = ?", [user.id]);
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new ApiError(400, "WRONG_PASSWORD", "Your password is incorrect. Account deletion was cancelled.", {
        password: ["Incorrect password."],
      });
    }
  }

  await db.transaction(async (tx) => {
    const now = nowIso();
    await logAudit(tx, {
      actor: { id: user.id, username: user.username, role: user.role },
      action: "account.delete",
      targetType: "profile",
      targetId: user.id,
      metadata: { username: user.username, email: user.email },
      at: now,
    });
    // Remove mission ledger sources and personal rows; profile cascade handles the rest.
    await tx.run("DELETE FROM user_missions WHERE user_id = ?", [user.id]);
    // Allow the append-only ledger to remove this member's rows for this transaction only.
    await tx.run("INSERT INTO ledger_delete_guard (id) VALUES (1)");
    await tx.run("DELETE FROM xp_ledger WHERE user_id = ?", [user.id]);
    await tx.run("DELETE FROM ledger_delete_guard");
    if (authMode() === "local") {
      await tx.run("DELETE FROM local_users WHERE id = ?", [user.id]);
    }
    await tx.run("DELETE FROM profiles WHERE id = ?", [user.id]);
  });

  // Remove private evidence files and avatar photos (best effort — DB rows are already gone).
  try {
    const storage = getEvidenceStorage();
    await storage.deletePrefix(`evidence/${user.id}`);
    await storage.deletePrefix(`avatars/${user.id}`);
  } catch (error) {
    console.error("[ascend:account] evidence cleanup failed", error instanceof Error ? error.message : error);
  }

  if (authMode() === "supabase") {
    try {
      const { getSupabaseAdminClient } = await import("../storage");
      const admin = getSupabaseAdminClient();
      if (admin) {
        const { error } = await admin.auth.admin.deleteUser(user.id);
        if (error) console.error("[ascend:account] auth user deletion failed", error.message);
      }
    } catch (error) {
      console.error("[ascend:account] auth user deletion failed", error instanceof Error ? error.message : error);
    }
  }
}

/** Deterministic fingerprint for duplicate-achievement prevention. */
export function achievementFingerprint(title: string, categoryId: string): string {
  const normalized = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return sha256Hex(`${normalized}|${categoryId}`);
}

export { AVATAR_PRESETS, randomUUID };

