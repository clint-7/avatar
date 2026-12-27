import type {
  Achievement,
  AchievementComment,
  AchievementEvidence,
  AchievementReview,
  AchievementType,
  AuditLog,
  Category,
  ClaimDecision,
  ClaimRelationship,
  ClaimStatus,
  CommentStatus,
  FraudIndicator,
  Mission,
  MissionKind,
  Notification,
  Profile,
  ProfileSettings,
  ProfileVisibility,
  PublicFigure,
  PublicFigureClaim,
  PublicFigureMilestone,
  PublicFigureSource,
  ReactionType,
  Report,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  ReviewAction,
  ReviewerType,
  Recommendation,
  Skill,
  UserRole,
  XpEntry,
  XpKind,
  AchievementStatus,
} from "@/lib/types";
import type { AssessmentScores } from "@/lib/xp";
import { parseJson, toBool } from "./db/types";

export type Row = Record<string, unknown>;

export const s = (r: Row, key: string): string => String(r[key] ?? "");
export const sn = (r: Row, key: string): string | null => (r[key] === null || r[key] === undefined ? null : String(r[key]));
export const n = (r: Row, key: string): number => Number(r[key] ?? 0);
export const nn = (r: Row, key: string): number | null => (r[key] === null || r[key] === undefined ? null : Number(r[key]));
export const b = (r: Row, key: string): boolean => toBool(r[key]);

export function mapProfile(r: Row): Profile {
  return {
    id: s(r, "id"),
    username: s(r, "username"),
    displayName: s(r, "display_name"),
    bio: s(r, "bio"),
    avatarUrl: s(r, "avatar_url"),
    countryCode: sn(r, "country_code"),
    region: sn(r, "region"),
    role: s(r, "role") as UserRole,
    totalXp: n(r, "total_xp"),
    verifiedXp: n(r, "verified_xp"),
    level: n(r, "level"),
    onboardingCompleted: b(r, "onboarding_completed"),
    isPublic: b(r, "is_public"),
    isSuspended: b(r, "is_suspended"),
    isDemo: b(r, "is_demo"),
    interests: parseJson<string[]>(r.interests, []),
    createdAt: s(r, "created_at"),
    updatedAt: s(r, "updated_at"),
  };
}

export function mapSettings(r: Row): ProfileSettings {
  return {
    profileId: s(r, "profile_id"),
    profileVisibility: s(r, "profile_visibility") as ProfileVisibility,
    discoverable: b(r, "discoverable"),
    showCountry: b(r, "show_country"),
    showRegion: b(r, "show_region"),
    showSkills: b(r, "show_skills"),
    showFollowers: b(r, "show_followers"),
    allowComments: b(r, "allow_comments"),
    allowReactions: b(r, "allow_reactions"),
    allowFollows: b(r, "allow_follows"),
    notifyFollows: b(r, "notify_follows"),
    notifyReactions: b(r, "notify_reactions"),
    notifyComments: b(r, "notify_comments"),
    notifyReviews: b(r, "notify_reviews"),
  };
}

export function mapCategory(r: Row): Category {
  return {
    id: s(r, "id"),
    name: s(r, "name"),
    description: s(r, "description"),
    icon: s(r, "icon"),
    color: s(r, "color"),
    sortOrder: n(r, "sort_order"),
    active: b(r, "active"),
  };
}

export function mapAchievementType(r: Row): AchievementType {
  return {
    id: s(r, "id"),
    categoryId: s(r, "category_id"),
    slug: s(r, "slug"),
    name: s(r, "name"),
    description: s(r, "description"),
    baseXp: n(r, "base_xp"),
    active: b(r, "active"),
    sortOrder: n(r, "sort_order"),
  };
}

export function mapSkill(r: Row): Skill {
  return {
    id: s(r, "id"),
    name: s(r, "name"),
    description: s(r, "description"),
    icon: s(r, "icon"),
    color: s(r, "color"),
    branch: s(r, "branch"),
    sortOrder: n(r, "sort_order"),
    active: b(r, "active"),
  };
}

export function mapEvidence(r: Row): AchievementEvidence {
  return {
    id: s(r, "id"),
    achievementId: s(r, "achievement_id"),
    uploadedBy: s(r, "uploaded_by"),
    kind: s(r, "kind") === "link" ? "link" : "file",
    label: s(r, "label"),
    fileName: sn(r, "file_name"),
    mimeType: sn(r, "mime_type"),
    sizeBytes: nn(r, "size_bytes"),
    linkUrl: sn(r, "link_url"),
    createdAt: s(r, "created_at"),
  };
}

export function mapReview(r: Row): AchievementReview {
  return {
    id: s(r, "id"),
    achievementId: s(r, "achievement_id"),
    reviewerId: sn(r, "reviewer_id"),
    reviewerName: sn(r, "reviewer_name"),
    reviewerType: s(r, "reviewer_type") as ReviewerType,
    action: s(r, "action") as ReviewAction,
    scores: parseJson<AssessmentScores | null>(r.scores, null),
    weightedScore: nn(r, "weighted_score"),
    recommendation: sn(r, "recommendation") as Recommendation | null,
    confidence: nn(r, "confidence"),
    missingEvidence: parseJson<string[]>(r.missing_evidence, []),
    fraudIndicators: parseJson<FraudIndicator[]>(r.fraud_indicators, []),
    notes: s(r, "notes"),
    createdAt: s(r, "created_at"),
  };
}

export function mapAchievement(r: Row): Achievement {
  return {
    id: s(r, "id"),
    userId: s(r, "user_id"),
    categoryId: s(r, "category_id"),
    achievementTypeId: s(r, "achievement_type_id"),
    title: s(r, "title"),
    description: s(r, "description"),
    completionDate: s(r, "completion_date"),
    status: s(r, "status") as AchievementStatus,
    isPublic: b(r, "is_public"),
    isProject: b(r, "is_project"),
    xpAwarded: n(r, "xp_awarded"),
    aiScore: nn(r, "ai_score"),
    aiRecommendation: sn(r, "ai_recommendation") as Recommendation | null,
    aiConfidence: nn(r, "ai_confidence"),
    submittedAt: s(r, "submitted_at"),
    underReviewAt: sn(r, "under_review_at"),
    approvedAt: sn(r, "approved_at"),
    rejectedAt: sn(r, "rejected_at"),
    withdrawnAt: sn(r, "withdrawn_at"),
    updatedAt: s(r, "updated_at"),
  };
}

export function mapNotification(r: Row): Notification {
  return {
    id: s(r, "id"),
    userId: s(r, "user_id"),
    type: s(r, "type"),
    title: s(r, "title"),
    body: s(r, "body"),
    link: sn(r, "link"),
    actorId: sn(r, "actor_id"),
    actorUsername: sn(r, "actor_username"),
    actorAvatarUrl: sn(r, "actor_avatar_url"),
    readAt: sn(r, "read_at"),
    createdAt: s(r, "created_at"),
  };
}

export function mapXpEntry(r: Row): XpEntry {
  return {
    id: s(r, "id"),
    userId: s(r, "user_id"),
    amount: n(r, "amount"),
    kind: s(r, "kind") as XpKind,
    sourceId: sn(r, "source_id"),
    verified: b(r, "verified"),
    season: s(r, "season"),
    description: s(r, "description"),
    createdAt: s(r, "created_at"),
  };
}

export function mapSkillSummaryFields(r: Row) {
  return {
    id: s(r, "id"),
    name: s(r, "name"),
    description: s(r, "description"),
    icon: s(r, "icon"),
    color: s(r, "color"),
    branch: s(r, "branch"),
    sortOrder: n(r, "sort_order"),
    active: b(r, "active"),
  };
}

export function mapMission(r: Row): Mission {
  return {
    id: s(r, "id"),
    slug: s(r, "slug"),
    title: s(r, "title"),
    description: s(r, "description"),
    kind: s(r, "kind") as MissionKind,
    category: s(r, "category"),
    xpReward: n(r, "xp_reward"),
    requiresProof: b(r, "requires_proof"),
    proofHint: s(r, "proof_hint"),
    minLevel: n(r, "min_level"),
    active: b(r, "active"),
    sortOrder: n(r, "sort_order"),
  };
}

export function mapPublicFigureBase(r: Row): Omit<PublicFigure, "milestones" | "sources"> {
  return {
    id: s(r, "id"),
    slug: s(r, "slug"),
    name: s(r, "name"),
    headline: s(r, "headline"),
    category: s(r, "category"),
    countryCode: sn(r, "country_code"),
    bio: s(r, "bio"),
    avatarColor: s(r, "avatar_color"),
    estimatedXp: n(r, "estimated_xp"),
    claimStatus: s(r, "claim_status") as ClaimStatus,
    claimedBy: sn(r, "claimed_by"),
    claimedByUsername: sn(r, "claimed_by_username"),
    isFeatured: b(r, "is_featured"),
    skills: parseJson<{ name: string; level: number }[]>(r.skills, []),
  };
}

export function mapMilestone(r: Row): PublicFigureMilestone {
  return {
    id: s(r, "id"),
    title: s(r, "title"),
    description: s(r, "description"),
    periodLabel: s(r, "period_label"),
    categoryId: sn(r, "category_id"),
    estimatedXp: n(r, "estimated_xp"),
    sortOrder: n(r, "sort_order"),
  };
}

export function mapSource(r: Row): PublicFigureSource {
  return {
    id: s(r, "id"),
    title: s(r, "title"),
    url: s(r, "url"),
    publisher: s(r, "publisher"),
    publishedLabel: s(r, "published_label"),
  };
}

export function mapClaim(r: Row): PublicFigureClaim {
  return {
    id: s(r, "id"),
    publicFigureId: s(r, "public_figure_id"),
    publicFigureName: sn(r, "public_figure_name") ?? undefined,
    userId: s(r, "user_id"),
    username: sn(r, "username") ?? undefined,
    relationship: s(r, "relationship") as ClaimRelationship,
    statement: s(r, "statement"),
    contactEmail: s(r, "contact_email"),
    verificationStatus: s(r, "verification_status") as ClaimDecision,
    reviewedBy: sn(r, "reviewed_by"),
    reviewedAt: sn(r, "reviewed_at"),
    adminNotes: s(r, "admin_notes"),
    createdAt: s(r, "created_at"),
  };
}

export function mapReport(r: Row): Report {
  return {
    id: s(r, "id"),
    reporterId: sn(r, "reporter_id"),
    reporterUsername: sn(r, "reporter_username"),
    targetType: s(r, "target_type") as ReportTargetType,
    targetId: s(r, "target_id"),
    reason: s(r, "reason") as ReportReason,
    details: s(r, "details"),
    status: s(r, "status") as ReportStatus,
    resolutionNotes: s(r, "resolution_notes"),
    resolvedBy: sn(r, "resolved_by"),
    createdAt: s(r, "created_at"),
    updatedAt: s(r, "updated_at"),
    preview: sn(r, "preview") ?? undefined,
  };
}

export function mapAuditLog(r: Row): AuditLog {
  return {
    id: s(r, "id"),
    actorId: sn(r, "actor_id"),
    actorUsername: sn(r, "actor_username"),
    actorRole: sn(r, "actor_role"),
    action: s(r, "action"),
    targetType: sn(r, "target_type"),
    targetId: sn(r, "target_id"),
    metadata: parseJson<Record<string, unknown>>(r.metadata, {}),
    ip: sn(r, "ip"),
    createdAt: s(r, "created_at"),
  };
}

export function mapComment(r: Row): AchievementComment {
  return {
    id: s(r, "id"),
    achievementId: s(r, "achievement_id"),
    userId: s(r, "user_id"),
    body: s(r, "body"),
    status: s(r, "status") as CommentStatus,
    createdAt: s(r, "created_at"),
    author: {
      id: s(r, "user_id"),
      username: s(r, "author_username"),
      displayName: s(r, "author_display_name"),
      avatarUrl: s(r, "author_avatar_url"),
      level: n(r, "author_level"),
      isDemo: b(r, "author_is_demo"),
      role: s(r, "author_role") as UserRole,
    },
  };
}

export type { ReactionType };
