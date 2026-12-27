import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb, withTransaction } from "@/server/db";
import { ApiError } from "@/server/errors";
import { DEFAULT_XP_WEIGHTS, calculateXp, seasonKey, weightedScore } from "@/lib/xp";
import { generateLevelThresholds } from "@/lib/levels";
import { createAchievement } from "@/server/services/achievements";
import { submitReviewDecision } from "@/server/services/reviews";
import { applyLedgerEntry } from "@/server/services/xp";
import {
  generateLeaderboardSnapshots,
  getLeaderboard,
  getUserRankSummary,
  listLeaderboardCountries,
  listLeaderboardRegions,
  listLeaderboardSnapshots,
  normalizeLeaderboardQuery,
} from "@/server/services/leaderboards";
import {
  decideClaim,
  getPublicFigureBySlug,
  listClaims,
  listPublicFigures,
  submitClaim,
} from "@/server/services/public-figures";
import {
  adminUpdateUser,
  createAchievementType,
  getAdminStats,
  listAuditLogs,
  listUsers,
  updateCategory,
  updateLevelThresholds,
  updateXpConfig,
  upsertMission,
  upsertPublicFigure,
  upsertSkill,
} from "@/server/services/admin";
import { publicFigureUpsertSchema } from "@/lib/validation";
import { FULL_SCORES, createTestUser, firstType, resetTestDb } from "./helpers";

/** True when at least one audit row has the given actor username. */
async function db_hasAuditActor(username: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.get("SELECT id FROM audit_logs WHERE actor_username = ? LIMIT 1", [username]);
  return Boolean(row);
}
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

describe("leaderboards", () => {
  let admin: SessionUser;
  let reviewer: SessionUser;
  let alice: SessionUser;
  let bob: SessionUser;
  let carol: SessionUser;
  let dave: SessionUser;
  let type: { categoryId: string; typeId: string; baseXp: number };
  let aliceFirst = 0;
  let aliceSecond = 0;
  let bobXp = 0;
  let carolXp = 0;

  async function approve(user: SessionUser, title: string, opts: { categoryId?: string; achievementTypeId?: string } = {}) {
    const { id } = await createAchievement(user, {
      title,
      categoryId: opts.categoryId ?? type.categoryId,
      achievementTypeId: opts.achievementTypeId ?? type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-04-01",
      skillIds: [],
      links: [],
    });
    const decision = await submitReviewDecision(reviewer, id, { action: "approve", scores: FULL_SCORES, notes: "Verified." });
    return decision.xpAwarded ?? 0;
  }

  beforeAll(async () => {
    await resetTestDb();
    admin = await createTestUser({ username: "lb_admin", role: "admin" });
    reviewer = await createTestUser({ username: "lb_reviewer", role: "reviewer" });
    alice = await createTestUser({ username: "lb_alice", countryCode: "IN", region: "South" });
    bob = await createTestUser({ username: "lb_bob", countryCode: "IN", region: "South" });
    carol = await createTestUser({ username: "lb_carol", countryCode: "US", region: "West" });
    dave = await createTestUser({ username: "lb_dave", countryCode: "IN", region: "South", isPublic: false });
    type = await firstType();

    aliceFirst = await approve(alice, "Leaderboard achievement one for Alice");
    aliceSecond = await approve(alice, "Leaderboard achievement two for Alice");
    bobXp = await approve(bob, "Leaderboard achievement one for Bob");
    carolXp = await approve(carol, "Leaderboard achievement one for Carol");
    await approve(dave, "Leaderboard achievement for hidden Dave");
  });

  afterAll(async () => {
    await closeDb();
  });

  it("normalizes query parameters defensively", () => {
    const q = normalizeLeaderboardQuery({ scope: "bogus", period: "weekly", metric: "total", page: "-3", pageSize: "9999" });
    expect(q.scope).toBe("global");
    expect(q.period).toBe("weekly");
    expect(q.metric).toBe("total");
    expect(q.page).toBe(1);
    expect(q.pageSize).toBeLessThanOrEqual(100);
  });

  it("ranks by verified XP by default, excludes private profiles, and separates total XP", async () => {
    expect(aliceFirst).toBe(80);
    expect(aliceSecond).toBe(80);
    expect(bobXp).toBe(80);
    expect(carolXp).toBe(80);

    // Unverified mission XP boosts Bob's total but must NOT change the verified ranking.
    await withTransaction((tx) =>
      applyLedgerEntry(tx, {
        userId: bob.id,
        amount: 500,
        kind: "mission",
        sourceId: "lb-bonus",
        idempotencyKey: "mission:lb-bonus",
        verified: false,
        description: "Provisional bonus",
      }),
    );

    const verified = await getLeaderboard({ scope: "global", period: "all", metric: "verified" });
    expect(verified.entries.map((e) => e.username)).toEqual(["lb_alice", "lb_bob", "lb_carol"]); // tied on 80; alice has 160
    expect(verified.entries[0]).toMatchObject({ rank: 1, username: "lb_alice", verifiedXp: 160, totalXp: 160, metricXp: 160, achievements: 2 });
    expect(verified.entries[1]).toMatchObject({ rank: 2, username: "lb_bob", verifiedXp: 80, totalXp: 580, metricXp: 80 });
    expect(verified.entries.map((e) => e.username)).not.toContain("lb_dave"); // private profile
    expect(verified.entries.map((e) => e.username)).not.toContain("lb_admin"); // zero XP members are not ranked

    const total = await getLeaderboard({ scope: "global", period: "all", metric: "total" });
    expect(total.entries.map((e) => e.username)).toEqual(["lb_bob", "lb_alice", "lb_carol"]);
    expect(total.entries[0]).toMatchObject({ username: "lb_bob", metricXp: 580, totalXp: 580, verifiedXp: 80 });
  });

  it("supports country, region and category scopes", async () => {
    const india = await getLeaderboard({ scope: "country", scopeKey: "in", period: "all" });
    expect(india.entries.map((e) => e.username)).toEqual(["lb_alice", "lb_bob"]);
    expect(india.entries.every((e) => e.countryCode === "IN")).toBe(true);

    const us = await getLeaderboard({ scope: "country", scopeKey: "US", period: "all" });
    expect(us.entries.map((e) => e.username)).toEqual(["lb_carol"]);

    const south = await getLeaderboard({ scope: "region", scopeKey: "South", period: "all" });
    expect(south.entries.map((e) => e.username)).toEqual(["lb_alice", "lb_bob"]);

    const category = await getLeaderboard({ scope: "category", scopeKey: type.categoryId, period: "all" });
    expect(category.entries.map((e) => e.username)).toEqual(["lb_alice", "lb_bob", "lb_carol"]);
    expect(category.entries[0].metricXp).toBe(160);
    expect(category.entries[1].metricXp).toBe(80);

    // Unknown / missing scope keys return an empty board rather than the global one.
    expect((await getLeaderboard({ scope: "country", scopeKey: null, period: "all" })).entries).toHaveLength(0);
    expect((await getLeaderboard({ scope: "category", scopeKey: "missing", period: "all" })).entries).toHaveLength(0);

    const countries = await listLeaderboardCountries();
    expect(countries.find((c) => c.countryCode === "IN")?.members).toBe(2);
    expect(countries.find((c) => c.countryCode === "US")?.members).toBe(1);
    const regions = await listLeaderboardRegions();
    expect(regions.find((r) => r.region === "South")?.members).toBe(2);
  });

  it("computes weekly and monthly boards from the ledger window with verified XP only", async () => {
    const weekly = await getLeaderboard({ scope: "global", period: "weekly", metric: "verified" });
    expect(weekly.entries.map((e) => e.username)).toEqual(["lb_alice", "lb_bob", "lb_carol"]);
    expect(weekly.entries[0].metricXp).toBe(160);
    expect(weekly.entries[1].metricXp).toBe(80); // mission XP filtered out of the verified window

    const weeklyTotal = await getLeaderboard({ scope: "global", period: "weekly", metric: "total" });
    expect(weeklyTotal.entries[0]).toMatchObject({ username: "lb_bob", metricXp: 580 });

    const monthly = await getLeaderboard({ scope: "global", period: "monthly", metric: "verified" });
    expect(monthly.entries[0].metricXp).toBe(160);

    // Entries older than the window drop out of weekly/monthly boards but stay on the all-time board.
    // (The ledger is append-only, so instead of back-dating rows we append an entry with an explicit past timestamp.)
    const eve = await createTestUser({ username: "lb_eve", countryCode: "IN", region: "South" });
    const longAgo = new Date(Date.now() - 40 * 86_400_000).toISOString();
    await withTransaction((tx) =>
      applyLedgerEntry(tx, {
        userId: eve.id,
        amount: 120,
        kind: "achievement",
        sourceId: "lb-eve-old",
        idempotencyKey: "achievement:lb-eve-old",
        verified: true,
        at: longAgo,
      }),
    );
    const weeklyAfter = await getLeaderboard({ scope: "global", period: "weekly", metric: "verified" });
    expect(weeklyAfter.entries.map((e) => e.username)).not.toContain("lb_eve");
    const monthlyAfter = await getLeaderboard({ scope: "global", period: "monthly", metric: "verified" });
    expect(monthlyAfter.entries.map((e) => e.username)).not.toContain("lb_eve");
    const allTime = await getLeaderboard({ scope: "global", period: "all" });
    expect(allTime.entries.map((e) => e.username)).toEqual(["lb_alice", "lb_eve", "lb_bob", "lb_carol"]);
    // Season board only counts entries from the current quarter (Eve's past entry only counts if it landed in the same quarter).
    const season = await getLeaderboard({ scope: "global", period: "season", metric: "verified" });
    if (seasonKey(new Date(longAgo)) === seasonKey()) {
      expect(season.entries.map((e) => e.username)).toContain("lb_eve");
    } else {
      expect(season.entries.map((e) => e.username)).not.toContain("lb_eve");
    }
    expect(season.entries.map((e) => e.username)).toContain("lb_alice");
    // Clean up Eve so the later pagination / rank tests keep their expected totals.
    const db = await getDb();
    await db.run("INSERT INTO ledger_delete_guard (id) VALUES (1)");
    try {
      await db.run("DELETE FROM xp_ledger WHERE user_id = ?", [eve.id]);
    } finally {
      await db.run("DELETE FROM ledger_delete_guard");
    }
    await db.run("DELETE FROM profiles WHERE id = ?", [eve.id]);
  });

  it("paginates with stable ranks and hides suspended members", async () => {
    const page1 = await getLeaderboard({ scope: "global", period: "all", page: 1, pageSize: 1 });
    expect(page1.total).toBe(3);
    expect(page1.entries).toHaveLength(1);
    expect(page1.entries[0]).toMatchObject({ rank: 1, username: "lb_alice" });
    const page2 = await getLeaderboard({ scope: "global", period: "all", page: 2, pageSize: 1 });
    expect(page2.entries[0]).toMatchObject({ rank: 2, username: "lb_bob" });
    const page9 = await getLeaderboard({ scope: "global", period: "all", page: 9, pageSize: 1 });
    expect(page9.entries).toHaveLength(0);

    await adminUpdateUser(admin, carol.id, { suspended: true });
    const withoutCarol = await getLeaderboard({ scope: "global", period: "all" });
    expect(withoutCarol.entries.map((e) => e.username)).not.toContain("lb_carol");
    await adminUpdateUser(admin, carol.id, { suspended: false });
  });

  it("summarises a member's ranks and stores leaderboard snapshots", async () => {
    const summary = await getUserRankSummary(alice.id);
    expect(summary?.globalVerified).toMatchObject({ rank: 1, totalRanked: 3 });
    expect(summary?.globalTotal).toMatchObject({ rank: 2, totalRanked: 3 });
    expect(summary?.countryVerified).toMatchObject({ rank: 1, totalRanked: 2 });
    expect(summary?.regionVerified).toMatchObject({ rank: 1, totalRanked: 2 });
    expect((await getUserRankSummary(dave.id))?.globalVerified.rank).toBeNull();

    const created = await generateLeaderboardSnapshots(admin.id);
    expect(created).toBeGreaterThan(0);
    const snapshots = await listLeaderboardSnapshots(50);
    expect(snapshots.length).toBeGreaterThan(0);
    expect(snapshots[0].entries.length).toBeGreaterThan(0);
  });
});

describe("admin economy, taxonomy, public figures & claims", () => {
  let admin: SessionUser;
  let reviewer: SessionUser;
  let member: SessionUser;
  let other: SessionUser;
  let type: { categoryId: string; typeId: string; baseXp: number };

  beforeAll(async () => {
    await resetTestDb();
    admin = await createTestUser({ username: "adm_admin", role: "admin" });
    reviewer = await createTestUser({ username: "adm_reviewer", role: "reviewer" });
    member = await createTestUser({ username: "adm_member", countryCode: "NG" });
    other = await createTestUser({ username: "adm_other", countryCode: "NG" });
    type = await firstType();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("updates XP weights transactionally, validates them, audits, and applies them to the next review", async () => {
    await expectApiError(
      updateXpConfig(admin, { ...DEFAULT_XP_WEIGHTS, difficulty: DEFAULT_XP_WEIGHTS.difficulty + 5 }),
      422,
      "INVALID_WEIGHTS",
    );
    const custom = { difficulty: 40, impact: 20, consistency: 10, originality: 20, evidence_quality: 10 };
    const saved = await updateXpConfig(admin, custom);
    expect(saved.xpWeights).toEqual(custom);

    const db = await getDb();
    const audit = await db.get("SELECT id FROM audit_logs WHERE action = 'admin.xp_config' ORDER BY created_at DESC LIMIT 1");
    expect(audit).toBeTruthy();

    const { id } = await createAchievement(member, {
      title: "Achievement scored under custom weights",
      categoryId: type.categoryId,
      achievementTypeId: type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-05-01",
      skillIds: [],
      links: [],
    });
    const decision = await submitReviewDecision(reviewer, id, { action: "approve", scores: FULL_SCORES });
    // 80 across the board → 80 either way; vary scores to prove weights are read.
    const varied = { difficulty: 100, impact: 50, consistency: 50, originality: 50, evidence_quality: 50 };
    const second = await createAchievement(member, {
      title: "Second achievement under custom weights",
      categoryId: type.categoryId,
      achievementTypeId: type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-05-02",
      skillIds: [],
      links: [],
    });
    const decision2 = await submitReviewDecision(reviewer, second.id, { action: "approve", scores: varied });
    const expectedScore = weightedScore(varied, custom); // 40 + 10 + 5 + 10 + 5 = 70
    expect(expectedScore).toBe(70);
    expect(decision2.weightedScore).toBe(expectedScore);
    expect(decision2.xpAwarded).toBe(calculateXp(type.baseXp, expectedScore));
    expect(decision.xpAwarded).toBe(calculateXp(type.baseXp, 80));

    // Restore defaults for later tests.
    await updateXpConfig(admin, DEFAULT_XP_WEIGHTS);
  });

  it("validates and replaces the level curve, recomputing levels for every profile", async () => {
    const thresholds = generateLevelThresholds();
    await expectApiError(updateLevelThresholds(admin, thresholds.slice(0, 50)), 422, "INVALID_THRESHOLDS");

    // Member has 80 + 70% of 100 = 150 XP → Level 2 under defaults (L2 = 100).
    const db = await getDb();
    const before = await db.get<{ total_xp: number; level: number }>("SELECT total_xp, level FROM profiles WHERE id = ?", [member.id]);
    expect(Number(before?.total_xp)).toBe(80 + 70);
    expect(Number(before?.level)).toBe(2);

    // Double every threshold (strictly increasing, starts at 0) → Level 2 now needs 200 XP, so the member (150 XP) drops to Level 1.
    const scaled = thresholds.map((t) => ({ ...t, xpRequired: t.xpRequired * 2 }));
    const result = await updateLevelThresholds(admin, scaled);
    expect(result.changedProfiles).toBeGreaterThanOrEqual(1);
    const after = await db.get<{ level: number }>("SELECT level FROM profiles WHERE id = ?", [member.id]);
    expect(Number(after?.level)).toBe(1);

    // Invalid curve is rejected and leaves the stored curve untouched.
    await expectApiError(updateLevelThresholds(admin, scaled.slice(0, 99)), 422, "INVALID_THRESHOLDS");

    // Restore defaults → member returns to Level 2.
    await updateLevelThresholds(admin, generateLevelThresholds());
    const restored = await db.get<{ level: number }>("SELECT level FROM profiles WHERE id = ?", [member.id]);
    expect(Number(restored?.level)).toBe(2);
  });

  it("manages taxonomy and missions with audit logs", async () => {
    const typeId = await createAchievementType(admin, {
      categoryId: type.categoryId,
      name: "Admin Created Type",
      description: "A brand new achievement type created by an administrator in tests.",
      baseXp: 321,
    });
    const db = await getDb();
    const row = await db.get<{ base_xp: number; slug: string }>("SELECT base_xp, slug FROM achievement_types WHERE id = ?", [typeId.id]);
    expect(Number(row?.base_xp)).toBe(321);
    expect(row?.slug).toBe("admin-created-type");

    const missionId = await upsertMission(admin, {
      title: "Admin mission test",
      description: "A mission created through the admin console for testing purposes.",
      kind: "daily",
      category: "general",
      xpReward: 25,
      requiresProof: false,
      proofHint: "",
      minLevel: 1,
      active: true,
      sortOrder: 99,
    });
    await upsertMission(admin, {
      id: missionId.id,
      title: "Admin mission test (edited)",
      description: "Edited description for the admin-created mission.",
      kind: "daily",
      category: "general",
      xpReward: 30,
      requiresProof: true,
      proofHint: "Describe what you did",
      minLevel: 1,
      active: false,
      sortOrder: 99,
    });
    const mission = await db.get<{ title: string; xp_reward: number; active: number }>("SELECT title, xp_reward, active FROM missions WHERE id = ?", [missionId.id]);
    expect(mission).toMatchObject({ title: "Admin mission test (edited)", xp_reward: 30, active: 0 });

    const skill = await upsertSkill(admin, {
      id: "test-craft",
      name: "Test Craft",
      description: "A skill created by an admin while testing taxonomy management.",
      color: "#22c55e",
      branch: "general",
      active: true,
      sortOrder: 0,
    });
    expect(await db.get("SELECT id FROM skills WHERE id = ?", [skill.id])).toBeTruthy();

    await updateCategory(admin, type.categoryId, { description: "Updated category description for tests." });
    const cat = await db.get<{ description: string }>("SELECT description FROM categories WHERE id = ?", [type.categoryId]);
    expect(cat?.description).toBe("Updated category description for tests.");

    const audits = await db.all<{ action: string }>("SELECT action FROM audit_logs");
    const actions = audits.map((a) => a.action);
    expect(actions).toContain("admin.type_create");
    expect(actions).toContain("admin.skill_create");
    expect(actions).toContain("admin.category_update");
    expect(actions).toContain("admin.mission_create");
    expect(actions).toContain("admin.mission_update");
  });

  it("creates and edits sourced public-figure profiles with derived estimated XP", async () => {
    const input = publicFigureUpsertSchema.parse({
      name: "Ada Example",
      slug: "ada-example",
      headline: "Pioneering open-source educator and community builder",
      category: "Education",
      countryCode: "GB",
      bio: "Ada Example is a fictional benchmark figure used by the test-suite to exercise the administrator's public-figure editor end to end.",
      avatarColor: "#7c3aed",
      isFeatured: false,
      skills: [{ name: "Curriculum Design", level: 15 }],
      milestones: [
        { title: "Built a learning platform", description: "Designed and shipped a free platform used by community schools.", periodLabel: "2019", estimatedXp: 1200 },
        { title: "Published an open curriculum", description: "Released a widely adopted curriculum with public sources.", periodLabel: "2022", estimatedXp: 800 },
      ],
      sources: [{ title: "Profile in a reputable outlet", url: "https://example.com/ada-profile", publisher: "Example Press", publishedLabel: "2023" }],
    });
    const created = await upsertPublicFigure(admin, input);
    expect(created.slug).toBe("ada-example");

    const figure = await getPublicFigureBySlug("ada-example");
    expect(figure).not.toBeNull();
    expect(figure!.estimatedXp).toBe(2000); // derived from SUM(milestones), not stored
    expect(figure!.claimStatus).toBe("unclaimed");
    expect(figure!.milestones).toHaveLength(2);
    expect(figure!.sources[0].url).toBe("https://example.com/ada-profile");
    expect(figure!.skills[0]).toMatchObject({ name: "Curriculum Design", level: 15 });

    // Edit: change milestones (estimated XP must follow).
    const edited = publicFigureUpsertSchema.parse({
      ...input,
      headline: "Updated headline for the benchmark figure",
      milestones: [{ title: "One milestone only", description: "A single documented milestone after editing.", periodLabel: "2024", estimatedXp: 2500 }],
    });
    await upsertPublicFigure(admin, edited, created.id);
    const after = await getPublicFigureBySlug("ada-example");
    expect(after!.headline).toBe("Updated headline for the benchmark figure");
    expect(after!.estimatedXp).toBe(2500);
    expect(after!.milestones).toHaveLength(1);
    expect(after!.sources).toHaveLength(1);

    const found = await listPublicFigures({ q: "ada-example", limit: 10 });
    expect(found.items.some((f) => f.slug === "ada-example")).toBe(true);

    // The admin overview reflects the new figure and the audit trail records both writes.
    const stats = await getAdminStats();
    expect(stats.publicFigures).toBeGreaterThanOrEqual(10);
    const db = await getDb();
    expect(await db.all("SELECT id FROM audit_logs WHERE action = 'admin.figure_create'")).toHaveLength(1);
    expect(await db.all("SELECT id FROM audit_logs WHERE action = 'admin.figure_update'")).toHaveLength(1);
  });

  it("runs the claim workflow: submit → admin decision → verified link, with duplicates blocked", async () => {
    const claim = await submitClaim(
      member,
      "ada-example",
      { relationship: "self", statement: "I am the person behind this profile and can verify it with official documents.", contactEmail: "member@example.com" },
      { ip: "127.0.0.1" },
    );
    // Figure flips to claim_pending while a claim is open.
    expect((await getPublicFigureBySlug("ada-example"))?.claimStatus).toBe("claim_pending");

    // Only admins can decide claims (defence in depth inside the service).
    await expectApiError(decideClaim(reviewer, claim.id, { decision: "approved" }), 403, "FORBIDDEN");
    await expectApiError(decideClaim(member, claim.id, { decision: "approved" }), 403, "FORBIDDEN");

    const pending = await listClaims("pending");
    expect(pending.some((c) => c.id === claim.id)).toBe(true);

    const approved = await decideClaim(admin, claim.id, { decision: "approved", adminNotes: "Identity verified via official channels." });
    expect(approved.verificationStatus).toBe("approved");
    expect(approved.reviewedBy).toBe(admin.id);

    const figure = await getPublicFigureBySlug("ada-example");
    expect(figure?.claimStatus).toBe("claimed_verified");
    expect(figure?.claimedBy).toBe(member.id);
    expect(figure?.claimedByUsername).toBe("adm_member");

    // Further claims are refused now that the profile is verified.
    await expectApiError(
      submitClaim(other, "ada-example", { relationship: "self", statement: "I also claim this profile with supporting documents.", contactEmail: "other@example.com" }),
      409,
      "ALREADY_CLAIMED",
    );
    // A decided claim cannot be decided again.
    await expectApiError(decideClaim(admin, claim.id, { decision: "rejected" }), 409, "ALREADY_DECIDED");

    // The member was notified, and the decision is audited.
    const db = await getDb();
    expect(await db.get("SELECT id FROM notifications WHERE user_id = ? AND type = 'claim_decision'", [member.id])).toBeTruthy();
    expect(await db.get("SELECT id FROM audit_logs WHERE action = 'claim.approved' AND target_id = ?", [claim.id])).toBeTruthy();

    // A second figure with a rejected claim returns to 'unclaimed'.
    const second = await upsertPublicFigure(
      admin,
      publicFigureUpsertSchema.parse({
        name: "Grace Example",
        slug: "grace-example",
        headline: "Community health organiser and mentor",
        category: "Health",
        bio: "Grace Example is another fictional benchmark profile used solely to test the rejected-claim path.",
        milestones: [{ title: "Trained community health workers", description: "Trained volunteers across rural districts.", periodLabel: "2020", estimatedXp: 600 }],
        sources: [{ title: "Public record", url: "https://example.com/grace", publisher: "", publishedLabel: "" }],
      }),
    );
    const claim2 = await submitClaim(other, "grace-example", {
      relationship: "authorized_representative",
      statement: "I represent this person and can supply authorisation documents on request.",
      contactEmail: "other@example.com",
    });
    await decideClaim(admin, claim2.id, { decision: "rejected", adminNotes: "No authorisation documents supplied." });
    expect((await getPublicFigureBySlug(second.slug))?.claimStatus).toBe("unclaimed");
  });

  it("lists and searches users and audit logs for the admin console", async () => {
    const users = await listUsers({ q: "adm_" });
    expect(users.total).toBeGreaterThanOrEqual(4);
    expect(users.items.every((u) => u.username.startsWith("adm_"))).toBe(true);

    const filtered = await listAuditLogs({ action: "admin.xp_config" });
    expect(filtered.items.length).toBeGreaterThanOrEqual(1);
    expect(filtered.items.every((l) => l.action === "admin.xp_config")).toBe(true);
    const search = await listAuditLogs({ q: "adm_member" });
    expect(search.total).toBeGreaterThanOrEqual(1);
    expect(await db_hasAuditActor("adm_member")).toBe(true);
  });
});
