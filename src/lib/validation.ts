import { z } from "zod";
import {
  EVIDENCE_MAX_LINKS,
  MAX_BIO_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_SKILLS_PER_ACHIEVEMENT,
  MAX_TITLE_LENGTH,
  RESERVED_USERNAMES,
  USERNAME_REGEX,
  REACTION_TYPES,
  USER_ROLES,
} from "@/lib/constants";
import { COUNTRIES } from "@/lib/countries";
import { MAX_LEVEL } from "@/lib/levels";
import { isStorableAvatarValue } from "@/lib/avatar";

/** Avatar tokens: illustrated `art:v1:…`, photo `photo:v1:…` or legacy `preset:…`. */
export const avatarTokenSchema = z
  .string()
  .trim()
  .max(400, "Avatar value is too long")
  .refine((v) => isStorableAvatarValue(v), "Choose a valid avatar");

const countryCodes = new Set(COUNTRIES.map((c) => c.code));

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .refine((v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v), "Use at least one letter and one number");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_REGEX, "Username must be 3–20 characters: lowercase letters, numbers or underscores")
  .refine((v) => !RESERVED_USERNAMES.has(v), "That username is reserved");

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long"),
  acceptTerms: z.boolean().refine((v) => v === true, "You must accept the terms to continue"),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordSchema,
});

export const updatePasswordSchema = z.object({ password: passwordSchema });

export const onboardingSchema = z.object({
  username: usernameSchema,
  displayName: z.string().trim().min(2, "Display name must be at least 2 characters").max(60),
  bio: z.string().trim().max(MAX_BIO_LENGTH, `Bio must be at most ${MAX_BIO_LENGTH} characters`).default(""),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || countryCodes.has(v), "Choose a valid country")
    .optional()
    .default(""),
  region: z.string().trim().max(80).optional().default(""),
  avatarUrl: avatarTokenSchema.optional(),
  skillIds: z.array(z.string().min(1).max(40)).max(10, "Pick up to 10 skills").default([]),
  interests: z.array(z.string().min(1).max(40)).max(8).default([]),
});

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  bio: z.string().trim().max(MAX_BIO_LENGTH),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || countryCodes.has(v), "Choose a valid country"),
  region: z.string().trim().max(80),
  avatarUrl: avatarTokenSchema,
});

export const avatarIllustratedSchema = z.object({
  mode: z.literal("illustrated"),
  config: z.object({
    skin: z.string().min(1).max(40),
    hair: z.string().min(1).max(40),
    hairColor: z.string().min(1).max(40),
    outfit: z.string().min(1).max(40),
    accessory: z.string().min(1).max(40),
    background: z.string().min(1).max(40),
    frame: z.string().min(1).max(40),
    effect: z.string().min(1).max(40),
  }),
});

export const avatarPhotoStyleSchema = z.object({
  mode: z.literal("photo"),
  frame: z.string().min(1).max(40),
  effect: z.string().min(1).max(40),
});

export const avatarSaveSchema = z.discriminatedUnion("mode", [avatarIllustratedSchema, avatarPhotoStyleSchema]);

export const settingsUpdateSchema = z.object({
  profileVisibility: z.enum(["public", "followers", "private"]),
  discoverable: z.boolean(),
  showCountry: z.boolean(),
  showRegion: z.boolean(),
  showSkills: z.boolean(),
  showFollowers: z.boolean(),
  allowComments: z.boolean(),
  allowReactions: z.boolean(),
  allowFollows: z.boolean(),
  notifyFollows: z.boolean(),
  notifyReactions: z.boolean(),
  notifyComments: z.boolean(),
  notifyReviews: z.boolean(),
});

const pastOrPresentDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD date format")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "Enter a real calendar date");

export const evidenceLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .max(600, "Link is too long")
    .url("Enter a valid http(s) URL")
    .refine((v) => /^https?:\/\//i.test(v), "Only http and https links are allowed"),
  label: z.string().trim().max(80).optional().default(""),
});

export const achievementCreateSchema = z.object({
  title: z.string().trim().min(5, "Give your achievement a clear title (at least 5 characters)").max(MAX_TITLE_LENGTH),
  categoryId: z.string().trim().min(1, "Choose a category"),
  achievementTypeId: z.string().trim().min(1, "Choose an achievement type"),
  description: z
    .string()
    .trim()
    .min(40, "Describe what you did, how you did it and the outcome (at least 40 characters)")
    .max(MAX_DESCRIPTION_LENGTH),
  completionDate: pastOrPresentDate,
  skillIds: z.array(z.string().min(1).max(40)).max(MAX_SKILLS_PER_ACHIEVEMENT, "Tag up to 4 skills").default([]),
  isProject: z.boolean().optional().default(false),
  links: z.array(evidenceLinkSchema).max(EVIDENCE_MAX_LINKS, "Up to 5 links are allowed").optional().default([]),
});

export const achievementActionSchema = z.object({
  action: z.enum(["withdraw", "resubmit", "toggle_project"]),
});

export const reviewActionSchema = z.object({
  action: z.enum(["start_review", "approve", "reject", "request_evidence", "rerun_ai", "note"]),
  scores: z
    .object({
      difficulty: z.number().min(0).max(100),
      impact: z.number().min(0).max(100),
      consistency: z.number().min(0).max(100),
      originality: z.number().min(0).max(100),
      evidence_quality: z.number().min(0).max(100),
    })
    .optional(),
  notes: z.string().trim().max(2000).optional().default(""),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1, "Write a comment first").max(MAX_COMMENT_LENGTH, `Comments are limited to ${MAX_COMMENT_LENGTH} characters`),
});

export const reactionSchema = z.object({ type: z.enum(REACTION_TYPES as [string, ...string[]]) });

export const followSchema = z.object({ username: z.string().trim().toLowerCase() });
export const blockSchema = z.object({ username: z.string().trim().toLowerCase(), action: z.enum(["block", "unblock"]) });

export const reportSchema = z.object({
  targetType: z.enum(["achievement", "comment", "profile", "public_figure_claim"]),
  targetId: z.string().min(1).max(80),
  reason: z.enum(["spam", "fraud", "harassment", "fake_evidence", "impersonation", "other"]),
  details: z.string().trim().max(1000).optional().default(""),
});

export const claimSchema = z.object({
  relationship: z.enum(["self", "authorized_representative"]),
  statement: z.string().trim().min(20, "Tell us briefly how you can verify this claim (at least 20 characters)").max(1000),
  contactEmail: emailSchema,
});

export const missionCompleteSchema = z.object({
  userMissionId: z.string().min(1).max(80),
  proofNote: z.string().trim().max(1000).optional().default(""),
  proofLink: z
    .string()
    .trim()
    .max(600)
    .optional()
    .default("")
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Proof link must start with http:// or https://"),
});

export const xpAdjustSchema = z.object({
  userId: z.string().min(1),
  amount: z.number().int("Enter a whole number").min(-10000).max(10000).refine((v) => v !== 0, "Amount cannot be zero"),
  reason: z.string().trim().min(5, "Explain the reason for this adjustment (audit log)").max(500),
});

export const adminUserUpdateSchema = z.object({
  role: z.enum(USER_ROLES as [string, ...string[]]).optional(),
  suspended: z.boolean().optional(),
});

export const xpWeightsSchema = z.object({
  difficulty: z.number().min(0).max(100),
  impact: z.number().min(0).max(100),
  consistency: z.number().min(0).max(100),
  originality: z.number().min(0).max(100),
  evidence_quality: z.number().min(0).max(100),
});

export const xpConfigSchema = z.object({
  xpWeights: xpWeightsSchema,
});

export const thresholdRowSchema = z.object({
  level: z.number().int().min(1).max(MAX_LEVEL),
  xpRequired: z.number().int().min(0).max(100_000_000),
});
export const thresholdsSchema = z.object({ thresholds: z.array(thresholdRowSchema).length(MAX_LEVEL) });

export const achievementTypeUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  baseXp: z.number().int().min(10).max(10_000).optional(),
  active: z.boolean().optional(),
});

export const achievementTypeCreateSchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().default(""),
  baseXp: z.number().int().min(10).max(10_000),
});

export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color").optional(),
  icon: z.string().trim().max(40).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export const skillUpsertSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,40}$/, "Skill id must be lowercase letters, numbers or dashes")
    .optional(),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional().default(""),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color").optional().default("#a78bfa"),
  branch: z.string().trim().min(2).max(40).optional().default("general"),
  active: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

export const missionUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{3,50}$/, "Slug must be lowercase letters, numbers or dashes")
    .optional(),
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(500),
  kind: z.enum(["daily", "weekly"]),
  category: z.string().trim().min(2).max(40),
  xpReward: z.number().int().min(1).max(120),
  requiresProof: z.boolean(),
  proofHint: z.string().trim().max(300).optional().default(""),
  minLevel: z.number().int().min(1).max(100).optional().default(1),
  active: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

export const reportUpdateSchema = z.object({
  status: z.enum(["open", "reviewing", "resolved", "dismissed"]),
  resolutionNotes: z.string().trim().max(1000).optional().default(""),
  hideComment: z.boolean().optional(),
});

export const claimDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  adminNotes: z.string().trim().max(1000).optional().default(""),
});

export const publicFigureMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().min(5).max(800),
  periodLabel: z.string().trim().min(2).max(40),
  categoryId: z.string().trim().max(40).nullable().optional(),
  estimatedXp: z.number().int().min(0).max(500_000),
});

export const publicFigureSourceSchema = z.object({
  title: z.string().trim().min(2).max(200),
  url: z.string().trim().url().refine((v) => /^https?:\/\//i.test(v), "Only http(s) URLs"),
  publisher: z.string().trim().max(100).optional().default(""),
  publishedLabel: z.string().trim().max(60).optional().default(""),
});

export const publicFigureSkillSchema = z.object({
  name: z.string().trim().min(2).max(60),
  level: z.number().int().min(1).max(20),
});

export const publicFigureUpsertSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,60}$/, "Slug must be lowercase letters, numbers or dashes")
    .optional(),
  headline: z.string().trim().min(2).max(140),
  category: z.string().trim().min(2).max(40),
  countryCode: z.string().trim().max(2).optional().default(""),
  bio: z.string().trim().min(20).max(2000),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#7c3aed"),
  isFeatured: z.boolean().optional().default(false),
  skills: z.array(publicFigureSkillSchema).max(12).optional().default([]),
  milestones: z.array(publicFigureMilestoneSchema).max(30).optional().default([]),
  sources: z.array(publicFigureSourceSchema).max(30).optional().default([]),
});

export const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", { error: "Type DELETE to confirm" }),
  password: z.string().max(128).optional().default(""),
});
