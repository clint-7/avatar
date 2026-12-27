import { randomUUID } from "node:crypto";
import {
  AVATAR_MAX_BYTES,
  AVATAR_PRESETS,
  AVATAR_STORAGE_PREFIX,
  STAFF_ROLES,
} from "@/lib/constants";
import {
  DEFAULT_AVATAR_CONFIG,
  avatarTier,
  catalogWithLocks,
  encodeArtAvatar,
  encodePhotoAvatar,
  isAvatarConfig,
  isStorableAvatarValue,
  nextAvatarTier,
  parseAvatar,
  renderConfig,
  sanitizeConfig,
  upcomingUnlocks,
  validateConfigUnlocked,
  validateFrameEffectUnlocked,
  type AvatarConfig,
  type AvatarMode,
  type AvatarUnlockContext,
  type CatalogGroup,
  type UpcomingUnlock,
} from "@/lib/avatar";
import type { SessionUser } from "@/lib/types";
import { getDb } from "./db";
import type { SqlExecutor } from "./db/types";
import { nowIso, parseJson } from "./db/types";
import { ApiError } from "./errors";
import { detectEvidenceType } from "./evidence-files";
import { mapSettings } from "./mappers";
import { getEvidenceStorage } from "./storage";
import { logAudit } from "./services/audit";

export interface AvatarTierInfo {
  id: string;
  label: string;
  minLevel: number;
  color: string;
  blurb: string;
}

export interface AvatarState {
  userId: string;
  avatarUrl: string;
  mode: AvatarMode;
  /** Illustrated layers (also the last illustrated look while a photo is active). */
  config: AvatarConfig;
  frame: string;
  effect: string;
  hasPhoto: boolean;
  photoUpdatedAt: string | null;
  context: AvatarUnlockContext;
  tier: AvatarTierInfo;
  nextTier: AvatarTierInfo | null;
  catalog: CatalogGroup[];
  upcoming: UpcomingUnlock[];
}

interface AvatarRecord {
  userId: string;
  mode: AvatarMode;
  config: AvatarConfig | null;
  frame: string;
  effect: string;
  photoPath: string | null;
  photoMime: string | null;
  photoUpdatedAt: string | null;
}

interface AvatarRequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

// ---------------------------------------------------------------------------
// Unlock context + record reads
// ---------------------------------------------------------------------------

/** Level + verified (approved) achievements feed every cosmetic unlock rule. */
export async function getAvatarUnlockContext(userId: string, tx?: SqlExecutor): Promise<AvatarUnlockContext> {
  const exec = tx ?? (await getDb());
  const profile = await exec.get<{ level: number }>("SELECT level FROM profiles WHERE id = ?", [userId]);
  const total = await exec.get<{ c: number }>(
    "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE user_id = ? AND status = 'approved'",
    [userId],
  );
  const rows = await exec.all<{ category_id: string; c: number }>(
    "SELECT category_id, CAST(COUNT(*) AS INTEGER) AS c FROM achievements WHERE user_id = ? AND status = 'approved' GROUP BY category_id",
    [userId],
  );
  const categoryCounts: Record<string, number> = {};
  for (const r of rows) categoryCounts[String(r.category_id)] = Number(r.c ?? 0);
  return {
    level: Number(profile?.level ?? 1),
    approvedAchievements: Number(total?.c ?? 0),
    categoryCounts,
  };
}

export async function getAvatarRecord(userId: string, tx?: SqlExecutor): Promise<AvatarRecord | null> {
  const exec = tx ?? (await getDb());
  const row = await exec.get("SELECT * FROM user_avatars WHERE user_id = ?", [userId]);
  if (!row) return null;
  const rawConfig = parseJson<unknown>(row.config, null);
  const config = isAvatarConfig(rawConfig) ? rawConfig : rawConfig && typeof rawConfig === "object" ? sanitizeConfig(rawConfig) : null;
  return {
    userId: String(row.user_id),
    mode: String(row.mode) === "photo" ? "photo" : "illustrated",
    config,
    frame: String(row.frame ?? "none"),
    effect: String(row.effect ?? "none"),
    photoPath: row.photo_path === null || row.photo_path === undefined ? null : String(row.photo_path),
    photoMime: row.photo_mime === null || row.photo_mime === undefined ? null : String(row.photo_mime),
    photoUpdatedAt: row.photo_updated_at === null || row.photo_updated_at === undefined ? null : String(row.photo_updated_at),
  };
}

/** Version embedded in photo avatar tokens: epoch milliseconds of the upload. */
export function photoVersionOf(record: Pick<AvatarRecord, "photoUpdatedAt">): string | null {
  if (!record.photoUpdatedAt) return null;
  const ms = Date.parse(record.photoUpdatedAt);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const v = String(ms);
  return /^\d{10,16}$/.test(v) ? v : null;
}

function hasUsablePhoto(record: AvatarRecord | null): record is AvatarRecord & { photoPath: string; photoUpdatedAt: string } {
  return Boolean(record && record.photoPath && record.photoUpdatedAt && photoVersionOf(record));
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

function buildState(userId: string, avatarUrl: string, record: AvatarRecord | null, ctx: AvatarUnlockContext): AvatarState {
  const parsed = parseAvatar(avatarUrl);
  const mode: AvatarMode = parsed.kind === "photo" ? "photo" : "illustrated";
  const config: AvatarConfig = record?.config ?? renderConfig(parsed.kind === "art" || parsed.kind === "preset" ? avatarUrl : null).config;
  const frame = parsed.kind === "photo" ? parsed.frame : config.frame;
  const effect = parsed.kind === "photo" ? parsed.effect : config.effect;
  const photoReady = hasUsablePhoto(record);
  const tier = avatarTier(ctx.level);
  const next = nextAvatarTier(ctx.level);
  return {
    userId,
    avatarUrl,
    mode: mode === "photo" && !photoReady ? "illustrated" : mode,
    config,
    frame,
    effect,
    hasPhoto: photoReady,
    photoUpdatedAt: hasUsablePhoto(record) ? record.photoUpdatedAt : null,
    context: ctx,
    tier,
    nextTier: next,
    catalog: catalogWithLocks(ctx),
    upcoming: upcomingUnlocks(ctx, 8),
  };
}

export async function getAvatarState(userId: string): Promise<AvatarState> {
  const db = await getDb();
  const profile = await db.get<{ avatar_url: string }>("SELECT avatar_url FROM profiles WHERE id = ?", [userId]);
  if (!profile) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  const [record, ctx] = await Promise.all([getAvatarRecord(userId), getAvatarUnlockContext(userId)]);
  return buildState(userId, String(profile.avatar_url ?? ""), record, ctx);
}

// ---------------------------------------------------------------------------
// Saving illustrated looks / photo styling
// ---------------------------------------------------------------------------

export type AvatarSaveInput =
  | { mode: "illustrated"; config: AvatarConfig }
  | { mode: "photo"; frame: string; effect: string };

async function upsertAvatarRow(
  tx: SqlExecutor,
  userId: string,
  fields: {
    mode: AvatarMode;
    config: AvatarConfig;
    frame: string;
    effect: string;
    keepPhoto: boolean;
    photoPath?: string | null;
    photoMime?: string | null;
    photoUpdatedAt?: string | null;
  },
  now: string,
): Promise<void> {
  const configJson = JSON.stringify(fields.config);
  if (fields.keepPhoto) {
    await tx.run(
      `INSERT INTO user_avatars (user_id, mode, config, frame, effect, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         mode = excluded.mode, config = excluded.config, frame = excluded.frame, effect = excluded.effect, updated_at = excluded.updated_at`,
      [userId, fields.mode, configJson, fields.frame, fields.effect, now, now],
    );
    return;
  }
  const photoPath = fields.photoPath ?? null;
  const photoMime = fields.photoMime ?? null;
  const photoUpdatedAt = fields.photoUpdatedAt ?? null;
  await tx.run(
    `INSERT INTO user_avatars (user_id, mode, config, frame, effect, photo_path, photo_mime, photo_updated_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       mode = excluded.mode, config = excluded.config, frame = excluded.frame, effect = excluded.effect,
       photo_path = excluded.photo_path, photo_mime = excluded.photo_mime, photo_updated_at = excluded.photo_updated_at,
       updated_at = excluded.updated_at`,
    [userId, fields.mode, configJson, fields.frame, fields.effect, photoPath, photoMime, photoUpdatedAt, now, now],
  );
}

function lockedError(label: string, hint: string): ApiError {
  return new ApiError(422, "AVATAR_LOCKED", `${label} is locked. ${hint}.`, {
    config: [`${label} is locked — ${hint}.`],
  });
}

export async function saveAvatarLook(user: SessionUser, input: AvatarSaveInput): Promise<AvatarState> {
  const db = await getDb();

  if (input.mode === "illustrated") {
    if (!isAvatarConfig(input.config)) {
      throw new ApiError(422, "INVALID_AVATAR", "Choose a valid combination of avatar options.");
    }
    const config: AvatarConfig = { ...input.config };
    const now = nowIso();
    await db.transaction(async (tx) => {
      const ctx = await getAvatarUnlockContext(user.id, tx);
      const unlocked = validateConfigUnlocked(config, ctx);
      if (!unlocked.ok) throw lockedError(unlocked.label, unlocked.hint);
      const token = encodeArtAvatar(config);
      await upsertAvatarRow(tx, user.id, { mode: "illustrated", config, frame: config.frame, effect: config.effect, keepPhoto: true }, now);
      await tx.run("UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE id = ?", [token, now, user.id]);
      await logAudit(tx, {
        actor: { id: user.id, username: user.username, role: user.role },
        action: "avatar.update",
        targetType: "profile",
        targetId: user.id,
        metadata: { mode: "illustrated", config },
        at: now,
      });
    });
    return getAvatarState(user.id);
  }

  const frame = input.frame;
  const effect = input.effect;
  const now = nowIso();
  await db.transaction(async (tx) => {
    const record = await getAvatarRecord(user.id, tx);
    if (!hasUsablePhoto(record)) {
      throw new ApiError(422, "NO_AVATAR_PHOTO", "Upload a profile photo before switching to photo mode.");
    }
    const ctx = await getAvatarUnlockContext(user.id, tx);
    const extras = validateFrameEffectUnlocked(frame, effect, ctx);
    if (!extras.ok) throw lockedError(extras.label, extras.hint);
    const version = photoVersionOf(record)!;
    const config = record.config ?? DEFAULT_AVATAR_CONFIG;
    const token = encodePhotoAvatar(user.id, version, frame, effect);
    await upsertAvatarRow(tx, user.id, { mode: "photo", config, frame, effect, keepPhoto: true }, now);
    await tx.run("UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE id = ?", [token, now, user.id]);
    await logAudit(tx, {
      actor: { id: user.id, username: user.username, role: user.role },
      action: "avatar.update",
      targetType: "profile",
      targetId: user.id,
      metadata: { mode: "photo", frame, effect },
      at: now,
    });
  });
  return getAvatarState(user.id);
}

// ---------------------------------------------------------------------------
// Validating an avatar token chosen during onboarding / profile update
// ---------------------------------------------------------------------------

/**
 * Validates a token submitted through onboarding or profile update, enforcing
 * unlock rules and photo ownership. Returns the canonical token to store.
 */
export async function resolveAvatarToken(
  tx: SqlExecutor,
  user: SessionUser,
  token: string,
): Promise<{ token: string; artConfig?: AvatarConfig }> {
  if (!isStorableAvatarValue(token)) {
    throw new ApiError(422, "INVALID_AVATAR", "That avatar is not valid.", { avatarUrl: ["Choose a valid avatar."] });
  }
  const parsed = parseAvatar(token);
  if (parsed.kind === "preset") {
    if (!AVATAR_PRESETS.some((p) => p.id === parsed.presetId)) {
      throw new ApiError(422, "INVALID_AVATAR", "That avatar is not valid.", { avatarUrl: ["Choose a valid avatar."] });
    }
    return { token };
  }
  const ctx = await getAvatarUnlockContext(user.id, tx);
  if (parsed.kind === "art") {
    const unlocked = validateConfigUnlocked(parsed.config, ctx);
    if (!unlocked.ok) {
      throw new ApiError(422, "AVATAR_LOCKED", `${unlocked.label} is locked. ${unlocked.hint}.`);
    }
    return { token, artConfig: parsed.config };
  }
  if (parsed.kind === "photo") {
    if (parsed.userId !== user.id) {
      throw new ApiError(422, "INVALID_AVATAR", "That avatar photo does not belong to your account.");
    }
    const record = await getAvatarRecord(user.id, tx);
    const version = record ? photoVersionOf(record) : null;
    if (!hasUsablePhoto(record) || version !== parsed.version) {
      throw new ApiError(422, "INVALID_AVATAR", "Upload your profile photo again, then try saving.");
    }
    const extras = validateFrameEffectUnlocked(parsed.frame, parsed.effect, ctx);
    if (!extras.ok) throw lockedError(extras.label, extras.hint);
    return { token };
  }
  throw new ApiError(422, "INVALID_AVATAR", "That avatar is not valid.");
}

/** Mirrors an illustrated token into `user_avatars` (keeps an existing photo intact). */
export async function mirrorAvatarRecord(
  tx: SqlExecutor,
  userId: string,
  token: string,
  artConfig: AvatarConfig | undefined,
  now: string,
): Promise<void> {
  const parsed = parseAvatar(token);
  if (parsed.kind !== "art" || !artConfig) return;
  const existing = await getAvatarRecord(userId, tx);
  await upsertAvatarRow(
    tx,
    userId,
    {
      mode: "illustrated",
      config: artConfig,
      frame: artConfig.frame,
      effect: artConfig.effect,
      keepPhoto: true,
      photoPath: existing?.photoPath ?? null,
      photoMime: existing?.photoMime ?? null,
      photoUpdatedAt: existing?.photoUpdatedAt ?? null,
    },
    now,
  );
}

// ---------------------------------------------------------------------------
// Profile photo upload / removal
// ---------------------------------------------------------------------------

const MIME_BY_IMAGE: Record<"jpg" | "png" | "webp", string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export interface AvatarPhotoInput {
  name?: string | null;
  declaredType?: string | null;
  bytes: Uint8Array;
}

export async function uploadAvatarPhoto(
  user: SessionUser,
  input: AvatarPhotoInput,
  meta: AvatarRequestMeta = {},
): Promise<AvatarState> {
  const bytes = input.bytes;
  if (!bytes || bytes.length === 0) {
    throw new ApiError(422, "EMPTY_FILE", "That image is empty.", { file: ["Choose an image to upload."] });
  }
  if (bytes.length > AVATAR_MAX_BYTES) {
    throw new ApiError(413, "FILE_TOO_LARGE", "Profile photos must be 4 MB or smaller.", {
      file: ["Profile photos must be 4 MB or smaller."],
    });
  }

  // Never trust the client's MIME type or file name: inspect magic bytes.
  const detected = detectEvidenceType(bytes);
  if (detected !== "jpg" && detected !== "png" && detected !== "webp") {
    throw new ApiError(422, "INVALID_IMAGE", "Upload a JPG, PNG or WebP image for your profile photo.", {
      file: ["Upload a JPG, PNG or WebP image."],
    });
  }
  const expectedMime = MIME_BY_IMAGE[detected];
  const declared = (input.declaredType ?? "").split(";")[0].trim().toLowerCase();
  const generic = declared === "" || declared === "application/octet-stream";
  if (!generic && declared !== expectedMime) {
    throw new ApiError(422, "INVALID_IMAGE", "The declared file type does not match the image's actual content.", {
      file: ["The file content does not match its type."],
    });
  }

  const db = await getDb();
  const storage = getEvidenceStorage();
  const existing = await getAvatarRecord(user.id);
  const now = nowIso();
  const version = String(Date.parse(now));
  const config = existing?.config ?? DEFAULT_AVATAR_CONFIG;
  const frame = existing?.frame ?? "none";
  const effect = existing?.effect ?? "none";
  const storagePath = `${AVATAR_STORAGE_PREFIX}/${user.id}/${randomUUID()}.${detected}`;

  await storage.save(storagePath, bytes, expectedMime);

  try {
    await db.transaction(async (tx) => {
      const token = encodePhotoAvatar(user.id, version, frame, effect);
      await upsertAvatarRow(
        tx,
        user.id,
        {
          mode: "photo",
          config,
          frame,
          effect,
          keepPhoto: false,
          photoPath: storagePath,
          photoMime: expectedMime,
          photoUpdatedAt: now,
        },
        now,
      );
      await tx.run("UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE id = ?", [token, now, user.id]);
      await logAudit(tx, {
        actor: { id: user.id, username: user.username, role: user.role },
        action: "avatar.photo_upload",
        targetType: "profile",
        targetId: user.id,
        metadata: { mime: expectedMime, size: bytes.length },
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
        at: now,
      });
    });
  } catch (error) {
    // Roll back the stored object if the database write failed.
    await storage.delete(storagePath).catch(() => undefined);
    throw error;
  }

  if (existing?.photoPath && existing.photoPath !== storagePath) {
    await storage.delete(existing.photoPath).catch(() => undefined);
  }

  return getAvatarState(user.id);
}

export async function removeAvatarPhoto(user: SessionUser, meta: AvatarRequestMeta = {}): Promise<AvatarState> {
  const db = await getDb();
  const existing = await getAvatarRecord(user.id);
  if (!existing?.photoPath) return getAvatarState(user.id);

  const now = nowIso();
  const config = existing.config ?? DEFAULT_AVATAR_CONFIG;
  const token = encodeArtAvatar(config);
  const oldPath = existing.photoPath;

  await db.transaction(async (tx) => {
    await upsertAvatarRow(
      tx,
      user.id,
      {
        mode: "illustrated",
        config,
        frame: config.frame,
        effect: config.effect,
        keepPhoto: false,
        photoPath: null,
        photoMime: null,
        photoUpdatedAt: null,
      },
      now,
    );
    await tx.run("UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE id = ?", [token, now, user.id]);
    await logAudit(tx, {
      actor: { id: user.id, username: user.username, role: user.role },
      action: "avatar.photo_remove",
      targetType: "profile",
      targetId: user.id,
      metadata: {},
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      at: now,
    });
  });

  await getEvidenceStorage().delete(oldPath).catch(() => undefined);
  return getAvatarState(user.id);
}

// ---------------------------------------------------------------------------
// Serving photos (access-checked)
// ---------------------------------------------------------------------------

export interface AvatarPhotoResult {
  bytes: Uint8Array;
  mime: string;
  updatedAt: string;
}

/**
 * Returns the stored photo for `userId` when `viewer` is allowed to see it:
 * the owner, staff, or anyone allowed by the profile's visibility setting
 * (public / followers) — never when suspended or blocked either way.
 */
export async function getAvatarPhoto(userId: string, viewer: SessionUser | null): Promise<AvatarPhotoResult | null> {
  const db = await getDb();
  const profileRow = await db.get(
    "SELECT id, is_suspended, profile_visibility FROM profiles p JOIN profile_settings s ON s.profile_id = p.id WHERE p.id = ?",
    [userId],
  );
  // Fall back for rows without a settings record (should not happen; bootstrap inserts one).
  let isSuspended = false;
  let profileVisibility = "public";
  if (profileRow) {
    isSuspended = Number(profileRow.is_suspended ?? 0) === 1;
    profileVisibility = String(profileRow.profile_visibility ?? "public");
  } else {
    const bare = await db.get("SELECT is_suspended FROM profiles WHERE id = ?", [userId]);
    if (!bare) return null;
    isSuspended = Number(bare.is_suspended ?? 0) === 1;
    const settingsRow = await db.get("SELECT * FROM profile_settings WHERE profile_id = ?", [userId]);
    if (settingsRow) profileVisibility = mapSettings(settingsRow).profileVisibility;
  }

  const isStaffViewer = Boolean(viewer && STAFF_ROLES.includes(viewer.role));
  let allowed = false;
  if (viewer && viewer.id === userId) {
    allowed = true;
  } else if (isStaffViewer) {
    // Staff can review moderation reports for suspended or private accounts.
    allowed = true;
  } else if (!isSuspended) {
    if (profileVisibility === "public") {
      allowed = true;
    } else if (viewer && profileVisibility === "followers") {
      const follow = await db.get("SELECT 1 AS x FROM follows WHERE follower_id = ? AND following_id = ?", [viewer.id, userId]);
      allowed = Boolean(follow);
    }
    if (allowed && viewer) {
      const blocked = await db.get(
        "SELECT 1 AS x FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)",
        [viewer.id, userId, userId, viewer.id],
      );
      if (blocked) allowed = false;
    }
  }
  if (!allowed) return null;

  const record = await getAvatarRecord(userId);
  if (!hasUsablePhoto(record)) return null;

  const bytes = await getEvidenceStorage().get(record.photoPath);
  if (!bytes || bytes.length === 0) return null;
  const mime = record.photoMime && Object.values(MIME_BY_IMAGE).includes(record.photoMime) ? record.photoMime : "application/octet-stream";
  return { bytes, mime, updatedAt: record.photoUpdatedAt };
}
