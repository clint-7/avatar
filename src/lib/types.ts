import type { AssessmentScores, XpWeights } from "@/lib/xp";

export type UserRole = "user" | "reviewer" | "moderator" | "admin";

export type AchievementStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "more_evidence_requested"
  | "withdrawn";

export type ReactionType = "respect" | "inspired" | "fire" | "clap";
export type ProfileVisibility = "public" | "followers" | "private";
export type EvidenceKind = "file" | "link";

export type ReviewAction =
  | "ai_assessment"
  | "under_review"
  | "approved"
  | "rejected"
  | "more_evidence_requested"
  | "withdrawn"
  | "resubmitted"
  | "note";

export type ReviewerType = "ai" | "human" | "system";

export type Recommendation =
  | "recommend_approve"
  | "needs_manual_review"
  | "recommend_more_evidence"
  | "recommend_reject";

export type XpKind = "achievement" | "mission" | "admin_adjustment";
export type MissionKind = "daily" | "weekly";
export type MissionStatus = "active" | "completed";
export type ReportTargetType = "achievement" | "comment" | "profile" | "public_figure_claim";
export type ReportReason = "spam" | "fraud" | "harassment" | "fake_evidence" | "impersonation" | "other";
export type ReportStatus = "open" | "reviewing" | "resolved" | "dismissed";
export type CommentStatus = "visible" | "hidden" | "deleted";
export type ClaimStatus = "unclaimed" | "claim_pending" | "claimed_verified";
export type ClaimDecision = "pending" | "approved" | "rejected";
export type ClaimRelationship = "self" | "authorized_representative";

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  countryCode: string | null;
  region: string | null;
  role: UserRole;
  totalXp: number;
  verifiedXp: number;
  level: number;
  onboardingCompleted: boolean;
  isPublic: boolean;
  isSuspended: boolean;
  isDemo: boolean;
  interests: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionUser extends Profile {
  email: string;
}

export interface ProfileSettings {
  profileId: string;
  profileVisibility: ProfileVisibility;
  discoverable: boolean;
  showCountry: boolean;
  showRegion: boolean;
  showSkills: boolean;
  showFollowers: boolean;
  allowComments: boolean;
  allowReactions: boolean;
  allowFollows: boolean;
  notifyFollows: boolean;
  notifyReactions: boolean;
  notifyComments: boolean;
  notifyReviews: boolean;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  sortOrder: number;
  active: boolean;
}

export interface AchievementType {
  id: string;
  categoryId: string;
  slug: string;
  name: string;
  description: string;
  baseXp: number;
  active: boolean;
  sortOrder: number;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  branch: string;
  sortOrder: number;
  active: boolean;
}

export interface UserSkill {
  skillId: string;
  skill: Skill;
  xp: number;
  level: number;
}

export interface AchievementEvidence {
  id: string;
  achievementId: string;
  uploadedBy: string;
  kind: EvidenceKind;
  label: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  linkUrl: string | null;
  createdAt: string;
}

export interface AchievementReview {
  id: string;
  achievementId: string;
  reviewerId: string | null;
  reviewerName: string | null;
  reviewerType: ReviewerType;
  action: ReviewAction;
  scores: AssessmentScores | null;
  weightedScore: number | null;
  recommendation: Recommendation | null;
  confidence: number | null;
  missingEvidence: string[];
  fraudIndicators: FraudIndicator[];
  notes: string;
  createdAt: string;
}

export interface FraudIndicator {
  label: string;
  severity: "low" | "medium" | "high";
  detail?: string;
}

export interface Achievement {
  id: string;
  userId: string;
  categoryId: string;
  achievementTypeId: string;
  title: string;
  description: string;
  completionDate: string;
  status: AchievementStatus;
  isPublic: boolean;
  isProject: boolean;
  xpAwarded: number;
  aiScore: number | null;
  aiRecommendation: Recommendation | null;
  aiConfidence: number | null;
  submittedAt: string;
  underReviewAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  withdrawnAt: string | null;
  updatedAt: string;
}

export interface AchievementWithRelations extends Achievement {
  author: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl" | "level" | "countryCode" | "region" | "isDemo" | "role">;
  category: Category | null;
  achievementType: AchievementType | null;
  skills: Skill[];
  evidence: AchievementEvidence[];
  reviewCount: number;
  reactionCount: number;
  commentCount: number;
}

export interface AchievementDetail extends AchievementWithRelations {
  reviews: AchievementReview[];
  reactions: Record<ReactionType, number>;
  myReaction: ReactionType | null;
  comments: AchievementComment[];
  canViewEvidence: boolean;
  canReview: boolean;
  canEdit: boolean;
  duplicateOf?: string | null;
}

export interface AchievementComment {
  id: string;
  achievementId: string;
  userId: string;
  body: string;
  status: CommentStatus;
  createdAt: string;
  author: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl" | "level" | "isDemo" | "role">;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  countryCode: string | null;
  region: string | null;
  isDemo: boolean;
  verifiedXp: number;
  totalXp: number;
  metricXp: number;
  recentXp: number;
  achievements: number;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface XpEntry {
  id: string;
  userId: string;
  amount: number;
  kind: XpKind;
  sourceId: string | null;
  verified: boolean;
  season: string;
  description: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  actorId: string | null;
  actorUsername: string | null;
  actorAvatarUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface Mission {
  id: string;
  slug: string;
  title: string;
  description: string;
  kind: MissionKind;
  category: string;
  xpReward: number;
  requiresProof: boolean;
  proofHint: string;
  minLevel: number;
  active: boolean;
  sortOrder: number;
}

export interface UserMission {
  id: string;
  mission: Mission;
  periodKey: string;
  status: MissionStatus;
  proofNote: string | null;
  proofLink: string | null;
  completedAt: string | null;
  xpAwarded: number;
}

export interface PublicFigureMilestone {
  id: string;
  title: string;
  description: string;
  periodLabel: string;
  categoryId: string | null;
  estimatedXp: number;
  sortOrder: number;
}

export interface PublicFigureSource {
  id: string;
  title: string;
  url: string;
  publisher: string;
  publishedLabel: string;
}

export interface PublicFigure {
  id: string;
  slug: string;
  name: string;
  headline: string;
  category: string;
  countryCode: string | null;
  bio: string;
  avatarColor: string;
  estimatedXp: number;
  claimStatus: ClaimStatus;
  claimedBy: string | null;
  claimedByUsername: string | null;
  isFeatured: boolean;
  milestones: PublicFigureMilestone[];
  sources: PublicFigureSource[];
  /** Skills are curated estimates: name + estimated level (1–20). */
  skills: { name: string; level: number }[];
}

export interface PublicFigureClaim {
  id: string;
  publicFigureId: string;
  publicFigureName?: string;
  userId: string;
  username?: string;
  relationship: ClaimRelationship;
  statement: string;
  contactEmail: string;
  verificationStatus: ClaimDecision;
  reviewedBy: string | null;
  reviewedAt: string | null;
  adminNotes: string;
  createdAt: string;
}

export interface Report {
  id: string;
  reporterId: string | null;
  reporterUsername: string | null;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolutionNotes: string;
  resolvedBy: string | null;
  createdAt: string;
  updatedAt: string;
  preview?: string;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorUsername: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
}

export interface PlatformSettings {
  xpWeights: XpWeights;
  seasonOverride: string | null;
}

export interface AdminStats {
  users: number;
  newUsers7d: number;
  approvedAchievements: number;
  pendingReviews: number;
  verifiedXpAwarded: number;
  missionXpAwarded: number;
  openReports: number;
  publicFigures: number;
  pendingClaims: number;
  approvals7d: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SkillSummary extends Skill {
  xp: number;
  level: number;
  practitioners: number;
}
