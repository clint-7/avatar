# Security notes

This document describes how AVATAR defends its data and what to check before exposing an instance to real members. It complements the [Security model](../README.md#security-model) section of the README.

## Threat model (summary)

| Asset | Who may access it | How it is protected |
| --- | --- | --- |
| Private evidence files (PDF/JPG/PNG/WebP) | Owner, reviewers, moderators, admins | Private bucket / private directory; short-lived signed URLs; metadata only returned to authorised viewers; magic-byte validation on upload |
| Achievement content before approval | Owner + staff | `getAchievementDetail` returns `null` unless viewer is owner/staff or the achievement is approved, public and the author is not suspended |
| XP ledger & totals | Everyone (aggregates), owner (entries) | Append-only triggers; idempotent keys; totals only change inside the same transaction as the ledger insert; verified XP only minted by review approval |
| Audit log | Admins | Append-only trigger; admin-only routes |
| Auth credentials | Nobody | Local mode: scrypt hashes; session tokens stored as SHA-256 hashes in HttpOnly cookies. Hosted: Supabase Auth |
| Staff actions | role-gated | Route + service checks, self-modification guards, audit records |

## Controls in the codebase

1. **Route-level auth** — `requireUser()` and `requireRole()` (`src/server/auth/session.ts`) run at the top of every protected page and API handler. `requireUser()` rejects suspended accounts.
2. **Service-level authorization** — services load the resource and check ownership/roles before mutating:
   - `loadOwnedAchievement` (evidence add/remove, links, withdraw, resubmit, edit),
   - `forbidSelfReview` (start review, all decisions),
   - `deleteComment` (author or moderator/admin only),
   - `updateReport` and `decideClaim` (role checks inside the service as defence in depth),
   - `adjustXp` / `adminUpdateUser` (admin-only, self-modification blocked, amounts bounded and reason required),
   - blocked-user checks on follow, reaction, comment and profile views.
3. **IDOR resistance** — identifiers are UUIDs generated server-side; every child resource query is scoped by the parent id *and* the owner id (e.g. mission completion `WHERE um.id = ? AND um.user_id = ?`; evidence removal resolves the achievement through `loadOwnedAchievement` first). Tests in `tests/security.test.ts` and `tests/missions.test.ts` assert cross-user attempts fail with 403/404.
4. **Visibility rules** — unapproved achievements are hidden from other members and anonymous visitors; profiles respect `profile_visibility ∈ {public, followers, private}`, `discoverable`, `is_public`, `is_suspended`. Two-way blocks hide content and interaction.
5. **Evidence upload pipeline** (`src/server/evidence-files.ts`, `addEvidenceFile`):
   - limits: max 5 files, max 5 links, 10 MB per file, only PDF/JPEG/PNG/WebP;
   - detection from magic bytes; extension and declared MIME must agree with detected content (generic `application/octet-stream` tolerated only when the extension matches);
   - file names sanitised (path components stripped, unsafe characters replaced, 120-char limit);
   - storage path is generated server-side (`evidence/<userId>/<achievementId>/<uuid>.<ext>`) — client input never controls the path;
   - evidence edits are rejected while a submission is `under_review` or already decided.
6. **Signed URLs** — a URL is only minted by `GET /api/achievements/[id]/evidence/[evidenceId]/url`, which runs `getAchievementDetail` and requires `canViewEvidence` (owner, reviewer, moderator or admin) before signing; everyone else gets a 404. Local mode signs `path:exp` with HMAC-SHA256 (constant-time comparison, 120-second TTL) and `/api/evidence/file` serves the bytes only for a valid, unexpired signature, with `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` and a sandboxing CSP. Hosted mode uses `supabase.storage.from("evidence").createSignedUrl(path, ttl)` with the service-role key kept server-side. A leaked signed URL stops working after the TTL.
7. **Input validation** — zod schemas in `src/lib/validation.ts`; URLs restricted to `http(s)`; slugs/ids constrained by regex; numeric bounds on scores (0–100), XP adjustments (±10,000), weights (sum 100), base XP (10–10,000), mission rewards (1–120); pagination caps.
8. **Rate limiting** — `rateLimit(key, limit, windowMs)` in `src/server/http.ts` (table `rate_limits`, atomic upsert). Applied to login, register, forgot/reset password, change password, account deletion/export, achievement create/edit/evidence/links/action, reactions, comments, follow, block, reports, claims, mission completion, onboarding, profile/settings updates and review actions. Keys combine user id or IP and bucket name.
9. **XP integrity** — see `tests/ledger.test.ts`: duplicate idempotency keys return the existing entry without touching totals; negative or inconsistent flows raise `XP_FLOW_INVALID`; DB triggers reject `UPDATE`/`DELETE` on `xp_ledger` and `audit_logs` unless the internal `ledger_delete_guard` row is present during account deletion.
10. **HTTP headers** — `next.config.ts` adds `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`; `poweredByHeader: false`.

## Supabase / Postgres RLS

`supabase/migrations/0001_initial_schema.sql`:

- enables RLS on every table in `public`;
- revokes default privileges from `anon` and `authenticated`, then grants only what each role needs;
- adds policies such as public read of active reference data, public figures and snapshots; public read of approved+public achievements; owner-only read of evidence rows, ledger entries, notifications, missions and reports; owner-scoped inserts/updates for follows, blocks, reactions, comments, claims and reports;
- leaves `audit_logs`, `platform_settings`, `achievement_reviews`, `rate_limits`, `ledger_delete_guard` and the local-auth tables without browser-role grants;
- creates the private `evidence` bucket with a 10 MB limit and MIME allow-list, and adds no `storage.objects` policies for `anon`/`authenticated` (all access goes through the server).

The Next.js server connects through `DATABASE_URL` (the table owner), so it bypasses RLS; authorization for the app is enforced by the service layer described above. RLS matters if the Supabase anon key or a user JWT is ever used directly against PostgREST/Realtime/Storage from a browser.

## Hardening checklist before going live

- [ ] Use Supabase Auth (or local auth behind HTTPS with `RESEND_API_KEY` configured so reset links are not exposed in API responses).
- [ ] Set `NEXT_PUBLIC_APP_URL` to the HTTPS production origin; cookies become `Secure` automatically.
- [ ] Generate a long random `EVIDENCE_SIGNING_SECRET` if any local-mode storage is used; otherwise storage is handled by Supabase.
- [ ] Set a strong `CRON_SECRET`; never commit `.env.local`.
- [ ] Run the two migrations on a staging Supabase project and verify RLS with the anon key (`SELECT` on `audit_logs` and `achievement_evidence` must return nothing/be denied).
- [ ] Confirm the `evidence` bucket is private in the Supabase dashboard.
- [ ] Configure Supabase Auth redirect allow-list (`/auth/callback`) and email templates.
- [ ] Review admin accounts (promote only trusted people; keep the number small) and revoke unused reviewer/moderator roles in `/admin/users`.
- [ ] Set up database backups / point-in-time recovery on Supabase.
- [ ] If you front the app with a proxy/CDN, make sure client IP headers are forwarded so rate limiting is per real client.
- [ ] Rotate `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `OPENAI_API_KEY`, `RESEND_API_KEY` if they were ever exposed.

## Reporting a vulnerability

This is a self-hosted project without a formal security contact; if you deploy it, replace this section with your own security contact address and response process.
