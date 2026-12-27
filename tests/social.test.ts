import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db";
import { ApiError } from "@/server/errors";
import {
  addComment,
  compareUsers,
  createReport,
  deleteComment,
  discoverPeople,
  searchEverything,
  setBlock,
  toggleFollow,
  toggleReaction,
  updateReport,
} from "@/server/services/social";
import { createAchievement, getAchievementDetail } from "@/server/services/achievements";
import { submitReviewDecision } from "@/server/services/reviews";
import { getPublicProfile, updateSettings } from "@/server/services/profiles";
import { getSettings } from "@/server/services/profiles";
import { settingsUpdateSchema } from "@/lib/validation";
import { FULL_SCORES, createTestUser, firstType, resetTestDb } from "./helpers";
import type { SessionUser } from "@/lib/types";

async function expectApiError(promise: Promise<unknown>, status: number, code?: string) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    const api = error as ApiError;
    expect(api.status).toBe(status);
    if (code) expect(api.code).toBe(code);
    return api;
  }
  throw new Error(`Expected ApiError ${status}${code ? ` ${code}` : ""} but the call succeeded`);
}

const DESCRIPTION =
  "I completed a structured twelve-week programme, documented every milestone with dated artefacts, and shipped a final deliverable that was reviewed by two mentors.";

describe("social graph, reactions, comments & moderation", () => {
  let owner: SessionUser;
  let fan: SessionUser;
  let critic: SessionUser;
  let moderator: SessionUser;
  let reviewer: SessionUser;
  let approvedId: string;
  let pendingId: string;

  beforeAll(async () => {
    await resetTestDb();
    owner = await createTestUser({ username: "social_owner", countryCode: "IN", region: "Test Region" });
    fan = await createTestUser({ username: "social_fan", countryCode: "US", region: "Elsewhere" });
    critic = await createTestUser({ username: "social_critic" });
    moderator = await createTestUser({ username: "social_mod", role: "moderator" });
    reviewer = await createTestUser({ username: "social_reviewer", role: "reviewer" });
    const type = await firstType();

    const approved = await createAchievement(owner, {
      title: "Built a solar-powered community library",
      categoryId: type.categoryId,
      achievementTypeId: type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-03-01",
      skillIds: [],
      links: [],
    });
    approvedId = approved.id;
    await submitReviewDecision(reviewer, approvedId, { action: "approve", scores: FULL_SCORES, notes: "Verified." });

    const pending = await createAchievement(owner, {
      title: "Pending private submission for social tests",
      categoryId: type.categoryId,
      achievementTypeId: type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-03-05",
      skillIds: [],
      links: [],
    });
    pendingId = pending.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  it("follows and unfollows, notifies the target, and refuses self-follow", async () => {
    const first = await toggleFollow(fan, "SOCIAL_OWNER", { ip: "127.0.0.1" });
    expect(first).toEqual({ following: true, followersCount: 1 });
    const db = await getDb();
    const note = await db.get<{ type: string; actor_id: string }>(
      "SELECT type, actor_id FROM notifications WHERE user_id = ? AND type = 'new_follower' ORDER BY created_at DESC LIMIT 1",
      [owner.id],
    );
    expect(note).toMatchObject({ type: "new_follower", actor_id: fan.id });
    const audit = await db.get("SELECT id FROM audit_logs WHERE action = 'social.follow' AND target_id = ?", [owner.id]);
    expect(audit).toBeTruthy();

    const profile = await getPublicProfile("social_owner", fan);
    expect(profile?.isFollowing).toBe(true);

    const undone = await toggleFollow(fan, "social_owner");
    expect(undone).toEqual({ following: false, followersCount: 0 });

    await expectApiError(toggleFollow(fan, "social_fan"), 422, "SELF_FOLLOW");
    await expectApiError(toggleFollow(fan, "does_not_exist"), 404, "PROFILE_NOT_FOUND");
  });

  it("reacts to approved public achievements only, toggles off, and never lets owners self-react", async () => {
    await expectApiError(toggleReaction(fan, pendingId, "respect"), 404, "ACHIEVEMENT_NOT_FOUND");
    await expectApiError(toggleReaction(fan, approvedId, "party"), 422, "INVALID_REACTION");
    await expectApiError(toggleReaction(owner, approvedId, "respect"), 422, "SELF_REACTION");

    const on = await toggleReaction(fan, approvedId, "respect");
    expect(on.myReaction).toBe("respect");
    expect(on.reactions.respect).toBe(1);

    // Switching reaction type replaces the previous one.
    const switched = await toggleReaction(fan, approvedId, "fire");
    expect(switched.myReaction).toBe("fire");
    expect(switched.reactions).toEqual({ respect: 0, inspired: 0, fire: 1, clap: 0 });

    const byCritic = await toggleReaction(critic, approvedId, "fire");
    expect(byCritic.reactions.fire).toBe(2);

    // Toggling the same type again removes the reaction.
    const off = await toggleReaction(fan, approvedId, "fire");
    expect(off.myReaction).toBeNull();
    expect(off.reactions.fire).toBe(1);

    const asOwner = await getAchievementDetail(approvedId, owner);
    expect(asOwner?.reactions.fire).toBe(1);

    // A member who disabled reactions cannot receive them.
    const settings = await getSettings(owner.id);
    await updateSettings(owner, { ...settings, allowReactions: false });
    await expectApiError(toggleReaction(fan, approvedId, "clap"), 403, "REACTIONS_DISABLED");
    await updateSettings(owner, { ...settings, allowReactions: true });
  });

  it("adds and deletes comments with owner/moderator rules and respects the allowComments setting", async () => {
    const comment = await addComment(fan, approvedId, "  This is genuinely inspiring work.  ", { ip: "127.0.0.1" });
    expect(comment.body).toBe("This is genuinely inspiring work.");
    expect(comment.status).toBe("visible");
    expect(comment.author.id).toBe(fan.id);

    const db = await getDb();
    const note = await db.get("SELECT id FROM notifications WHERE user_id = ? AND type = 'new_comment'", [owner.id]);
    expect(note).toBeTruthy();

    // Another member cannot delete it, but the author can.
    await expectApiError(deleteComment(critic, comment.id), 403, "FORBIDDEN");
    const second = await addComment(fan, approvedId, "Second comment to be moderated.");
    // A moderator can remove any comment; it disappears from the public thread.
    await deleteComment(moderator, second.id);
    const removed = await db.get<{ status: string }>("SELECT status FROM comments WHERE id = ?", [second.id]);
    expect(removed?.status).toBe("deleted");
    expect((await getAchievementDetail(approvedId, critic))?.comments.some((c) => c.id === second.id)).toBe(false);

    // The author deletes their own comment (soft delete: the row is kept, hidden from threads).
    await deleteComment(fan, comment.id);
    const gone = await db.get<{ status: string }>("SELECT status FROM comments WHERE id = ?", [comment.id]);
    expect(gone?.status).toBe("deleted");
    expect((await getAchievementDetail(approvedId, critic))?.comments.some((c) => c.id === comment.id)).toBe(false);
    await expectApiError(deleteComment(fan, comment.id), 404, "COMMENT_NOT_FOUND");

    // Owner disables comments → new comments refused.
    const settings = await getSettings(owner.id);
    await updateSettings(owner, { ...settings, allowComments: false });
    await expectApiError(addComment(fan, approvedId, "Should be rejected."), 403, "COMMENTS_DISABLED");
    await updateSettings(owner, { ...settings, allowComments: true });

    // Comments on unapproved achievements are impossible.
    await expectApiError(addComment(fan, pendingId, "Sneaky comment"), 404, "ACHIEVEMENT_NOT_FOUND");

    expect(settingsUpdateSchema.safeParse({ ...settings, allowComments: true }).success).toBe(true);
  });

  it("blocks interactions in both directions until unblocked", async () => {
    const c1 = await addComment(fan, approvedId, "Comment before blocking.");
    const blocked = await setBlock(owner, "social_fan", "block");
    expect(blocked.blocked).toBe(true);
    await expectApiError(setBlock(owner, "social_owner", "block"), 422, "SELF_BLOCK");

    // Neither side sees the other's profile content.
    const asOwner = await getPublicProfile("social_fan", owner);
    expect(asOwner?.isBlockedByViewer).toBe(true);
    expect(asOwner?.canViewContent).toBe(false);
    const asFan = await getPublicProfile("social_owner", fan);
    expect(asFan?.hasBlockedViewer).toBe(true);
    expect(asFan?.canViewContent).toBe(false);
    expect(asFan?.achievements).toHaveLength(0);

    await expectApiError(toggleFollow(fan, "social_owner"), 403, "BLOCKED");
    await expectApiError(addComment(fan, approvedId, "Blocked comment."), 403, "BLOCKED");
    await expectApiError(toggleReaction(fan, approvedId, "clap"), 403, "BLOCKED");

    await setBlock(owner, "social_fan", "unblock");
    const restored = await getPublicProfile("social_owner", fan);
    expect(restored?.canViewContent).toBe(true);
    expect(restored?.achievements.length).toBeGreaterThanOrEqual(1);
    void c1;
  });

  it("reports content, blocks duplicate reports, and lets moderators resolve with comment hiding", async () => {
    const comment = await addComment(critic, approvedId, "Reported comment body.");
    await expectApiError(
      createReport(critic, { targetType: "comment", targetId: comment.id, reason: "spam", details: "" }),
      422,
      "SELF_REPORT",
    );
    const { id } = await createReport(fan, { targetType: "comment", targetId: comment.id, reason: "harassment", details: "Mean tone" });
    await expectApiError(
      createReport(fan, { targetType: "comment", targetId: comment.id, reason: "spam", details: "" }),
      409,
      "ALREADY_REPORTED",
    );

    // Regular members and reviewers cannot moderate reports; moderators/admins can.
    await expectApiError(updateReport(fan, id, { status: "resolved", resolutionNotes: "" }), 403, "FORBIDDEN");
    await expectApiError(updateReport(reviewer, id, { status: "resolved", resolutionNotes: "" }), 403, "FORBIDDEN");

    const reviewing = await updateReport(moderator, id, { status: "reviewing", resolutionNotes: "Looking into it." });
    expect(reviewing.status).toBe("reviewing");

    const resolved = await updateReport(moderator, id, {
      status: "resolved",
      resolutionNotes: "Comment violates community guidelines.",
      hideComment: true,
    });
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolvedBy).toBe(moderator.id);
    expect(resolved.resolutionNotes).toMatch(/community guidelines/);

    const db = await getDb();
    const c = await db.get<{ status: string }>("SELECT status FROM comments WHERE id = ?", [comment.id]);
    expect(c?.status).toBe("hidden");
    const detail = await getAchievementDetail(approvedId, fan);
    expect(detail?.comments.some((x) => x.id === comment.id)).toBe(false);
    const audit = await db.get("SELECT id FROM audit_logs WHERE action = 'moderation.report_update' AND target_id = ?", [id]);
    expect(audit).toBeTruthy();

    // Reporting your own achievement is also blocked, and missing targets return 404.
    await expectApiError(createReport(owner, { targetType: "achievement", targetId: approvedId, reason: "other", details: "" }), 422, "SELF_REPORT");
    await expectApiError(createReport(fan, { targetType: "achievement", targetId: "missing", reason: "other", details: "" }), 404, "TARGET_NOT_FOUND");
  });

  it("powers discovery, search and comparison from real data", async () => {
    const discovered = await discoverPeople(fan.id, { q: "social_owner" });
    expect(discovered.items.map((p) => p.profile.username)).toContain("social_owner");
    // A member viewing discovery never sees themselves.
    expect((await discoverPeople(owner.id, { q: "social_owner" })).items.map((p) => p.profile.username)).not.toContain("social_owner");
    // Underscores in usernames are searchable.
    expect(discovered.total).toBeGreaterThanOrEqual(1);

    const results = await searchEverything("solar", fan.id);
    expect(results.achievements.some((a) => a.id === approvedId)).toBe(true);
    const peopleResults = await searchEverything("social_owner", fan.id);
    expect(peopleResults.people.some((p) => p.profile.username === "social_owner")).toBe(true);
    expect((await searchEverything("a", fan.id)).people).toHaveLength(0); // too short → empty

    const { a, b } = await compareUsers(fan, "social_owner", "social_fan");
    expect(a.profile.username).toBe("social_owner");
    expect(b.profile.username).toBe("social_fan");
    expect(a.profile.verifiedXp).toBeGreaterThan(0);
    expect(b.profile.verifiedXp).toBe(0);

    // Private profiles hide content from non-followers.
    const ownerSettings = await getSettings(owner.id);
    const privateSettings = settingsUpdateSchema.parse({ ...ownerSettings, profileVisibility: "private" });
    await updateSettings(owner, privateSettings);
    const hiddenProfile = await getPublicProfile("social_owner", critic);
    expect(hiddenProfile?.canViewContent).toBe(false);
    expect(hiddenProfile?.achievements).toHaveLength(0);
    await updateSettings(owner, settingsUpdateSchema.parse({ ...ownerSettings, profileVisibility: "public" }));
  });
});
