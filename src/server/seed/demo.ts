import { randomUUID } from "node:crypto";
import { NEW_MEMBER_CONFIGS, encodeArtAvatar } from "@/lib/avatar";
import { DEFAULT_XP_WEIGHTS } from "@/lib/xp";
import { hashPassword, sha256Hex } from "../crypto";
import type { Db, SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";
import { assessAchievement, recordAiAssessment } from "../services/assessment";
import { logAudit } from "../services/audit";
import { createNotification } from "../services/notifications";
import { achievementFingerprint } from "../services/profiles";
import { awardAchievementXp } from "../services/xp";
import { getEvidenceStorage } from "../storage";
import { shouldSeedDemo } from "./content";
import { DEMO_MEMBERS_PART_1, DEMO_PASSWORD, type DemoMember, type DemoPending } from "./demo-data";
import { DEMO_COMMENTS, DEMO_FOLLOWS, DEMO_MEMBERS_PART_2, DEMO_REACTIONS } from "./demo-data-2";

export { shouldSeedDemo };

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Minimal, valid single-page PDF with Helvetica text — used as synthetic demo evidence. */
export function buildSyntheticPdf(title: string, lines: string[]): Uint8Array {
  const ascii = (value: string) => value.replace(/[^\x20-\x7e]/g, "-");
  const esc = (value: string) => ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const commands = [`BT /F1 17 Tf 56 742 Td (${esc(title)}) Tj ET`];
  lines.forEach((line, index) => {
    commands.push(`BT /F1 11 Tf 56 ${700 - index * 20} Td (${esc(line)}) Tj ET`);
  });
  commands.push("BT /F1 8 Tf 56 60 Td (Synthetic demo document generated for AVATAR local demo data. Not a real certificate.) Tj ET");
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

interface Ctx {
  db: Db;
  now: number;
  iso: (ms: number) => string;
  userIds: Map<string, string>;
  reviewerId: string;
  adminId: string;
  reviewerUsername: string;
  reviewerRole: string;
  pendingForAi: string[];
}

/** Deterministic starter look for a demo member (all options are default-unlocked). */
function demoAvatarToken(username: string, preset: string): { token: string; config: (typeof NEW_MEMBER_CONFIGS)[number]["config"] } {
  let hash = 0;
  for (const ch of `${username}:${preset}`) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const config = NEW_MEMBER_CONFIGS[hash % NEW_MEMBER_CONFIGS.length].config;
  return { token: encodeArtAvatar(config), config };
}

async function seedMember(tx: SqlExecutor, ctx: Ctx, member: DemoMember): Promise<string> {
  const id = randomUUID();
  ctx.userIds.set(member.username, id);
  const createdAt = new Date(ctx.now - member.joinedDaysAgo * DAY).toISOString();
  const avatar = demoAvatarToken(member.username, member.avatar);
  await tx.run(
    `INSERT INTO local_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)`,
    [id, member.email, hashPassword(member.password || DEMO_PASSWORD), createdAt],
  );
  await tx.run(
    `INSERT INTO profiles (id, username, display_name, bio, avatar_url, country_code, region, role, onboarding_completed, is_public, is_suspended, is_demo, interests, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 1, ?, ?, ?)`,
    [
      id,
      member.username,
      member.displayName,
      member.bio,
      avatar.token,
      member.countryCode || null,
      member.region || null,
      member.role,
      JSON.stringify(member.interests),
      createdAt,
      createdAt,
    ],
  );
  await tx.run("INSERT INTO profile_settings (profile_id, updated_at) VALUES (?, ?)", [id, createdAt]);
  await tx.run(
    `INSERT INTO user_avatars (user_id, mode, config, frame, effect, created_at, updated_at)
     VALUES (?, 'illustrated', ?, ?, ?, ?, ?)`,
    [id, JSON.stringify(avatar.config), avatar.config.frame, avatar.config.effect, createdAt, createdAt],
  );
  for (const skillId of member.focusSkills) {
    const skill = await tx.get("SELECT id FROM skills WHERE id = ?", [skillId]);
    if (!skill) continue;
    await tx.run(
      "INSERT INTO user_skills (user_id, skill_id, xp, level, created_at, updated_at) VALUES (?, ?, 0, 1, ?, ?) ON CONFLICT(user_id, skill_id) DO NOTHING",
      [id, skillId, createdAt, createdAt],
    );
  }
  return id;
}

async function seedApproved(tx: SqlExecutor, ctx: Ctx, member: DemoMember, userId: string): Promise<void> {
  for (const a of member.achievements) {
    const type = await tx.get<{ id: string; category_id: string; base_xp: number }>(
      "SELECT id, category_id, base_xp FROM achievement_types WHERE id = ?",
      [a.type],
    );
    if (!type) throw new Error(`[ascend:seed] unknown achievement type "${a.type}" for ${member.username}`);
    const at = ctx.now - a.agoDays * DAY;
    const atIso = ctx.iso(at);
    const submittedIso = ctx.iso(at - 2.5 * DAY);
    const date = new Date(at - 5 * DAY).toISOString().slice(0, 10);
    const id = randomUUID();
    await tx.run(
      `INSERT INTO achievements (id, user_id, category_id, achievement_type_id, title, description, completion_date, status, is_public, is_project, fingerprint, submitted_at, under_review_at, approved_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        userId,
        String(type.category_id),
        a.type,
        a.title,
        a.story,
        date,
        a.project ? 1 : 0,
        achievementFingerprint(a.title, String(type.category_id)),
        submittedIso,
        ctx.iso(at - 1.5 * DAY),
        atIso,
        atIso,
      ],
    );
    for (const skillId of a.skills) {
      const skill = await tx.get("SELECT id FROM skills WHERE id = ?", [skillId]);
      if (skill) await tx.run("INSERT INTO achievement_skills (achievement_id, skill_id) VALUES (?, ?)", [id, skillId]);
    }
    const scores = {
      difficulty: a.scores[0],
      impact: a.scores[1],
      consistency: a.scores[2],
      originality: a.scores[3],
      evidence_quality: a.scores[4],
    };
    await tx.run(
      `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, notes, created_at)
       VALUES (?, ?, ?, 'human', 'under_review', 'Review started.', ?)`,
      [randomUUID(), id, ctx.reviewerId, ctx.iso(at - 1.5 * DAY)],
    );
    await tx.run(
      `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, scores, weighted_score, notes, created_at)
       VALUES (?, ?, ?, 'human', 'approved', ?, NULL, ?, ?)`,
      [randomUUID(), id, ctx.reviewerId, JSON.stringify(scores), "Evidence reviewed and rubric scores applied.", ctx.iso(at - 0.3 * DAY)],
    );
    await awardAchievementXp(tx, { achievementId: id, reviewerId: ctx.reviewerId, scores, weights: DEFAULT_XP_WEIGHTS, at: atIso });
  }
}

async function seedPending(tx: SqlExecutor, ctx: Ctx, userId: string, pending: DemoPending): Promise<void> {
  const type = await tx.get<{ id: string; category_id: string; base_xp: number }>(
    "SELECT id, category_id, base_xp FROM achievement_types WHERE id = ?",
    [pending.type],
  );
  if (!type) throw new Error(`[ascend:seed] unknown pending achievement type "${pending.type}"`);
  const submittedAt = ctx.now - pending.ageHours * HOUR;
  const submittedIso = ctx.iso(submittedAt);
  const reviewedIso = ctx.iso(submittedAt + Math.min(2 * HOUR, pending.ageHours * 0.4 * HOUR));
  const completion = new Date(submittedAt - 6 * DAY).toISOString().slice(0, 10);
  const id = randomUUID();
  await tx.run(
    `INSERT INTO achievements (id, user_id, category_id, achievement_type_id, title, description, completion_date, status, is_public, is_project, fingerprint, submitted_at, under_review_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?)`,
    [
      id,
      userId,
      String(type.category_id),
      pending.type,
      pending.title,
      pending.description,
      completion,
      pending.status,
      achievementFingerprint(pending.title, String(type.category_id)),
      submittedIso,
      pending.status === "submitted" ? null : reviewedIso,
      reviewedIso,
    ],
  );
  for (const link of pending.links ?? []) {
    await tx.run(
      `INSERT INTO achievement_evidence (id, achievement_id, uploaded_by, kind, label, link_url, created_at)
       VALUES (?, ?, ?, 'link', ?, ?, ?)`,
      [randomUUID(), id, userId, link.label ?? "", link.url, submittedIso],
    );
  }
  const storage = getEvidenceStorage();
  for (const file of pending.files ?? []) {
    const bytes = buildSyntheticPdf(file.name, file.lines);
    const evidenceId = randomUUID();
    const storagePath = `evidence/${userId}/${id}/${evidenceId}.pdf`;
    await storage.save(storagePath, bytes, "application/pdf");
    await tx.run(
      `INSERT INTO achievement_evidence (id, achievement_id, uploaded_by, kind, label, file_name, storage_path, mime_type, size_bytes, sha256, created_at)
       VALUES (?, ?, ?, 'file', ?, ?, ?, 'application/pdf', ?, ?, ?)`,
      [evidenceId, id, userId, file.name.slice(0, 60), file.name, storagePath, bytes.length, sha256Hex(bytes), submittedIso],
    );
  }
  if (pending.status === "under_review") {
    await tx.run(
      `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, notes, created_at)
       VALUES (?, ?, ?, 'human', 'under_review', 'Review started.', ?)`,
      [randomUUID(), id, ctx.reviewerId, reviewedIso],
    );
  }
  if (pending.status === "more_evidence_requested") {
    await tx.run(
      `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, notes, created_at)
       VALUES (?, ?, ?, 'human', 'more_evidence_requested', ?, ?)`,
      [randomUUID(), id, ctx.reviewerId, pending.reviewNote ?? "Please attach additional evidence.", reviewedIso],
    );
    await createNotification(tx, {
      userId,
      type: "more_evidence_requested",
      title: `More evidence requested: ${pending.title}`,
      body: pending.reviewNote ?? "Please attach additional evidence.",
      link: `/achievements/${id}`,
      actorId: ctx.reviewerId,
      at: reviewedIso,
    });
  }
  // AI-assisted pre-assessment is computed after the transaction commits (see seedDemoData).
  ctx.pendingForAi.push(id);
}

async function seedRejected(tx: SqlExecutor, ctx: Ctx, userId: string, member: DemoMember): Promise<void> {
  for (const r of member.rejected ?? []) {
    const type = await tx.get<{ id: string; category_id: string }>(
      "SELECT id, category_id FROM achievement_types WHERE id = ?",
      [r.type],
    );
    if (!type) continue;
    const submitted = ctx.iso(ctx.now - r.submittedDaysAgo * DAY);
    const decided = ctx.iso(ctx.now - r.decidedDaysAgo * DAY);
    const id = randomUUID();
    await tx.run(
      `INSERT INTO achievements (id, user_id, category_id, achievement_type_id, title, description, completion_date, status, is_public, is_project, fingerprint, submitted_at, under_review_at, rejected_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'rejected', 1, 0, ?, ?, ?, ?, ?)`,
      [
        id,
        userId,
        String(type.category_id),
        r.type,
        r.title,
        r.description,
        new Date(ctx.now - (r.submittedDaysAgo + 3) * DAY).toISOString().slice(0, 10),
        achievementFingerprint(r.title, String(type.category_id)),
        submitted,
        submitted,
        decided,
        decided,
      ],
    );
    await tx.run(
      `INSERT INTO achievement_reviews (id, achievement_id, reviewer_id, reviewer_type, action, notes, created_at)
       VALUES (?, ?, ?, 'human', 'rejected', ?, ?)`,
      [randomUUID(), id, ctx.reviewerId, r.note, decided],
    );
    await createNotification(tx, {
      userId,
      type: "achievement_rejected",
      title: `Achievement not approved: ${r.title}`,
      body: r.note,
      link: `/achievements/${id}`,
      actorId: ctx.reviewerId,
      at: decided,
    });
  }
}

/**
 * Seeds clearly-labelled demo accounts and content into the local SQLite
 * backend. Rewards flow through the real XP engine (awardAchievementXp) so
 * levels, the ledger, skills and leaderboards are consistent.
 */
export async function seedDemoData(db: Db): Promise<void> {
  const existing = await db.get<{ c: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS c FROM profiles");
  if (Number(existing?.c ?? 0) > 0) return;

  const now = Date.now();
  const members = [...DEMO_MEMBERS_PART_1, ...DEMO_MEMBERS_PART_2];
  const ctx: Ctx = {
    db,
    now,
    iso: (ms) => new Date(ms).toISOString(),
    userIds: new Map(),
    reviewerId: "",
    adminId: "",
    reviewerUsername: "maya_reviews",
    reviewerRole: "reviewer",
    pendingForAi: [],
  };

  await db.transaction(async (tx) => {
    for (const member of members) await seedMember(tx, ctx, member);
    ctx.adminId = ctx.userIds.get("avatar_admin") ?? "";
    ctx.reviewerId = ctx.userIds.get("maya_reviews") ?? "";
    for (const member of members) {
      const userId = ctx.userIds.get(member.username)!;
      await seedApproved(tx, ctx, member, userId);
      for (const pending of member.pending ?? []) await seedPending(tx, ctx, userId, pending);
      await seedRejected(tx, ctx, userId, member);
    }
    // The pending review-queue items can only be pre-assessed once every row exists.
    for (const member of members) {
      for (const pending of member.pending ?? []) {
        const achievement = await tx.get<{ id: string }>("SELECT id FROM achievements WHERE user_id = ? AND title = ?", [
          ctx.userIds.get(member.username)!,
          pending.title,
        ]);
        if (achievement) ctx.pendingForAi.push(achievement.id);
      }
    }
  });
  // (AI pre-assessment runs after the transaction below so recordAiAssessment can append its own rows.)

  const achievementIds = new Map<string, { id: string; ownerId: string }>();
  const rows = await db.all<{ id: string; title: string; user_id: string }>("SELECT id, title, user_id FROM achievements");
  for (const row of rows) achievementIds.set(row.title, { id: row.id, ownerId: row.user_id });

  await db.transaction(async (tx) => {
    for (const f of DEMO_FOLLOWS) {
      const a = ctx.userIds.get(f.follower);
      const b = ctx.userIds.get(f.following);
      if (!a || !b) continue;
      const at = ctx.iso(now - (2 + Math.random() * 20) * DAY);
      await tx.run("INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?) ON CONFLICT(follower_id, following_id) DO NOTHING", [a, b, at]);
      if (f.following === "alex_rivera") {
        const follower = members.find((m) => m.username === f.follower);
        await createNotification(tx, {
          userId: b,
          type: "new_follower",
          title: `${follower?.displayName ?? f.follower} started following you`,
          body: `@${f.follower} is now following your journey.`,
          link: `/@${f.follower}`,
          actorId: a,
          at,
        });
      }
    }
    for (const r of DEMO_REACTIONS) {
      const achievement = achievementIds.get(r.title);
      const userId = ctx.userIds.get(r.userId);
      if (!achievement || !userId || achievement.ownerId === userId) continue;
      const at = ctx.iso(now - r.daysAgo * DAY);
      await tx.run(
        "INSERT INTO reactions (id, achievement_id, user_id, type, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(achievement_id, user_id) DO NOTHING",
        [randomUUID(), achievement.id, userId, r.type, at],
      );
      if (achievement.ownerId === ctx.userIds.get("alex_rivera") && r.daysAgo <= 10) {
        const actor = members.find((m) => m.username === r.userId);
        await createNotification(tx, {
          userId: achievement.ownerId,
          type: "new_reaction",
          title: `${actor?.displayName ?? r.userId} reacted to "${r.title}"`,
          body: `New reaction: ${r.type}.`,
          link: `/achievements/${achievement.id}`,
          actorId: userId,
          at,
        });
      }
    }
    for (const c of DEMO_COMMENTS) {
      const achievement = achievementIds.get(c.title);
      const userId = ctx.userIds.get(c.userId);
      if (!achievement || !userId) continue;
      const at = ctx.iso(now - c.daysAgo * DAY);
      const commentId = randomUUID();
      await tx.run(
        "INSERT INTO comments (id, achievement_id, user_id, body, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'visible', ?, ?)",
        [commentId, achievement.id, userId, c.body, at, at],
      );
      if (achievement.ownerId === ctx.userIds.get("alex_rivera") && c.daysAgo <= 10) {
        const actor = members.find((m) => m.username === c.userId);
        await createNotification(tx, {
          userId: achievement.ownerId,
          type: "new_comment",
          title: `${actor?.displayName ?? c.userId} commented on "${c.title}"`,
          body: c.body.slice(0, 160),
          link: `/achievements/${achievement.id}`,
          actorId: userId,
          at,
        });
      }
    }
  });

  // AI-assisted pre-assessments for queued demo submissions (decision support only).
  for (const id of [...new Set(ctx.pendingForAi)]) {
    try {
      const result = await assessAchievement(db, id, DEFAULT_XP_WEIGHTS);
      if (!result) continue;
      await db.transaction(async (tx) => {
        await recordAiAssessment(tx, id, result);
      });
    } catch (error) {
      console.error("[ascend:seed] AI pre-assessment skipped", error instanceof Error ? error.message : error);
    }
  }

  // A few moderation reports and a pending public-figure claim so the admin console has content.
  await db.transaction(async (tx) => {
    const isabella = achievementIds.get("Grew my freelance marketing practice to a monthly revenue milestone");
    const alexId = ctx.userIds.get("alex_rivera") ?? null;
    const priyaId = ctx.userIds.get("priya_sharma") ?? null;
    if (isabella && alexId) {
      await tx.run(
        `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, created_at, updated_at)
         VALUES (?, ?, 'achievement', ?, 'fake_evidence', ?, 'open', ?, ?)`,
        [
          randomUUID(),
          alexId,
          isabella.id,
          "Demo report: the revenue figures look unusually high for a part-time practice. Please check the redacted invoices.",
          ctx.iso(now - 0.4 * DAY),
          ctx.iso(now - 0.4 * DAY),
        ],
      );
    }
    const podcast = achievementIds.get("Released a 20-episode podcast season");
    if (podcast && priyaId) {
      const promoSender = ctx.userIds.get("isabella_rossi")!;
      const commentId = randomUUID();
      const at = ctx.iso(now - 1.2 * DAY);
      await tx.run(
        "INSERT INTO comments (id, achievement_id, user_id, body, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'visible', ?, ?)",
        [
          commentId,
          podcast.id,
          promoSender,
          "Congrats on the season! I help podcasts grow with guaranteed listener growth packages — DM me for a free audit, limited spots this week.",
          at,
          at,
        ],
      );
      await tx.run(
        `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, resolution_notes, created_at, updated_at)
         VALUES (?, ?, 'comment', ?, 'spam', ?, 'reviewing', ?, ?, ?)`,
        [
          randomUUID(),
          priyaId,
          commentId,
          "Demo report: promotional comment with a solicitation-style call to action.",
          "Checking whether this breaches the self-promotion policy before hiding the comment.",
          ctx.iso(now - 1.0 * DAY),
          ctx.iso(now - 0.6 * DAY),
        ],
      );
    }
    if (priyaId) {
      const kenjiId = ctx.userIds.get("kenji_tanaka")!;
      await tx.run(
        `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, resolution_notes, resolved_by, created_at, updated_at)
         VALUES (?, ?, 'profile', ?, 'impersonation', ?, 'dismissed', ?, ?, ?, ?)`,
        [
          randomUUID(),
          kenjiId,
          ctx.userIds.get("fatima_alzahra")!,
          "Demo report: display name looked unusual to me.",
          "Reviewed the account history and support email. No impersonation found; report dismissed.",
          ctx.adminId,
          ctx.iso(now - 4 * DAY),
          ctx.iso(now - 3.2 * DAY),
        ],
      );
    }
    const amaraId = ctx.userIds.get("amara_okafor");
    const figure = await tx.get<{ id: string; name: string }>("SELECT id, name FROM public_figures WHERE slug = 'chimamanda-ngozi-adichie'");
    if (amaraId && figure) {
      const claimId = randomUUID();
      const at = ctx.iso(now - 1.5 * DAY);
      await tx.run(
        `INSERT INTO public_figure_claims (id, public_figure_id, user_id, relationship, statement, contact_email, verification_status, admin_notes, created_at)
         VALUES (?, ?, ?, 'authorized_representative', ?, 'authorization@example.com', 'pending', '', ?)`,
        [
          claimId,
          figure.id,
          amaraId,
          "Demo claim: I work with the author's literary representatives and can provide a verification letter from her publisher on request.",
          at,
        ],
      );
      await tx.run("UPDATE public_figures SET claim_status = 'claim_pending', updated_at = ? WHERE id = ?", [at, figure.id]);
    }
    await logAudit(tx, {
      action: "seed.demo_data",
      targetType: "platform",
      targetId: "demo",
      metadata: { members: members.length, achievements: achievementIds.size },
      at: nowIso(),
    });
  });
}
