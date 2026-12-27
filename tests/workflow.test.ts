import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db";
import { ApiError } from "@/server/errors";
import {
  addEvidenceFile,
  addEvidenceLink,
  createAchievement,
  getAchievementDetail,
  resubmitAchievement,
  withdrawAchievement,
} from "@/server/services/achievements";
import { startReview, submitReviewDecision } from "@/server/services/reviews";
import { calculateXp, weightedScore } from "@/lib/xp";
import { DEFAULT_XP_WEIGHTS } from "@/lib/xp";
import { FULL_SCORES, createTestUser, firstType, pdfBytes, pngBytes, resetTestDb } from "./helpers";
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

describe("achievement lifecycle & verification workflow", () => {
  let owner: SessionUser;
  let reviewer: SessionUser;
  let other: SessionUser;
  let type: { categoryId: string; typeId: string; baseXp: number };

  beforeAll(async () => {
    await resetTestDb();
    owner = await createTestUser({ username: "flow_owner" });
    reviewer = await createTestUser({ username: "flow_reviewer", role: "reviewer" });
    other = await createTestUser({ username: "flow_other" });
    type = await firstType();
  });

  afterAll(async () => {
    await closeDb();
  });

  function input(title: string, extra: Partial<Parameters<typeof createAchievement>[1]> = {}) {
    return {
      title,
      categoryId: type.categoryId,
      achievementTypeId: type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-01-15",
      skillIds: [],
      links: [],
      ...extra,
    };
  }

  it("creates a submission with no XP, runs the AI pre-assessment, and blocks duplicates", async () => {
    const { id } = await createAchievement(owner, input("Shipped an open-source CLI tool"));
    const detail = await getAchievementDetail(id, owner);
    expect(detail).not.toBeNull();
    expect(detail!.status).toBe("submitted");
    expect(detail!.xpAwarded).toBe(0);
    expect(detail!.canEdit).toBe(true);
    expect(detail!.canViewEvidence).toBe(true);

    // AI pre-assessment is stored as an advisory review and never changes the status.
    const ai = detail!.reviews.filter((r) => r.reviewerType === "ai" && r.action === "ai_assessment");
    expect(ai.length).toBeGreaterThanOrEqual(1);
    expect(ai[0].recommendation).toBeTruthy();
    expect(detail!.status).toBe("submitted");

    // No XP exists before approval.
    const db = await getDb();
    const profile = await db.get<{ total_xp: number; verified_xp: number; level: number }>(
      "SELECT total_xp, verified_xp, level FROM profiles WHERE id = ?",
      [owner.id],
    );
    expect(profile).toMatchObject({ total_xp: 0, verified_xp: 0, level: 1 });
    const ledger = await db.all("SELECT id FROM xp_ledger WHERE user_id = ?", [owner.id]);
    expect(ledger).toHaveLength(0);

    // Same title + category while active → duplicate blocked.
    await expectApiError(createAchievement(owner, input("Shipped an open-source CLI tool")), 409, "DUPLICATE_ACHIEVEMENT");
    // Same title in a different category is a different achievement.
    const db2 = await getDb();
    const otherType = await db2.get<{ id: string; category_id: string }>(
      "SELECT id, category_id FROM achievement_types WHERE category_id <> ? AND active = 1 LIMIT 1",
      [type.categoryId],
    );
    const second = await createAchievement(
      owner,
      input("Shipped an open-source CLI tool", { categoryId: otherType!.category_id, achievementTypeId: otherType!.id }),
    );
    expect(second.id).not.toBe(id);
  });

  it("hides unapproved submissions from other members but not from reviewers", async () => {
    const { id } = await createAchievement(owner, input("Completed a marathon training block"));
    expect(await getAchievementDetail(id, other)).toBeNull();
    expect(await getAchievementDetail(id, null)).toBeNull();
    const asReviewer = await getAchievementDetail(id, reviewer);
    expect(asReviewer).not.toBeNull();
    expect(asReviewer!.canViewEvidence).toBe(true);
    expect(asReviewer!.canReview).toBe(true);
  });

  it("validates evidence by magic bytes, extension and declared type", async () => {
    const { id } = await createAchievement(owner, input("Built a community garden with volunteers"));

    // Valid PDF.
    const pdf = await addEvidenceFile(owner, id, { name: "certificate.pdf", declaredType: "application/pdf", bytes: pdfBytes() });
    expect(pdf.kind).toBe("file");
    expect(pdf.mimeType).toBe("application/pdf");
    expect(pdf.fileName).toBe("certificate.pdf");

    // Valid PNG.
    const png = await addEvidenceFile(owner, id, { name: "photo.png", declaredType: "image/png", bytes: pngBytes() });
    expect(png.mimeType).toBe("image/png");

    // Executable disguised as a PDF → rejected by magic bytes.
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0xff, 0xff]);
    await expectApiError(addEvidenceFile(owner, id, { name: "invoice.pdf", declaredType: "application/pdf", bytes: exe }), 422, "INVALID_EVIDENCE_FILE");

    // PNG bytes with a .pdf extension → rejected.
    await expectApiError(addEvidenceFile(owner, id, { name: "photo.pdf", declaredType: "image/png", bytes: pngBytes() }), 422, "INVALID_EVIDENCE_FILE");

    // PDF bytes with a mismatched declared MIME type → rejected.
    await expectApiError(addEvidenceFile(owner, id, { name: "cert.pdf", declaredType: "image/png", bytes: pdfBytes() }), 422, "INVALID_EVIDENCE_FILE");

    // Empty file → rejected.
    await expectApiError(addEvidenceFile(owner, id, { name: "empty.pdf", declaredType: "application/pdf", bytes: new Uint8Array() }), 422, "INVALID_EVIDENCE_FILE");

    // Only the owner can attach evidence.
    await expectApiError(addEvidenceFile(other, id, { name: "x.pdf", declaredType: "application/pdf", bytes: pdfBytes() }), 403, "FORBIDDEN");

    const detail = await getAchievementDetail(id, owner);
    expect(detail!.evidence.filter((e) => e.kind === "file")).toHaveLength(2);
  });

  it("runs start → approve, awards XP exactly once and updates level + ledger", async () => {
    const { id } = await createAchievement(owner, input("Delivered a conference talk on accessibility"));
    await addEvidenceFile(owner, id, { name: "slides.pdf", declaredType: "application/pdf", bytes: pdfBytes("slides") });

    const started = await startReview(reviewer, id);
    expect(started.status).toBe("under_review");

    // Locked while under review.
    await expectApiError(addEvidenceFile(owner, id, { name: "late.pdf", declaredType: "application/pdf", bytes: pdfBytes("late") }), 409, "UNDER_REVIEW_LOCKED");

    // Approving without scores is rejected.
    await expectApiError(submitReviewDecision(reviewer, id, { action: "approve" }), 422, "SCORES_REQUIRED");

    const decision = await submitReviewDecision(reviewer, id, { action: "approve", scores: FULL_SCORES, notes: "Verified with the organisers." });
    const expectedScore = weightedScore(FULL_SCORES, DEFAULT_XP_WEIGHTS);
    const expectedXp = calculateXp(type.baseXp, expectedScore);
    expect(expectedScore).toBe(80);
    expect(decision.status).toBe("approved");
    expect(decision.xpAwarded).toBe(expectedXp);
    expect(decision.weightedScore).toBe(expectedScore);

    const db = await getDb();
    const profile = await db.get<{ total_xp: number; verified_xp: number; level: number }>(
      "SELECT total_xp, verified_xp, level FROM profiles WHERE id = ?",
      [owner.id],
    );
    expect(Number(profile?.total_xp)).toBe(expectedXp);
    expect(Number(profile?.verified_xp)).toBe(expectedXp);
    expect(Number(profile?.level)).toBe(expectedXp >= 100 ? 2 : 1);

    const ledger = await db.all<{ amount: number; verified: number; kind: string; idempotency_key: string }>(
      "SELECT amount, verified, kind, idempotency_key FROM xp_ledger WHERE user_id = ?",
      [owner.id],
    );
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ amount: expectedXp, verified: 1, kind: "achievement", idempotency_key: `achievement:${id}` });

    const achievement = await db.get<{ status: string; xp_awarded: number; approved_at: string | null }>(
      "SELECT status, xp_awarded, approved_at FROM achievements WHERE id = ?",
      [id],
    );
    expect(achievement?.status).toBe("approved");
    expect(Number(achievement?.xp_awarded)).toBe(expectedXp);
    expect(achievement?.approved_at).toBeTruthy();

    // Second decision is refused and never double-awards.
    await expectApiError(submitReviewDecision(reviewer, id, { action: "approve", scores: FULL_SCORES }), 409, "ALREADY_DECIDED");
    await expectApiError(submitReviewDecision(reviewer, id, { action: "reject", notes: "changed mind" }), 409, "ALREADY_DECIDED");
    const ledgerAfter = await db.all("SELECT id FROM xp_ledger WHERE user_id = ?", [owner.id]);
    expect(ledgerAfter).toHaveLength(1);

    // Owner was notified and the decision is audited.
    const notification = await db.get("SELECT id FROM notifications WHERE user_id = ? AND type = 'achievement_approved'", [owner.id]);
    expect(notification).toBeTruthy();
    const audit = await db.get("SELECT id FROM audit_logs WHERE action = 'review.approve' AND target_id = ?", [id]);
    expect(audit).toBeTruthy();
  });

  it("makes approved achievements public but keeps evidence private to owner and staff", async () => {
    const db = await getDb();
    const approved = await db.get<{ id: string }>("SELECT id FROM achievements WHERE user_id = ? AND status = 'approved' LIMIT 1", [owner.id]);
    const id = approved!.id;

    const asOther = await getAchievementDetail(id, other);
    expect(asOther).not.toBeNull();
    expect(asOther!.canViewEvidence).toBe(false);
    expect(asOther!.evidence).toHaveLength(0);
    expect(asOther!.canReview).toBe(false);
    expect(asOther!.canEdit).toBe(false);

    const asOwner = await getAchievementDetail(id, owner);
    expect(asOwner!.canViewEvidence).toBe(true);
    expect(asOwner!.evidence.length).toBeGreaterThanOrEqual(1);

    const asReviewer = await getAchievementDetail(id, reviewer);
    expect(asReviewer!.canViewEvidence).toBe(true);
    expect(asReviewer!.evidence.length).toBeGreaterThanOrEqual(1);

    const anonymous = await getAchievementDetail(id, null);
    expect(anonymous).not.toBeNull();
    expect(anonymous!.evidence).toHaveLength(0);
  });

  it("forbids reviewers from approving their own submissions", async () => {
    const selfReviewer = await createTestUser({ username: "flow_selfrev", role: "reviewer" });
    const { id } = await createAchievement(selfReviewer, input("Self-reviewed achievement attempt"));
    await expectApiError(startReview(selfReviewer, id), 403, "SELF_REVIEW_FORBIDDEN");
    await expectApiError(submitReviewDecision(selfReviewer, id, { action: "approve", scores: FULL_SCORES }), 403, "SELF_REVIEW_FORBIDDEN");
    const db = await getDb();
    const row = await db.get<{ status: string; xp_awarded: number }>("SELECT status, xp_awarded FROM achievements WHERE id = ?", [id]);
    expect(row).toMatchObject({ status: "submitted", xp_awarded: 0 });
  });

  it("supports request-evidence → resubmit → reject without awarding XP", async () => {
    const { id } = await createAchievement(owner, input("Organised a neighbourhood repair café"));
    await expectApiError(resubmitAchievement(owner, id), 409, "NOT_RESUBMITTABLE");

    await submitReviewDecision(reviewer, id, { action: "request_evidence", notes: "Please attach a dated photo or receipt." });
    let detail = await getAchievementDetail(id, owner);
    expect(detail!.status).toBe("more_evidence_requested");
    expect(detail!.canEdit).toBe(true);

    // Resubmitting without any evidence is refused.
    await expectApiError(resubmitAchievement(owner, id), 422, "EVIDENCE_REQUIRED");

    await addEvidenceLink(owner, id, { url: "https://example.com/repair-cafe-receipt", label: "Receipt" });
    await resubmitAchievement(owner, id);
    detail = await getAchievementDetail(id, owner);
    expect(detail!.status).toBe("submitted");

    const rejected = await submitReviewDecision(reviewer, id, { action: "reject", notes: "The linked receipt does not match the claimed dates." });
    expect(rejected.status).toBe("rejected");
    const db = await getDb();
    const row = await db.get<{ status: string; xp_awarded: number }>("SELECT status, xp_awarded FROM achievements WHERE id = ?", [id]);
    expect(row).toMatchObject({ status: "rejected", xp_awarded: 0 });
    const ledger = await db.all("SELECT id FROM xp_ledger WHERE idempotency_key = ?", [`achievement:${id}`]);
    expect(ledger).toHaveLength(0);

    // A rejected submission frees the fingerprint: the member can submit a corrected version.
    const retry = await createAchievement(owner, input("Organised a neighbourhood repair café"));
    expect(retry.id).not.toBe(id);
  });

  it("lets owners withdraw pending submissions and frees the fingerprint", async () => {
    const { id } = await createAchievement(owner, input("Withdrawn draft achievement entry"));
    await withdrawAchievement(owner, id);
    const db = await getDb();
    const row = await db.get<{ status: string; withdrawn_at: string | null }>("SELECT status, withdrawn_at FROM achievements WHERE id = ?", [id]);
    expect(row?.status).toBe("withdrawn");
    expect(row?.withdrawn_at).toBeTruthy();

    // Cannot withdraw twice or approve a withdrawn submission.
    await expectApiError(withdrawAchievement(owner, id), 409, "NOT_WITHDRAWABLE");
    await expectApiError(submitReviewDecision(reviewer, id, { action: "approve", scores: FULL_SCORES }), 409, "ALREADY_DECIDED");

    // Fingerprint is free again.
    const again = await createAchievement(owner, input("Withdrawn draft achievement entry"));
    expect(again.id).not.toBe(id);
  });

  it("rejects invalid category/type combinations", async () => {
    const db = await getDb();
    const otherType = await db.get<{ id: string }>("SELECT id FROM achievement_types WHERE category_id <> ? LIMIT 1", [type.categoryId]);
    await expectApiError(
      createAchievement(owner, input("Mismatched category and type", { achievementTypeId: otherType!.id })),
      422,
      "INVALID_TYPE",
    );
    await expectApiError(createAchievement(owner, input("Unknown category entry", { categoryId: "nope" })), 422, "INVALID_CATEGORY");
  });
});
