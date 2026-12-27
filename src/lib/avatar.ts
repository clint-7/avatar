/**
 * AVATAR identity system — shared, pure, client-safe.
 *
 * Avatars are either:
 *  - illustrated: composable SVG portrait layers (skin, hair, outfit, accessory, backdrop, frame, effect)
 *  - photo: a privately stored profile photo rendered with optional frame + effect
 *
 * The selected look is encoded into `profiles.avatar_url` (and mirrored in `user_avatars`), so every
 * existing query that selects `avatar_url` renders the full avatar without extra joins:
 *   art:v1:<skin>.<hair>.<hairColor>.<outfit>.<accessory>.<background>.<frame>.<effect>
 *   photo:v1:<userId>:<versionMs>:<frame>.<effect>
 * Legacy `preset:<id>` values from earlier accounts remain renderable as illustrated fallbacks.
 */

export type AvatarRarity = "common" | "rare" | "epic" | "legendary";
export type AvatarMode = "illustrated" | "photo";

export type AvatarUnlock =
  | { type: "default" }
  | { type: "level"; level: number }
  | { type: "achievements"; count: number }
  | { type: "category"; categoryId: string; count: number };

export interface AvatarOption {
  id: string;
  label: string;
  rarity: AvatarRarity;
  unlock: AvatarUnlock;
}

export interface SkinOption extends AvatarOption {
  base: string;
  shadow: string;
  light: string;
}
export interface HairColorOption extends AvatarOption {
  base: string;
  sheen: string;
}
export interface OutfitOption extends AvatarOption {
  base: string;
  accent: string;
}
export interface BackgroundOption extends AvatarOption {
  css: string;
}
export interface FrameOption extends AvatarOption {
  from: string;
  to: string;
}
export interface HairStyleOption extends AvatarOption {
  /** Hair volume behind the head, for layering. */
  back?: boolean;
}

export const RARITY_META: Record<AvatarRarity, { label: string; color: string; glow: string; border: string }> = {
  common: { label: "Common", color: "#a3a3bf", glow: "rgba(163,163,191,0.35)", border: "rgba(163,163,191,0.35)" },
  rare: { label: "Rare", color: "#38bdf8", glow: "rgba(56,189,248,0.45)", border: "rgba(56,189,248,0.5)" },
  epic: { label: "Epic", color: "#c084fc", glow: "rgba(192,132,252,0.5)", border: "rgba(192,132,252,0.55)" },
  legendary: { label: "Legendary", color: "#fbbf24", glow: "rgba(251,191,36,0.55)", border: "rgba(251,191,36,0.6)" },
};

export const UNLOCK_CATEGORY_NAMES: Record<string, string> = {
  education: "Education",
  technology: "Tech",
  business: "Business",
  fitness: "Fitness",
  creativity: "Creativity",
  "social-impact": "Social impact",
  career: "Career",
  leadership: "Leadership",
};

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export const SKIN_TONES: SkinOption[] = [
  { id: "porcelain", label: "Porcelain", rarity: "common", unlock: { type: "default" }, base: "#f7dccb", shadow: "#e3bda9", light: "#fff1e8" },
  { id: "sand", label: "Sand", rarity: "common", unlock: { type: "default" }, base: "#efc6a4", shadow: "#dba985", light: "#ffe3ca" },
  { id: "honey", label: "Honey", rarity: "common", unlock: { type: "default" }, base: "#dfa878", shadow: "#c58c5c", light: "#f6c99d" },
  { id: "amber", label: "Amber", rarity: "common", unlock: { type: "default" }, base: "#c1885a", shadow: "#a56d43", light: "#e0a678" },
  { id: "bronze", label: "Bronze", rarity: "common", unlock: { type: "default" }, base: "#99663f", shadow: "#7c4f2e", light: "#b98058" },
  { id: "espresso", label: "Espresso", rarity: "common", unlock: { type: "default" }, base: "#6d452c", shadow: "#553320", light: "#8a5d40" },
];

export const HAIR_STYLES: HairStyleOption[] = [
  { id: "crop", label: "Crop", rarity: "common", unlock: { type: "default" } },
  { id: "wave", label: "Wave", rarity: "common", unlock: { type: "default" } },
  { id: "bob", label: "Bob", rarity: "common", unlock: { type: "default" }, back: true },
  { id: "curls", label: "Curls", rarity: "common", unlock: { type: "default" } },
  { id: "long", label: "Long flow", rarity: "common", unlock: { type: "default" }, back: true },
  { id: "buzz", label: "Buzz", rarity: "common", unlock: { type: "default" } },
  { id: "pixie", label: "Pixie", rarity: "common", unlock: { type: "default" } },
  { id: "locs", label: "Locs", rarity: "rare", unlock: { type: "level", level: 2 }, back: true },
  { id: "bun", label: "Top knot", rarity: "rare", unlock: { type: "level", level: 3 } },
  { id: "braids", label: "Braids", rarity: "rare", unlock: { type: "achievements", count: 2 }, back: true },
];

export const HAIR_COLORS: HairColorOption[] = [
  { id: "ink", label: "Ink", rarity: "common", unlock: { type: "default" }, base: "#191a2e", sheen: "#41446a" },
  { id: "espresso", label: "Espresso", rarity: "common", unlock: { type: "default" }, base: "#3a2216", sheen: "#6d4329" },
  { id: "chestnut", label: "Chestnut", rarity: "common", unlock: { type: "default" }, base: "#6a3d22", sheen: "#a8683d" },
  { id: "honey", label: "Honey", rarity: "common", unlock: { type: "default" }, base: "#c98a3c", sheen: "#f2be72" },
  { id: "copper", label: "Copper", rarity: "common", unlock: { type: "default" }, base: "#b4532a", sheen: "#e98652" },
  { id: "platinum", label: "Platinum", rarity: "rare", unlock: { type: "level", level: 3 }, base: "#dcd7ce", sheen: "#ffffff" },
  { id: "violet", label: "Ultraviolet", rarity: "epic", unlock: { type: "achievements", count: 2 }, base: "#6d4df2", sheen: "#b9a6ff" },
  { id: "cyan", label: "Ion blue", rarity: "epic", unlock: { type: "level", level: 5 }, base: "#1f9fc4", sheen: "#8fe9ff" },
  { id: "rose", label: "Neon rose", rarity: "epic", unlock: { type: "achievements", count: 3 }, base: "#e0569b", sheen: "#ffabcd" },
  { id: "gold", label: "Aurum", rarity: "legendary", unlock: { type: "level", level: 15 }, base: "#d9a520", sheen: "#ffe582" },
];

export const OUTFITS: OutfitOption[] = [
  { id: "tee", label: "Essential tee", rarity: "common", unlock: { type: "default" }, base: "#2c3049", accent: "#40466a" },
  { id: "hoodie", label: "Founder hoodie", rarity: "common", unlock: { type: "default" }, base: "#4f37c9", accent: "#8f7bf5" },
  { id: "turtleneck", label: "Midnight turtleneck", rarity: "common", unlock: { type: "default" }, base: "#1c1c2e", accent: "#363650" },
  { id: "blazer", label: "Sharp blazer", rarity: "rare", unlock: { type: "level", level: 2 }, base: "#2a2a40", accent: "#edeaff" },
  { id: "varsity", label: "Varsity jacket", rarity: "rare", unlock: { type: "achievements", count: 2 }, base: "#1f3d7a", accent: "#f1f1fb" },
  { id: "bomber", label: "Aurora bomber", rarity: "rare", unlock: { type: "level", level: 4 }, base: "#1f5f66", accent: "#8fe6da" },
  { id: "suit", label: "Black-tie suit", rarity: "epic", unlock: { type: "level", level: 8 }, base: "#101019", accent: "#f5f5ff" },
  { id: "monarch", label: "Monarch coat", rarity: "legendary", unlock: { type: "level", level: 20 }, base: "#3b1d6e", accent: "#fbbf24" },
];

export const ACCESSORIES: AvatarOption[] = [
  { id: "none", label: "None", rarity: "common", unlock: { type: "default" } },
  { id: "glasses", label: "Studio glasses", rarity: "common", unlock: { type: "default" } },
  { id: "earrings", label: "Earrings", rarity: "common", unlock: { type: "default" } },
  { id: "scarf", label: "Woven scarf", rarity: "common", unlock: { type: "default" } },
  { id: "shades", label: "Night shades", rarity: "rare", unlock: { type: "level", level: 2 } },
  { id: "headphones", label: "Creator headphones", rarity: "rare", unlock: { type: "level", level: 4 } },
  { id: "chain", label: "Verified chain", rarity: "epic", unlock: { type: "achievements", count: 3 } },
];

export const BACKGROUNDS: BackgroundOption[] = [
  { id: "midnight", label: "Midnight", rarity: "common", unlock: { type: "default" }, css: "radial-gradient(120% 120% at 25% 12%, #3d2c82 0%, #171332 46%, #090916 100%)" },
  { id: "dusk", label: "Dusk", rarity: "common", unlock: { type: "default" }, css: "linear-gradient(160deg, #5521a8 0%, #241f5e 46%, #0b1026 100%)" },
  { id: "ocean", label: "Deep ocean", rarity: "common", unlock: { type: "default" }, css: "linear-gradient(160deg, #0e5a83 0%, #0a3554 55%, #05121f 100%)" },
  { id: "forest", label: "Evergreen", rarity: "common", unlock: { type: "default" }, css: "linear-gradient(160deg, #1b6b3d 0%, #0d3624 55%, #06130f 100%)" },
  { id: "aurora", label: "Aurora", rarity: "rare", unlock: { type: "level", level: 3 }, css: "radial-gradient(85% 85% at 18% 8%, rgba(52,211,153,0.85) 0%, transparent 48%), radial-gradient(80% 80% at 86% 18%, rgba(56,189,248,0.85) 0%, transparent 52%), linear-gradient(160deg, #312e81 0%, #0b1026 100%)" },
  { id: "ember", label: "Ember", rarity: "rare", unlock: { type: "achievements", count: 2 }, css: "radial-gradient(100% 100% at 30% 0%, #f97316 0%, transparent 56%), linear-gradient(160deg, #7f1d1d 0%, #1c0a0a 72%)" },
  { id: "grid", label: "Blueprint", rarity: "rare", unlock: { type: "level", level: 5 }, css: "linear-gradient(160deg, #1e2a6b 0%, #0b1026 100%)" },
  { id: "solar", label: "Solar flare", rarity: "epic", unlock: { type: "level", level: 10 }, css: "radial-gradient(110% 110% at 50% 0%, #fbbf24 0%, #b45309 42%, #1c0f05 100%)" },
  { id: "nebula", label: "Nebula", rarity: "epic", unlock: { type: "achievements", count: 5 }, css: "radial-gradient(80% 70% at 20% 20%, #c084fc 0%, transparent 52%), radial-gradient(70% 70% at 86% 28%, #38bdf8 0%, transparent 55%), radial-gradient(95% 95% at 50% 100%, #7c3aed 0%, transparent 62%), #080814" },
  { id: "prism", label: "Prism circuit", rarity: "epic", unlock: { type: "category", categoryId: "technology", count: 2 }, css: "linear-gradient(145deg, #312e81 0%, #7c3aed 32%, #0ea5e9 68%, #0f172a 100%)" },
  { id: "gold", label: "Gilded hall", rarity: "legendary", unlock: { type: "level", level: 20 }, css: "radial-gradient(110% 110% at 50% 0%, #fde68a 0%, #a16207 40%, #1f1405 100%)" },
];

export const FRAMES: FrameOption[] = [
  { id: "none", label: "No frame", rarity: "common", unlock: { type: "default" }, from: "transparent", to: "transparent" },
  { id: "orbit", label: "Orbit", rarity: "rare", unlock: { type: "level", level: 2 }, from: "#c4b5fd", to: "#38bdf8" },
  { id: "pulse", label: "Pulse ring", rarity: "rare", unlock: { type: "level", level: 4 }, from: "#a78bfa", to: "#8b5cf6" },
  { id: "laurel", label: "Laurel", rarity: "epic", unlock: { type: "achievements", count: 3 }, from: "#86efac", to: "#22d3ee" },
  { id: "circuit", label: "Circuit", rarity: "rare", unlock: { type: "category", categoryId: "technology", count: 1 }, from: "#38bdf8", to: "#818cf8" },
  { id: "aurora", label: "Aurora halo", rarity: "epic", unlock: { type: "level", level: 8 }, from: "#34d399", to: "#c084fc" },
  { id: "crown", label: "Sovereign crown", rarity: "legendary", unlock: { type: "level", level: 15 }, from: "#fde68a", to: "#f59e0b" },
  { id: "legend", label: "Legend ring", rarity: "legendary", unlock: { type: "achievements", count: 8 }, from: "#fbbf24", to: "#fb7185" },
];

export const EFFECTS: AvatarOption[] = [
  { id: "none", label: "None", rarity: "common", unlock: { type: "default" } },
  { id: "glow", label: "Soft glow", rarity: "rare", unlock: { type: "level", level: 2 } },
  { id: "sparkle", label: "Sparkles", rarity: "rare", unlock: { type: "achievements", count: 2 } },
  { id: "pulse", label: "Aura pulse", rarity: "epic", unlock: { type: "level", level: 6 } },
  { id: "aurora", label: "Aurora drift", rarity: "epic", unlock: { type: "level", level: 10 } },
  { id: "stellar", label: "Stellar", rarity: "legendary", unlock: { type: "achievements", count: 6 } },
];

export const AVATAR_GROUPS = [
  { key: "skin", label: "Skin tone", options: SKIN_TONES },
  { key: "hair", label: "Hair style", options: HAIR_STYLES },
  { key: "hairColor", label: "Hair color", options: HAIR_COLORS },
  { key: "outfit", label: "Outfit", options: OUTFITS },
  { key: "accessory", label: "Accessory", options: ACCESSORIES },
  { key: "background", label: "Backdrop", options: BACKGROUNDS },
  { key: "frame", label: "Frame", options: FRAMES },
  { key: "effect", label: "Effect", options: EFFECTS },
] as const;

export type AvatarConfigKey = (typeof AVATAR_GROUPS)[number]["key"];

export interface AvatarConfig {
  skin: string;
  hair: string;
  hairColor: string;
  outfit: string;
  accessory: string;
  background: string;
  frame: string;
  effect: string;
}

export const AVATAR_CONFIG_KEYS: AvatarConfigKey[] = ["skin", "hair", "hairColor", "outfit", "accessory", "background", "frame", "effect"];

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  skin: "sand",
  hair: "wave",
  hairColor: "ink",
  outfit: "hoodie",
  accessory: "none",
  background: "midnight",
  frame: "none",
  effect: "none",
};

/** Options that are available to a brand-new member (Level 1, no verified achievements). */
export const NEW_MEMBER_CONFIGS: { id: string; label: string; config: AvatarConfig }[] = [
  { id: "founder", label: "The Founder", config: { skin: "sand", hair: "wave", hairColor: "ink", outfit: "hoodie", accessory: "glasses", background: "midnight", frame: "none", effect: "none" } },
  { id: "scholar", label: "The Scholar", config: { skin: "honey", hair: "bob", hairColor: "espresso", outfit: "turtleneck", accessory: "glasses", background: "ocean", frame: "none", effect: "none" } },
  { id: "creator", label: "The Creator", config: { skin: "porcelain", hair: "bob", hairColor: "copper", outfit: "tee", accessory: "earrings", background: "dusk", frame: "none", effect: "none" } },
  { id: "explorer", label: "The Explorer", config: { skin: "bronze", hair: "curls", hairColor: "ink", outfit: "tee", accessory: "none", background: "forest", frame: "none", effect: "none" } },
  { id: "minimal", label: "The Minimalist", config: { skin: "amber", hair: "buzz", hairColor: "ink", outfit: "turtleneck", accessory: "none", background: "midnight", frame: "none", effect: "none" } },
  { id: "storyteller", label: "The Storyteller", config: { skin: "espresso", hair: "long", hairColor: "ink", outfit: "tee", accessory: "scarf", background: "dusk", frame: "none", effect: "none" } },
  { id: "analyst", label: "The Analyst", config: { skin: "sand", hair: "crop", hairColor: "chestnut", outfit: "turtleneck", accessory: "glasses", background: "ocean", frame: "none", effect: "none" } },
  { id: "optimist", label: "The Optimist", config: { skin: "honey", hair: "pixie", hairColor: "honey", outfit: "hoodie", accessory: "none", background: "forest", frame: "none", effect: "none" } },
];

// ---------------------------------------------------------------------------
// Unlock rules
// ---------------------------------------------------------------------------

export interface AvatarUnlockContext {
  level: number;
  approvedAchievements: number;
  categoryCounts: Record<string, number>;
}

export const EMPTY_UNLOCK_CONTEXT: AvatarUnlockContext = { level: 1, approvedAchievements: 0, categoryCounts: {} };

export function unlockMet(unlock: AvatarUnlock, ctx: AvatarUnlockContext): boolean {
  switch (unlock.type) {
    case "default":
      return true;
    case "level":
      return ctx.level >= unlock.level;
    case "achievements":
      return ctx.approvedAchievements >= unlock.count;
    case "category":
      return (ctx.categoryCounts[unlock.categoryId] ?? 0) >= unlock.count;
  }
}

export function unlockHint(unlock: AvatarUnlock): string {
  switch (unlock.type) {
    case "default":
      return "Available to everyone";
    case "level":
      return `Reach Level ${unlock.level}`;
    case "achievements":
      return `Verify ${unlock.count} achievement${unlock.count === 1 ? "" : "s"}`;
    case "category": {
      const name = UNLOCK_CATEGORY_NAMES[unlock.categoryId] ?? unlock.categoryId;
      return `Verify ${unlock.count} ${name} achievement${unlock.count === 1 ? "" : "s"}`;
    }
  }
}

export function optionKey(group: string, id: string): string {
  return `${group}:${id}`;
}

export function findOption(group: AvatarConfigKey, id: string): AvatarOption | undefined {
  const g = AVATAR_GROUPS.find((g) => g.key === group);
  return g?.options.find((o) => o.id === id);
}

export function unlockedKeysFor(ctx: AvatarUnlockContext): Set<string> {
  const keys = new Set<string>();
  for (const group of AVATAR_GROUPS) {
    for (const option of group.options) {
      if (unlockMet(option.unlock, ctx)) keys.add(optionKey(group.key, option.id));
    }
  }
  return keys;
}

/** Every option in the catalog with its computed lock state (used by the studio). */
export interface CatalogGroup {
  key: AvatarConfigKey;
  label: string;
  options: (AvatarOption & { locked: boolean; hint: string })[];
}

export function catalogWithLocks(ctx: AvatarUnlockContext): CatalogGroup[] {
  return AVATAR_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    options: group.options.map((o) => ({
      id: o.id,
      label: o.label,
      rarity: o.rarity,
      unlock: o.unlock,
      locked: !unlockMet(o.unlock, ctx),
      hint: unlockHint(o.unlock),
    })),
  }));
}

export interface UpcomingUnlock {
  group: AvatarConfigKey;
  groupLabel: string;
  id: string;
  label: string;
  rarity: AvatarRarity;
  hint: string;
  unlock: AvatarUnlock;
}

/** Next locked cosmetics, ordered by how close they are to being earned. */
export function upcomingUnlocks(ctx: AvatarUnlockContext, limit = 6): UpcomingUnlock[] {
  const out: (UpcomingUnlock & { score: number })[] = [];
  for (const group of AVATAR_GROUPS) {
    for (const option of group.options) {
      if (unlockMet(option.unlock, ctx)) continue;
      let score = 0;
      if (option.unlock.type === "level") score = (option.unlock.level - ctx.level) * 1000;
      else if (option.unlock.type === "achievements") score = (option.unlock.count - ctx.approvedAchievements) * 100;
      else if (option.unlock.type === "category") score = (option.unlock.count - (ctx.categoryCounts[option.unlock.categoryId] ?? 0)) * 100 + 250;
      out.push({ group: group.key, groupLabel: group.label, id: option.id, label: option.label, rarity: option.rarity, hint: unlockHint(option.unlock), unlock: option.unlock, score });
    }
  }
  return out.sort((a, b) => a.score - b.score).slice(0, limit);
}

export function validateConfigUnlocked(config: AvatarConfig, ctx: AvatarUnlockContext): { ok: true } | { ok: false; key: string; label: string; hint: string } {
  for (const key of AVATAR_CONFIG_KEYS) {
    const option = findOption(key, config[key]);
    if (!option) return { ok: false, key, label: config[key], hint: "That option does not exist." };
    if (!unlockMet(option.unlock, ctx)) {
      return { ok: false, key, label: option.label, hint: unlockHint(option.unlock) };
    }
  }
  return { ok: true };
}

export function validateFrameEffectUnlocked(frame: string, effect: string, ctx: AvatarUnlockContext): { ok: true } | { ok: false; key: string; label: string; hint: string } {
  for (const [key, id] of [["frame", frame], ["effect", effect]] as const) {
    const option = findOption(key, id);
    if (!option) return { ok: false, key, label: id, hint: "That option does not exist." };
    if (!unlockMet(option.unlock, ctx)) return { ok: false, key, label: option.label, hint: unlockHint(option.unlock) };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Avatar progression tiers
// ---------------------------------------------------------------------------

export const AVATAR_TIERS: { id: string; label: string; minLevel: number; color: string; blurb: string }[] = [
  { id: "spark", label: "Spark", minLevel: 1, color: "#a3a3bf", blurb: "Every identity starts here." },
  { id: "rising", label: "Rising", minLevel: 3, color: "#38bdf8", blurb: "Your look is taking shape." },
  { id: "radiant", label: "Radiant", minLevel: 6, color: "#a78bfa", blurb: "Verified progress starts to glow." },
  { id: "luminous", label: "Luminous", minLevel: 10, color: "#c084fc", blurb: "A presence people recognise." },
  { id: "celestial", label: "Celestial", minLevel: 20, color: "#facc15", blurb: "Rare air. Rare cosmetics." },
  { id: "mythic", label: "Mythic", minLevel: 50, color: "#fb7185", blurb: "Your legend precedes you." },
];

export function avatarTier(level: number) {
  let tier = AVATAR_TIERS[0];
  for (const t of AVATAR_TIERS) if (level >= t.minLevel) tier = t;
  return tier;
}

export function nextAvatarTier(level: number) {
  return AVATAR_TIERS.find((t) => t.minLevel > level) ?? null;
}

// ---------------------------------------------------------------------------
// Token codec
// ---------------------------------------------------------------------------

function validConfig(config: AvatarConfig): AvatarConfig | null {
  for (const key of AVATAR_CONFIG_KEYS) {
    if (!findOption(key, config[key])) return null;
  }
  return config;
}

export function isAvatarConfig(value: unknown): value is AvatarConfig {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return AVATAR_CONFIG_KEYS.every((key) => typeof v[key] === "string" && Boolean(findOption(key, v[key] as string)));
}

export function sanitizeConfig(value: unknown): AvatarConfig {
  const base = { ...DEFAULT_AVATAR_CONFIG };
  if (!value || typeof value !== "object") return base;
  const v = value as Record<string, unknown>;
  for (const key of AVATAR_CONFIG_KEYS) {
    if (typeof v[key] === "string" && findOption(key, v[key] as string)) base[key] = v[key] as string;
  }
  return base;
}

export function encodeArtAvatar(config: AvatarConfig): string {
  return `art:v1:${AVATAR_CONFIG_KEYS.map((k) => config[k]).join(".")}`;
}

export function decodeArtAvatar(token: string | null | undefined): AvatarConfig | null {
  if (!token || !token.startsWith("art:v1:")) return null;
  const parts = token.slice("art:v1:".length).split(".");
  if (parts.length !== AVATAR_CONFIG_KEYS.length) return null;
  const config = {} as AvatarConfig;
  for (let i = 0; i < AVATAR_CONFIG_KEYS.length; i++) {
    config[AVATAR_CONFIG_KEYS[i]] = parts[i];
  }
  return validConfig(config);
}

export function encodePhotoAvatar(userId: string, version: string | number, frame = "none", effect = "none"): string {
  const f = findOption("frame", frame) ? frame : "none";
  const e = findOption("effect", effect) ? effect : "none";
  return `photo:v1:${userId}:${version}:${f}.${e}`;
}

export interface DecodedPhotoAvatar {
  userId: string;
  version: string;
  frame: string;
  effect: string;
}

export function decodePhotoAvatar(token: string | null | undefined): DecodedPhotoAvatar | null {
  if (!token || !token.startsWith("photo:v1:")) return null;
  const parts = token.slice("photo:v1:".length).split(":");
  if (parts.length !== 3) return null;
  const [userId, version, extras] = parts;
  if (!userId || !/^\d{10,16}$/.test(version)) return null;
  const [frame, effect] = extras.split(".");
  if (!findOption("frame", frame ?? "") || !findOption("effect", effect ?? "")) return null;
  return { userId, version, frame, effect };
}

export type ParsedAvatar =
  | { kind: "art"; config: AvatarConfig }
  | { kind: "photo"; userId: string; version: string; frame: string; effect: string }
  | { kind: "preset"; presetId: string }
  | { kind: "empty" };

const PRESET_CONFIG: Record<string, AvatarConfig> = {
  violet: { skin: "sand", hair: "wave", hairColor: "ink", outfit: "hoodie", accessory: "none", background: "midnight", frame: "none", effect: "none" },
  indigo: { skin: "honey", hair: "crop", hairColor: "espresso", outfit: "blazer", accessory: "glasses", background: "dusk", frame: "none", effect: "none" },
  cyan: { skin: "porcelain", hair: "bob", hairColor: "chestnut", outfit: "turtleneck", accessory: "earrings", background: "ocean", frame: "none", effect: "none" },
  emerald: { skin: "bronze", hair: "curls", hairColor: "ink", outfit: "tee", accessory: "none", background: "forest", frame: "none", effect: "none" },
  amber: { skin: "amber", hair: "long", hairColor: "copper", outfit: "tee", accessory: "scarf", background: "ember", frame: "none", effect: "none" },
  rose: { skin: "sand", hair: "pixie", hairColor: "rose", outfit: "bomber", accessory: "earrings", background: "dusk", frame: "none", effect: "none" },
  fuchsia: { skin: "espresso", hair: "bun", hairColor: "ink", outfit: "varsity", accessory: "chain", background: "nebula", frame: "none", effect: "sparkle" },
  slate: { skin: "honey", hair: "buzz", hairColor: "ink", outfit: "suit", accessory: "shades", background: "grid", frame: "none", effect: "none" },
};

export function parseAvatar(avatarUrl: string | null | undefined): ParsedAvatar {
  const raw = (avatarUrl ?? "").trim();
  if (!raw) return { kind: "empty" };
  if (raw.startsWith("art:v1:")) {
    const config = decodeArtAvatar(raw);
    return config ? { kind: "art", config } : { kind: "empty" };
  }
  if (raw.startsWith("photo:v1:")) {
    const photo = decodePhotoAvatar(raw);
    return photo ? { kind: "photo", ...photo } : { kind: "empty" };
  }
  if (raw.startsWith("preset:")) return { kind: "preset", presetId: raw.slice(7) };
  return { kind: "empty" };
}

/** Visual config for rendering: art config, preset fallback, or null for photo/empty. */
export function renderConfig(avatarUrl: string | null | undefined, fallbackSeed?: string): { config: AvatarConfig; presetId?: string } {
  const parsed = parseAvatar(avatarUrl);
  if (parsed.kind === "art") return { config: parsed.config };
  if (parsed.kind === "preset") return { config: PRESET_CONFIG[parsed.presetId] ?? PRESET_CONFIG.violet, presetId: parsed.presetId };
  if (fallbackSeed) {
    const presets = Object.keys(PRESET_CONFIG);
    let hash = 0;
    for (let i = 0; i < fallbackSeed.length; i++) hash = (hash * 31 + fallbackSeed.charCodeAt(i)) >>> 0;
    const id = presets[hash % presets.length];
    return { config: PRESET_CONFIG[id], presetId: id };
  }
  return { config: PRESET_CONFIG.violet, presetId: "violet" };
}

export function lookRarity(config: AvatarConfig): AvatarRarity {
  let best: AvatarRarity = "common";
  const order: AvatarRarity[] = ["common", "rare", "epic", "legendary"];
  for (const key of AVATAR_CONFIG_KEYS) {
    const option = findOption(key, config[key]);
    if (option && order.indexOf(option.rarity) > order.indexOf(best)) best = option.rarity;
  }
  return best;
}

/** True when the string is a well-formed avatar choice we are willing to store. */
export function isStorableAvatarValue(value: string): boolean {
  if (/^preset:[a-z]+$/.test(value)) return true;
  if (value.startsWith("art:v1:")) {
    const config = decodeArtAvatar(value);
    return Boolean(config && encodeArtAvatar(config) === value);
  }
  if (value.startsWith("photo:v1:")) {
    const photo = decodePhotoAvatar(value);
    return Boolean(photo && encodePhotoAvatar(photo.userId, photo.version, photo.frame, photo.effect) === value);
  }
  return false;
}
