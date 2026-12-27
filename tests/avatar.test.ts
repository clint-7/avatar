import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_AVATAR_CONFIG,
  decodeArtAvatar,
  encodeArtAvatar,
  parseAvatar,
  encodePhotoAvatar,
  validateConfigUnlocked,
  type AvatarConfig,
} from "@/lib/avatar";
import {
  getAvatarPhoto,
  getAvatarState,
  getAvatarUnlockContext,
  removeAvatarPhoto,
  saveAvatarLook,
  uploadAvatarPhoto,
} from "@/server/avatars";
import { completeOnboarding, updateProfile } from "@/server/services/profiles";
import { createTestUser, pngBytes, resetTestDb } from "./helpers";

const STARTER_CONFIG: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG };

const jpegBytes = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x03]);

describe("avatar catalog + token codec", () => {
  it("round-trips an illustrated token and rejects unknown options", () => {
    const token = encodeArtAvatar(STARTER_CONFIG);
    expect(token.startsWith("art:v1:")).toBe(true);
    expect(decodeArtAvatar(token)).toEqual(STARTER_CONFIG);
    expect(decodeArtAvatar("art:v1:bogus.wave.ink.hoodie.none.midnight.none.none")).toBeNull();
    expect(decodeArtAvatar("art:v1:too.few")).toBeNull();
  });

  it("parses legacy presets and photo tokens", () => {
    expect(parseAvatar("preset:cyan")).toEqual({ kind: "preset", presetId: "cyan" });
    const photo = encodePhotoAvatar("user-1", "1700000000000", "orbit", "glow");
    const parsed = parseAvatar(photo);
    expect(parsed).toEqual({ kind: "photo", userId: "user-1", version: "1700000000000", frame: "orbit", effect: "glow" });
    expect(parseAvatar("photo:v1:user-1:not-a-version:none.none")).toEqual({ kind: "empty" });
    expect(parseAvatar("")).toEqual({ kind: "empty" });
  });

  it("enforces unlock rules by level and verified achievements", () => {
    const newbie = { level: 1, approvedAchievements: 0, categoryCounts: {} };
    const locked = { ...DEFAULT_AVATAR_CONFIG, frame: "crown" };
    const result = validateConfigUnlocked(locked, newbie);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.hint).toContain("Level 15");
    expect(validateConfigUnlocked(STARTER_CONFIG, newbie).ok).toBe(true);

    const veteran = { level: 15, approvedAchievements: 0, categoryCounts: {} };
    expect(validateConfigUnlocked(locked, veteran).ok).toBe(true);
    const techTwo = { level: 1, approvedAchievements: 0, categoryCounts: { technology: 2 } };
    expect(validateConfigUnlocked({ ...DEFAULT_AVATAR_CONFIG, background: "prism" }, techTwo).ok).toBe(true);
    expect(validateConfigUnlocked({ ...DEFAULT_AVATAR_CONFIG, background: "prism" }, newbie).ok).toBe(false);
  });
});

describe("avatar backend", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("saves an unlocked illustrated look and updates the profile token", async () => {
    const user = await createTestUser();
    const config: AvatarConfig = { ...STARTER_CONFIG, hair: "bob", accessory: "glasses", background: "ocean" };
    const state = await saveAvatarLook(user, { mode: "illustrated", config });
    expect(state.mode).toBe("illustrated");
    expect(state.avatarUrl).toBe(encodeArtAvatar(config));
    expect(state.config).toEqual(config);
    const fresh = await getAvatarState(user.id);
    expect(fresh.avatarUrl).toBe(state.avatarUrl);
    expect(fresh.catalog.length).toBe(8);
    expect(fresh.tier.id).toBe("spark");
    expect(fresh.upcoming.length).toBeGreaterThan(0);
    expect(fresh.upcoming.every((u) => u.hint.length > 0)).toBe(true);
  });

  it("rejects locked cosmetics server-side", async () => {
    const user = await createTestUser();
    const config: AvatarConfig = { ...STARTER_CONFIG, frame: "crown", effect: "stellar" };
    await expect(saveAvatarLook(user, { mode: "illustrated", config })).rejects.toMatchObject({ code: "AVATAR_LOCKED", status: 422 });
    const fresh = await getAvatarState(user.id);
    expect(fresh.avatarUrl).not.toBe(encodeArtAvatar(config));
  });

  it("uploads a photo, encodes ownership, and removes it cleanly", async () => {
    const user = await createTestUser();
    const state = await uploadAvatarPhoto(user, { name: "me.png", declaredType: "image/png", bytes: pngBytes() });
    expect(state.mode).toBe("photo");
    expect(state.hasPhoto).toBe(true);
    const parsed = parseAvatar(state.avatarUrl);
    expect(parsed.kind).toBe("photo");
    if (parsed.kind === "photo") {
      expect(parsed.userId).toBe(user.id);
      expect(parsed.frame).toBe("none");
    }

    // Owner can read the photo back.
    const photo = await getAvatarPhoto(user.id, { ...user });
    expect(photo?.mime).toBe("image/png");
    expect(photo?.bytes.length).toBe(pngBytes().length);
    // Anonymous viewers can read a public member's photo.
    expect(await getAvatarPhoto(user.id, null)).not.toBeNull();

    // Removing returns to the illustrated look.
    const after = await removeAvatarPhoto(user);
    expect(after.mode).toBe("illustrated");
    expect(after.hasPhoto).toBe(false);
    expect(parseAvatar(after.avatarUrl).kind).toBe("art");
    expect(await getAvatarPhoto(user.id, user)).toBeNull();
  });

  it("rejects non-image uploads, spoofed MIME types and oversized images", async () => {
    const user = await createTestUser();
    await expect(
      uploadAvatarPhoto(user, { name: "fake.png", declaredType: "image/png", bytes: new TextEncoder().encode("%PDF-1.4 not an image") }),
    ).rejects.toMatchObject({ code: "INVALID_IMAGE", status: 422 });
    await expect(
      uploadAvatarPhoto(user, { name: "me.png", declaredType: "image/jpeg", bytes: pngBytes() }),
    ).rejects.toMatchObject({ code: "INVALID_IMAGE", status: 422 });
    const big = new Uint8Array(4 * 1024 * 1024 + 10);
    big.set(pngBytes());
    await expect(uploadAvatarPhoto(user, { name: "big.png", declaredType: "image/png", bytes: big })).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      status: 413,
    });
    // No partial state left behind.
    const fresh = await getAvatarState(user.id);
    expect(fresh.hasPhoto).toBe(false);
  });

  it("hides photos of private and suspended profiles from strangers", async () => {
    const owner = await createTestUser({ username: "private_owner" });
    await uploadAvatarPhoto(owner, { name: "me.jpg", declaredType: "image/jpeg", bytes: jpegBytes() });
    const db = await (await import("@/server/db")).getDb();
    await db.run("UPDATE profile_settings SET profile_visibility = 'private' WHERE profile_id = ?", [owner.id]);
    expect(await getAvatarPhoto(owner.id, null)).toBeNull();

    const stranger = await createTestUser({ username: "stranger_one" });
    expect(await getAvatarPhoto(owner.id, stranger)).toBeNull();
    // Owner still sees their own photo.
    expect(await getAvatarPhoto(owner.id, owner)).not.toBeNull();

    // Followers-only: a follower can see it.
    await db.run("UPDATE profile_settings SET profile_visibility = 'followers' WHERE profile_id = ?", [owner.id]);
    await db.run("INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)", [stranger.id, owner.id, new Date().toISOString()]);
    expect(await getAvatarPhoto(owner.id, stranger)).not.toBeNull();

    // Suspended accounts: photo hidden even on public visibility.
    await db.run("UPDATE profile_settings SET profile_visibility = 'public' WHERE profile_id = ?", [owner.id]);
    const admin = await createTestUser({ username: "admin_viewer", role: "admin" });
    await db.run("UPDATE profiles SET is_suspended = 1 WHERE id = ?", [owner.id]);
    expect(await getAvatarPhoto(owner.id, null)).toBeNull();
    expect(await getAvatarPhoto(owner.id, stranger)).toBeNull();
    expect(await getAvatarPhoto(owner.id, admin)).not.toBeNull();
  });

  it("switches photo styling with unlocked frames and blocks locked frames", async () => {
    const user = await createTestUser();
    await uploadAvatarPhoto(user, { name: "me.png", declaredType: "image/png", bytes: pngBytes() });
    await expect(saveAvatarLook(user, { mode: "photo", frame: "crown", effect: "none" })).rejects.toMatchObject({ code: "AVATAR_LOCKED" });
    const state = await saveAvatarLook(user, { mode: "photo", frame: "none", effect: "none" });
    expect(state.mode).toBe("photo");
    // Photo mode requires an uploaded photo.
    const other = await createTestUser();
    await expect(saveAvatarLook(other, { mode: "photo", frame: "none", effect: "none" })).rejects.toMatchObject({ code: "NO_AVATAR_PHOTO" });
  });

  it("validates avatar tokens through onboarding and profile update", async () => {
    const user = await createTestUser({ onboarded: false });
    const art = encodeArtAvatar({ ...STARTER_CONFIG, hair: "curls", outfit: "tee" });

    // Locked avatar chosen during onboarding is rejected.
    const locked = encodeArtAvatar({ ...STARTER_CONFIG, frame: "crown" });
    await expect(
      completeOnboarding(user, { username: "new_member_a", displayName: "New Member", bio: "", countryCode: "", region: "", avatarUrl: locked, skillIds: [], interests: [] }),
    ).rejects.toMatchObject({ code: "AVATAR_LOCKED" });

    const profile = await completeOnboarding(user, {
      username: "new_member_a",
      displayName: "New Member",
      bio: "",
      countryCode: "",
      region: "",
      avatarUrl: art,
      skillIds: [],
      interests: [],
    });
    expect(profile.avatarUrl).toBe(art);
    expect(profile.onboardingCompleted).toBe(true);

    // Profile update keeps the illustrated look and rejects someone else's photo token.
    const updated = await updateProfile({ ...profile, email: user.email }, {
      displayName: "New Member",
      bio: "hello",
      countryCode: "",
      region: "",
      avatarUrl: art,
    });
    expect(updated.avatarUrl).toBe(art);

    const strangerPhoto = encodePhotoAvatar("someone-else", "1700000000000", "none", "none");
    await expect(
      updateProfile({ ...profile, email: user.email }, { displayName: "New Member", bio: "", countryCode: "", region: "", avatarUrl: strangerPhoto }),
    ).rejects.toMatchObject({ code: "INVALID_AVATAR" });
  });

  it("counts only approved achievements for unlock context", async () => {
    const user = await createTestUser();
    const ctx = await getAvatarUnlockContext(user.id);
    expect(ctx.approvedAchievements).toBe(0);
    expect(ctx.level).toBe(1);
  });
});
