import type {
  AchievementStatus,
  ProfileVisibility,
  ReactionType,
  ReportReason,
  ReportTargetType,
  UserRole,
} from "@/lib/types";

export const APP_NAME = "AVATAR";
export const APP_TAGLINE = "Build your identity. Prove your achievements. Level up in real life.";
export const APP_TAGLINE_SHORT = "Your real-life achievements shape your digital identity.";
export const APP_DESCRIPTION =
  "AVATAR is a real-life progression platform. Build your identity, prove your achievements with reviewed evidence, earn verified XP and level up in real life — your avatar evolves with what you actually accomplish.";

export const USER_ROLES: UserRole[] = ["user", "reviewer", "moderator", "admin"];
export const STAFF_ROLES: UserRole[] = ["reviewer", "moderator", "admin"];
export const REVIEWER_ROLES: UserRole[] = ["reviewer", "admin"];
export const MODERATOR_ROLES: UserRole[] = ["moderator", "admin"];

export const ACHIEVEMENT_STATUSES: AchievementStatus[] = [
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "more_evidence_requested",
  "withdrawn",
];

export const ACTIVE_REVIEW_STATUSES: AchievementStatus[] = ["submitted", "under_review", "more_evidence_requested"];

export const STATUS_META: Record<
  AchievementStatus,
  { label: string; tone: "neutral" | "violet" | "amber" | "emerald" | "rose" | "slate"; description: string }
> = {
  submitted: { label: "Submitted", tone: "violet", description: "Waiting for a reviewer to pick it up." },
  under_review: { label: "Under review", tone: "amber", description: "A human reviewer is assessing your evidence." },
  approved: { label: "Approved", tone: "emerald", description: "Verified. XP has been added to your ledger." },
  rejected: { label: "Rejected", tone: "rose", description: "Not approved this time. No XP was awarded." },
  more_evidence_requested: {
    label: "More evidence requested",
    tone: "amber",
    description: "A reviewer asked for additional proof before deciding.",
  },
  withdrawn: { label: "Withdrawn", tone: "slate", description: "You withdrew this submission." },
};

export const REACTION_TYPES: ReactionType[] = ["respect", "inspired", "fire", "clap"];

export const REACTION_META: Record<ReactionType, { label: string; emoji: string }> = {
  respect: { label: "Respect", emoji: "🫡" },
  inspired: { label: "Inspired", emoji: "✨" },
  fire: { label: "Fire", emoji: "🔥" },
  clap: { label: "Bravo", emoji: "👏" },
};

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam", label: "Spam or misleading" },
  { value: "fraud", label: "Suspected fraud or fake achievement" },
  { value: "fake_evidence", label: "Fabricated or stolen evidence" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "impersonation", label: "Impersonation" },
  { value: "other", label: "Something else" },
];

export const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  achievement: "Achievement",
  comment: "Comment",
  profile: "Profile",
  public_figure_claim: "Profile claim",
};

export const VISIBILITY_LABELS: Record<ProfileVisibility, string> = {
  public: "Public",
  followers: "Followers only",
  private: "Private",
};

export const AVATAR_PRESETS: { id: string; label: string; from: string; to: string; ring: string }[] = [
  { id: "violet", label: "Violet", from: "#7c3aed", to: "#c084fc", ring: "#a78bfa" },
  { id: "indigo", label: "Indigo", from: "#4338ca", to: "#818cf8", ring: "#818cf8" },
  { id: "cyan", label: "Cyan", from: "#0e7490", to: "#67e8f9", ring: "#67e8f9" },
  { id: "emerald", label: "Emerald", from: "#047857", to: "#6ee7b7", ring: "#6ee7b7" },
  { id: "amber", label: "Amber", from: "#b45309", to: "#fcd34d", ring: "#fcd34d" },
  { id: "rose", label: "Rose", from: "#be185d", to: "#f9a8d4", ring: "#f9a8d4" },
  { id: "fuchsia", label: "Fuchsia", from: "#a21caf", to: "#f0abfc", ring: "#f0abfc" },
  { id: "slate", label: "Slate", from: "#334155", to: "#94a3b8", ring: "#94a3b8" },
];

export const DEFAULT_AVATAR = "preset:violet";

export function avatarPreset(avatarUrl: string | null | undefined) {
  const id = (avatarUrl ?? "").startsWith("preset:") ? avatarUrl!.slice(7) : "violet";
  return AVATAR_PRESETS.find((p) => p.id === id) ?? AVATAR_PRESETS[0];
}

// Avatar uploads (profile photos) — private storage, magic-byte validated.
export const AVATAR_MAX_BYTES = 4 * 1024 * 1024; // 4 MB
export const AVATAR_ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];
export const AVATAR_STORAGE_PREFIX = "avatars";

// Evidence limits
export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const EVIDENCE_MAX_FILES = 5;
export const EVIDENCE_MAX_LINKS = 5;
export const ALLOWED_EVIDENCE_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const ALLOWED_EVIDENCE_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp"];

// XP & missions
export const MAX_DAILY_MISSION_XP = 75;
export const MAX_WEEKLY_MISSION_XP = 220;
export const DAILY_MISSIONS_PER_DAY = 3;
export const WEEKLY_MISSIONS_PER_WEEK = 2;
export const MAX_SKILLS_PER_ACHIEVEMENT = 4;
export const MAX_ADMIN_ADJUSTMENT = 10_000;
export const MAX_EVIDENCE_LINK_LENGTH = 600;
export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 4000;
export const MAX_BIO_LENGTH = 400;
export const MAX_COMMENT_LENGTH = 800;

export const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;
export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "api",
  "ascend",
  "avatar",
  "avatars",
  "auth",
  "dashboard",
  "login",
  "logout",
  "register",
  "onboarding",
  "settings",
  "notifications",
  "leaderboard",
  "leaderboards",
  "missions",
  "discover",
  "people",
  "search",
  "feed",
  "compare",
  "skills",
  "achievements",
  "achievement",
  "reviews",
  "review",
  "new",
  "me",
  "u",
  "support",
  "help",
  "official",
  "staff",
  "moderator",
  "reviewer",
  "system",
  "root",
  "public",
  "profile",
  "profiles",
  "about",
  "privacy",
  "terms",
  "legal",
]);
