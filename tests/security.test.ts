import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db";
import { ApiError } from "@/server/errors";
import { rateLimit } from "@/server/http";
import { detectEvidenceType, validateEvidenceFile } from "@/server/evidence-files";
import { getEvidenceStorage, readLocalEvidenceFile, verifyLocalEvidenceSignature } from "@/server/storage";
import { addEvidenceFile, createAchievement, removeEvidence, withdrawAchievement } from "@/server/services/achievements";
import { deleteAccount, exportAccountData, getPublicProfile } from "@/server/services/profiles";
import { adminUpdateUser } from "@/server/services/admin";
import { createTestUser, firstType, pdfBytes, pngBytes, resetTestDb, TEST_PASSWORD } from "./helpers";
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

describe("evidence file validation", () => {
  it("detects PDF, JPEG, PNG and WebP by magic bytes only", () => {
    expect(detectEvidenceType(pdfBytes())).toBe("pdf");
    expect(detectEvidenceType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("jpg");
    expect(detectEvidenceType(pngBytes())).toBe("png");
    const webp = new Uint8Array(16);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(detectEvidenceType(webp)).toBe("webp");
    expect(detectEvidenceType(new TextEncoder().encode("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(detectEvidenceType(new Uint8Array([0x25, 0x50]))).toBeNull(); // too short
  });

  it("accepts valid files and returns canonical metadata", () => {
    const ok = validateEvidenceFile({ name: "My Certificate.PDF", declaredType: "application/pdf", bytes: pdfBytes() });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.file.ext).toBe("pdf");
      expect(ok.file.mime).toBe("application/pdf");
      expect(ok.file.safeName).toBe("My Certificate.PDF");
      expect(ok.file.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(ok.file.size).toBe(pdfBytes().length);
    }
    // Generic octet-stream declared type is tolerated when magic bytes are valid.
    const generic = validateEvidenceFile({ name: "photo.jpg", declaredType: "application/octet-stream", bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]) });
    expect(generic.ok).toBe(true);
  });

  it("rejects empty, oversized, spoofed and mismatched files", () => {
    expect(validateEvidenceFile({ name: "a.pdf", declaredType: "application/pdf", bytes: new Uint8Array() }).ok).toBe(false);
    const huge = new Uint8Array(10 * 1024 * 1024 + 1);
    huge.set(pdfBytes().slice(0, 8));
    const over = validateEvidenceFile({ name: "big.pdf", declaredType: "application/pdf", bytes: huge });
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error).toMatch(/10 MB/);

    const spoofed = validateEvidenceFile({ name: "resume.pdf", declaredType: "application/pdf", bytes: new TextEncoder().encode("MZ\u0090\u0000\u0003\u0000\u0000\u0000\u0004\u0000\u0000\u0000") });
    expect(spoofed.ok).toBe(false);

    const wrongExt = validateEvidenceFile({ name: "photo.pdf", declaredType: "image/png", bytes: pngBytes() });
    expect(wrongExt.ok).toBe(false);
    if (!wrongExt.ok) expect(wrongExt.error).toMatch(/extension does not match/);

    const wrongMime = validateEvidenceFile({ name: "photo.png", declaredType: "image/jpeg", bytes: pngBytes() });
    expect(wrongMime.ok).toBe(false);
    if (!wrongMime.ok) expect(wrongMime.error).toMatch(/declared file type/);
  });

  it("strips directory components from uploaded file names", () => {
    const result = validateEvidenceFile({ name: "../../etc/passwd/evil.pdf", declaredType: "application/pdf", bytes: pdfBytes() });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.file.safeName).toBe("evil.pdf");
  });
});

describe("private evidence storage & signed URLs", () => {
  it("issues signed URLs that fail when any part is tampered with", async () => {
    const storage = getEvidenceStorage();
    expect(storage.kind).toBe("local");
    const path = "evidence/user-1/ach-1/file.pdf";
    await storage.save(path, pdfBytes("signed"), "application/pdf");

    const url = await storage.createSignedUrl(path, 120);
    const parsed = new URL(url, "http://localhost");
    const exp = parsed.searchParams.get("exp")!;
    const sig = parsed.searchParams.get("sig")!;
    expect(parsed.pathname).toBe("/api/evidence/file");
    expect(verifyLocalEvidenceSignature(path, exp, sig)).toBe(true);

    // Tampered path, signature or expiry all fail verification.
    expect(verifyLocalEvidenceSignature("evidence/user-2/ach-1/file.pdf", exp, sig)).toBe(false);
    expect(verifyLocalEvidenceSignature(path, exp, `${sig.slice(0, -1)}${sig.endsWith("0") ? "1" : "0"}`)).toBe(false);
    expect(verifyLocalEvidenceSignature(path, String(Number(exp) + 1), sig)).toBe(false);
    expect(verifyLocalEvidenceSignature(path, exp, "")).toBe(false);

    // Stored bytes are readable only through the resolved private root.
    expect(readLocalEvidenceFile(path)?.toString()).toContain("%PDF-1.4");
    expect(readLocalEvidenceFile("../../package.json")).toBeNull();
    expect(readLocalEvidenceFile("evidence/../secret.txt")).toBeNull();
  });
});

describe("rate limiting", () => {
  it("allows up to the limit inside the window and rejects the next request with 429", async () => {
    const key = `test:rl:${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      const r = await rateLimit(key, 3, 60_000);
      expect(r.count).toBe(i + 1);
      expect(r.remaining).toBe(2 - i);
      expect(new Date(r.resetAt).getTime()).toBeGreaterThan(Date.now());
    }
    const blocked = await expectApiError(rateLimit(key, 3, 60_000), 429, "RATE_LIMITED");
    expect((blocked as ApiError & { retryAfter?: number }).retryAfter).toBeGreaterThanOrEqual(1);

    // A different key is unaffected.
    expect((await rateLimit(`${key}:other`, 3, 60_000)).count).toBe(1);

    // Once the window has expired the counter resets.
    const db = await getDb();
    await db.run("UPDATE rate_limits SET window_start = ? WHERE key = ?", [new Date(Date.now() - 120_000).toISOString(), key]);
    const after = await rateLimit(key, 3, 60_000);
    expect(after.count).toBe(1);
    expect(after.remaining).toBe(2);
  });
});

describe("authorization, account export and deletion", () => {
  let owner: SessionUser;
  let other: SessionUser;
  let admin: SessionUser;
  let type: { categoryId: string; typeId: string; baseXp: number };
  let achievementId: string;
  let evidenceId: string;

  beforeAll(async () => {
    await resetTestDb();
    owner = await createTestUser({ username: "sec_owner" });
    other = await createTestUser({ username: "sec_other" });
    admin = await createTestUser({ username: "sec_admin", role: "admin" });
    type = await firstType();
    const created = await createAchievement(owner, {
      title: "Security test achievement entry",
      categoryId: type.categoryId,
      achievementTypeId: type.typeId,
      description: DESCRIPTION,
      completionDate: "2026-02-01",
      skillIds: [],
      links: [],
    });
    achievementId = created.id;
    const evidence = await addEvidenceFile(owner, achievementId, { name: "proof.pdf", declaredType: "application/pdf", bytes: pdfBytes("owner proof") });
    evidenceId = evidence.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  it("prevents IDOR on evidence removal and withdrawal", async () => {
    await expectApiError(removeEvidence(other, achievementId, evidenceId), 403, "FORBIDDEN");
    await expectApiError(withdrawAchievement(other, achievementId), 403, "FORBIDDEN");
    await expectApiError(removeEvidence(owner, achievementId, "not-an-evidence-id"), 404, "EVIDENCE_NOT_FOUND");
    const db = await getDb();
    const still = await db.get("SELECT id FROM achievement_evidence WHERE id = ?", [evidenceId]);
    expect(still).toBeTruthy();
  });

  it("exports the member's own data", async () => {
    const data = await exportAccountData(owner);
    expect(data.profile).toMatchObject({ id: owner.id, username: "sec_owner" });
    expect(Array.isArray(data.achievements)).toBe(true);
    expect((data.achievements as unknown[]).length).toBe(1);
    expect(Array.isArray(data.evidence)).toBe(true);
    expect(Array.isArray(data.xpLedger)).toBe(true);
    expect(JSON.stringify(data)).not.toContain("password");
  });

  it("suspends accounts via admin and hides their content from the public", async () => {
    const suspended = await adminUpdateUser(admin, owner.id, { suspended: true });
    expect(suspended.isSuspended).toBe(true);

    const view = await getPublicProfile("sec_owner", other);
    expect(view).not.toBeNull();
    expect(view!.canViewContent).toBe(false);
    expect(view!.achievements).toHaveLength(0);

    // Admins cannot suspend or demote themselves.
    await expectApiError(adminUpdateUser(admin, admin.id, { suspended: true }), 422, "SELF_MODIFICATION");
    await expectApiError(adminUpdateUser(admin, admin.id, { role: "user" }), 422, "SELF_MODIFICATION");

    // Reactivate for the remaining tests.
    const active = await adminUpdateUser(admin, owner.id, { suspended: false });
    expect(active.isSuspended).toBe(false);
  });

  it("requires the correct password and removes all personal data on deletion", async () => {
    await expectApiError(deleteAccount(owner, "wrong-password"), 400, "WRONG_PASSWORD");

    const db = await getDb();
    const before = await db.get<{ storage_path: string }>("SELECT storage_path FROM achievement_evidence WHERE id = ?", [evidenceId]);
    expect(before?.storage_path).toBeTruthy();
    expect(readLocalEvidenceFile(before!.storage_path)).not.toBeNull();

    await deleteAccount(owner, TEST_PASSWORD);

    expect(await db.get("SELECT id FROM profiles WHERE id = ?", [owner.id])).toBeUndefined();
    expect(await db.get("SELECT id FROM local_users WHERE id = ?", [owner.id])).toBeUndefined();
    expect(await db.get("SELECT id FROM achievements WHERE id = ?", [achievementId])).toBeUndefined();
    expect(await db.get("SELECT id FROM achievement_evidence WHERE id = ?", [evidenceId])).toBeUndefined();
    expect(await db.all("SELECT id FROM xp_ledger WHERE user_id = ?", [owner.id])).toHaveLength(0);
    expect(await db.get("SELECT token_hash FROM local_sessions WHERE user_id = ?", [owner.id])).toBeUndefined();
    // Private evidence bytes are removed from disk.
    expect(readLocalEvidenceFile(before!.storage_path)).toBeNull();
    // The deletion itself is recorded in the append-only audit log.
    const audit = await db.get("SELECT id FROM audit_logs WHERE action = 'account.delete' AND target_id = ?", [owner.id]);
    expect(audit).toBeTruthy();
    // The ledger delete guard is cleaned up so the ledger stays append-only.
    expect(await db.get("SELECT id FROM ledger_delete_guard")).toBeUndefined();
  });
});
