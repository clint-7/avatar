# AVATAR

**Turn real-life achievements into verified XP, levels and a living portfolio.**

AVATAR is a full-stack progression platform. Members submit real-world achievements with private evidence, trained reviewers score and approve them, and only approved achievements mint **verified XP** in an append-only ledger. Alongside verified XP there are skill trees, daily/weekly missions, leaderboards (global, country, region, category, weekly, monthly, rising), a social feed, sourced public-figure benchmark profiles, and a complete staff console for moderation, review and platform economics.

Built with **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Radix primitives · Framer Motion · Recharts · Supabase / Postgres · SQLite**.

> **Zero-config by default.** With no environment variables at all, AVATAR runs locally on a SQLite database (`data/ascend.db`), local cookie sessions and private on-disk evidence storage, and seeds clearly-labelled demo data. Add Supabase/Postgres credentials to run the exact same app on hosted infrastructure — see [Deploying to production](#deploying-to-production).

---

## Table of contents

1. [Quick start](#quick-start)
2. [Demo accounts](#demo-accounts)
3. [Feature tour & pages](#feature-tour--pages)
4. [How progression works](#how-progression-works)
5. [Architecture](#architecture)
6. [Environment variables](#environment-variables)
7. [Scripts](#scripts)
8. [Security model](#security-model)
9. [Supabase setup & migrations](#supabase-setup--migrations)
10. [Deploying to production](#deploying-to-production)
11. [Testing](#testing)
12. [Project structure](#project-structure)
13. [Status, limitations & troubleshooting](#status-limitations--troubleshooting)

---

## Quick start

**Requirements:** Node.js **22.13+** (built-in `node:sqlite`; developed and tested on Node 26) and npm 10+. No database server, Docker or cloud account is needed for local development.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

On first start the app creates `data/ascend.db`, seeds reference content (8 categories, 40 achievement types, 14 skills, 100 level thresholds, 13 missions, 9 sourced benchmark profiles) and — unless `SEED_DEMO_DATA=false` — seeds the demo accounts below with a realistic set of pending and approved achievements, follows, reactions, comments, notifications, a public-figure claim and moderation reports.

- Local evidence files are stored privately under `data/private-evidence/` (never in `public/`).
- `npm run db:reset` wipes the local database and evidence folder so you can start fresh.
- Production build locally: `npm run build && npm start`.

---

## Demo accounts

Demo data is only seeded in local SQLite mode and every demo member is flagged and badged **Demo** throughout the UI. Never run with demo data in production (`DATABASE_URL` automatically disables demo seeding; the seed SQL migration contains reference content only).

| Role | Email | Password | Username |
| --- | --- | --- | --- |
| Admin | `admin@avatar.demo` | `AvatarAdmin!2026` | `@avatar_admin` |
| Reviewer | `reviewer@avatar.demo` | `AvatarReview!2026` | `@maya_reviews` |
| Moderator | `moderator@avatar.demo` | `AvatarMod!2026` | `@sam_moderates` |
| Member | `demo@avatar.demo` | `AvatarDemo!2026` | `@alex_rivera` |

Thirteen further demo members from different countries (`@amara_okafor`, `@kenji_tanaka`, …) populate the leaderboards, discovery and feed. The reviewer account has a queue of pending submissions with synthetic PDF evidence and AI pre-assessments waiting for a human decision.

---

## Feature tour & pages

### Public site (light theme)

| Route | What it does |
| --- | --- |
| `/` | Landing page with live platform stats, the XP model, featured benchmark profiles and an interactive **XP calculator**. |
| `/people` | Sourced public-figure directory with search, category filters and clearly-labelled *estimated* progression. |
| `/people/[slug]` | Public-figure profile: bio, milestones, sources, estimated skills, estimated XP (always labelled) and a **claim this profile** workflow. |
| `/@username` | Member profile: verified vs. provisional XP, level, skill levels, approved achievements, category breakdown, followers/following, compare link. Privacy (`public` / `followers` / `private`) is enforced server-side. |
| `/search` | Unified search over members, approved achievements, benchmark profiles, categories and skills. |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Email + password auth, Google OAuth (when Supabase Auth is configured), and password reset. |
| `/onboarding` | Required first-run wizard: username availability check, display name, country/region, avatar preset, skills and interests. Every new account starts at **Level 1, 0 XP**. |

### Member app (dark theme, requires session + completed onboarding)

| Route | What it does |
| --- | --- |
| `/dashboard` | Level ring, verified/provisional XP, rank summary, next milestones, category breakdown, skill progress, recent achievements and active missions. |
| `/achievements/new` | Achievement submission form across 8 categories, with type/base-XP picker, completion date, skills, project flag and up to 5 links. |
| `/achievements/[id]` | Achievement detail: status timeline, score breakdown, XP award, reviews, reactions, comments, report action. **Approved, public achievements are readable without an account** (shareable public URL, lightweight public header); pending/private ones return 404 to everyone except the owner and staff, and evidence is never shown to other members. Owners get private evidence management; reviewers get a shortcut into the review workspace. |
| `/achievements` | Achievement history with status filters and counts. |
| `/skills` | Skill tree grouped by branch: levels 1–20, XP progress, unlocked/locked skills and which approved achievements contributed. |
| `/missions` | Daily (3) and weekly (2) missions with proof notes/links, reward preview and capped XP progress. |
| `/leaderboard` | Leaderboards with tabs for **Verified XP / Total XP**, period (all-time, season, weekly, monthly, rising) and scope (global, country, region), pagination and the viewer's own rank. |
| `/leaderboard/category` | Per-category verified-XP leaderboards. |
| `/discover` | Find members by search, country, category or skill; sort by XP, newest or rising. |
| `/feed` | Activity feed of approved public achievements from people you follow (and discovery suggestions when your feed is quiet). |
| `/compare` | Side-by-side comparison of any two members: XP, level, rank, category XP and skills. |
| `/notifications` | Follows, reactions, comments, review decisions, level-ups, claims and admin adjustments; mark individual or all as read. |
| `/settings` | Profile editing, privacy/notification preferences, password change (local mode), JSON account export, and account deletion (type `DELETE` + password). |
| `/reviews` | **Review dashboard** for reviewers + admins: queue buckets, filters, evidence viewer with signed URLs, five scoring sliders with live weighted score and XP preview, AI advisory panel, notes, and approve / reject / request more evidence / start review / rerun AI. Self-review is blocked. |

### Staff console

| Route | Access | What it does |
| --- | --- | --- |
| `/admin` | Admin | Overview KPIs, 7-day approvals, pending work and recent audit activity. |
| `/admin/users` | Admin | Search/filter members, change roles, suspend/reactivate accounts, adjust XP (±10,000 with audited reason). |
| `/admin/economy` | Admin | Scoring weights (must sum to 100), 100 editable level thresholds with anchor-milestone drift badges, preview calculator. Saving recomputes every member's level in the same transaction. |
| `/admin/taxonomy` | Admin | Create/edit achievement types & base XP, categories, skills and missions. |
| `/admin/figures` | Admin | Create/edit benchmark profiles with milestones, sources and estimated skills — and, in the **Ownership claims** section (`#claims`), approve/reject public-figure claims. |
| `/admin/moderation` | Admin + Moderator | Report queue: open / reviewing / resolved / dismissed, resolution notes and optional comment hiding. |
| `/admin/audit` | Admin | Searchable, filterable, paginated append-only audit trail with expandable metadata. |

Additional routes: `/auth/callback` (Supabase OAuth / email-confirmation code exchange), `robots.txt`, a dynamic `sitemap.xml`, custom `not-found` and `error` boundaries.

---

## How progression works

### XP model

| Concept | Rule |
| --- | --- |
| **Verified XP** | Minted **only** when a reviewer or admin approves an achievement. Ledger kind `achievement`, `verified = true`. Idempotency key `achievement:<id>` makes double-awards impossible. |
| **Provisional XP** | Mission rewards (capped, unverified) and administrator adjustments (unverified, ±10,000, audited). Counts toward total XP and level but never inflates verified XP or verified leaderboards. |
| **Invariant** | `0 ≤ verified_xp ≤ total_xp` is enforced inside every ledger write; `profiles.total_xp`, `verified_xp` and `level` are updated in the same transaction as the ledger insert. |
| **Append-only ledger** | `xp_ledger` and `audit_logs` reject `UPDATE` and `DELETE` via database triggers (SQLite and Postgres). The single exception is account deletion, which briefly enables an internal `ledger_delete_guard` row in the same transaction to remove only that member's ledger rows. |

### Scoring & XP formula

```
weighted score = 0.25·difficulty + 0.25·impact + 0.15·consistency + 0.20·originality + 0.15·evidence_quality
XP awarded     = round(base XP × weighted score / 100)
```

Each sub-score is 0–100. Base XP comes from the achievement type (100–1,000 by default). Weights are configurable by admins and validated to sum to 100. Approving an achievement also credits the full awarded XP to each tagged skill's XP (up to 4 skills per achievement; skills use a separate 1–20 curve and never affect account-level XP).

### Levels 1–100

Default anchors: **L1 = 0, L2 = 100, L3 = 250, L5 = 750, L10 = 3,000, L20 = 12,000, L30 = 30,000, L50 = 100,000, L75 = 250,000, L100 = 500,000** XP, linearly interpolated between anchors. Thresholds are stored in the database and editable in `/admin/economy`. Titles run from *Initiate* (L1) through *Builder*, *Pathfinder*, *Vanguard*, *Sovereign* to *Transcendent* (L100).

### Verification workflow

`submitted → under_review → approved | rejected | more_evidence_requested → (resubmit) → submitted`

- Members can withdraw a submission while it is pending.
- While `under_review` the submission and its evidence are locked.
- If a reviewer requests more evidence, the member can add evidence (at least one new item required) and resubmit.
- Rejected or withdrawn submissions free the duplicate fingerprint (normalised title + category); the partial unique index `achievements_active_fingerprint` blocks duplicate active/approved entries.
- Reviewers can never review their own submissions (`SELF_REVIEW_FORBIDDEN`), enforced in the service layer.
- Every state change writes a review row and an audit log entry; members are notified of decisions.

### AI-assisted pre-assessment

- Runs automatically when an achievement is created, and on demand from the review workspace.
- Uses a transparent deterministic heuristic by default (difficulty, description depth, evidence count/type, consistency, originality signals) and an **optional OpenAI-compatible provider** when `OPENAI_API_KEY` is set.
- Stored as an advisory `ai_assessment` review with weighted score, confidence, missing-evidence list, fraud indicators and one of four recommendations: `recommend_approve`, `needs_manual_review`, `recommend_more_evidence`, `recommend_reject`.
- **It never changes the submission status and never awards XP.** A human decision is always required.

### Evidence

- Up to 5 files (PDF, JPEG, PNG, WebP; max 10 MB each) and 5 http(s) links per achievement.
- Files are validated by **magic bytes** (not extension or declared MIME alone); the extension and declared type must agree with the detected content. File names are sanitised and path components stripped.
- Storage is private. Supabase mode uses the private `evidence` bucket with short-lived signed URLs; local mode stores files outside `public/` and serves them only through `/api/evidence/file` with an HMAC-signed, expiring URL.
- Only the owner, reviewers, moderators and admins can view evidence; other members see an approved achievement's public fields and never its evidence list.

### Missions

- Each member receives 3 deterministic daily missions and 2 weekly missions (chosen by hashing user + period + mission).
- Completing a mission may require a proof note (≥ 5 chars) or an http(s) link.
- Rewards are provisional XP, clamped to the **daily cap of 75 XP** and **weekly cap of 220 XP**. Periods roll over automatically by UTC day / ISO week.

### Leaderboards & snapshots

- Default metric is **verified XP**, so provisional XP can never buy rank. "Total XP" is an explicit opt-in tab.
- Scopes: global, country, region, category. Periods: all-time, season (quarter), weekly, monthly, rising (14-day window from the ledger).
- Only public, non-suspended members with positive XP appear. Private/suspended members receive no rank summary.
- Snapshots of the top boards can be generated by admins or by cron (`GET/POST /api/cron/snapshots` with `Authorization: Bearer $CRON_SECRET`, or an admin session when no secret is set).

### Public figures (benchmark profiles)

- Curated, sourced profiles of well-known people with milestones and **estimated** XP/skills, always labelled as estimates and never mixed into member XP or member leaderboards.
- Estimated XP is derived at read time as the sum of milestone estimates (never stored redundantly).
- Claim workflow: a member submits a claim (relationship, statement, contact email) → the profile shows `claim_pending` → an admin approves or rejects in `/admin/figures#claims`. Approval links the profile to the member (`claimed_verified`) and rejects other pending claims.

---

## Architecture

```
Browser ──▶ Next.js 16 App Router (RSC pages + client islands)
              │  proxy.ts: optimistic redirect for signed-out app routes (UX only)
              ├─▶ Route handlers /api/**  (zod validation → service → response envelope)
              ├─▶ Server services src/server/services/**  (all business rules & authorization)
              ├─▶ Data layer src/server/db/**  ── SQLite (node:sqlite, default)  ── or ── PostgreSQL (pg Pool)
              ├─▶ Auth adapter src/server/auth/**  ── local scrypt cookie sessions  ── or ── Supabase Auth (@supabase/ssr)
              └─▶ Storage adapter src/server/storage.ts  ── local private disk + HMAC URLs  ── or ── Supabase Storage signed URLs
```

**Dual-dialect data layer.** Every query is written in a SQL subset that runs unchanged on SQLite and Postgres: app-generated UUIDs and ISO timestamps, `?` placeholders (rewritten to `$n` by `PostgresDb`), booleans as `0/1`, JSON stored as `TEXT` and parsed at the mapper boundary, `LOWER()` for case-insensitive matches, `ON CONFLICT`/`RETURNING`. `SqliteDb` runs in WAL mode with foreign keys on and serialises access through an async queue. When `DATABASE_URL` is set, `PostgresDb` is used instead; if the schema is missing it fails fast with a clear "apply the migrations" message. Demo seeding is disabled whenever `DATABASE_URL` is set.

**Mode selection** (`src/server/env.ts`):

| Capability | Local mode (default) | Hosted mode |
| --- | --- | --- |
| Auth | `NEXT_PUBLIC_SUPABASE_URL` + anon key unset → local users, scrypt password hashes, `avatar_session` HttpOnly cookie | Supabase Auth (email/password + optional Google OAuth); profiles bootstrapped by `ensureProfileForAuthUser` on first authenticated request |
| Database | SQLite file `data/ascend.db` | Postgres via `DATABASE_URL` (run `supabase/migrations/*.sql` first) |
| Evidence storage | Private directory `data/private-evidence` + signed `/api/evidence/file` URLs | Private Supabase Storage bucket `evidence` + `createSignedUrl` via service role key |
| Email (password reset) | Reset link returned in the API response for development + logged server-side | Supabase Auth reset email, or Resend when `RESEND_API_KEY` is set |
| AI pre-assessment | Deterministic heuristic | Heuristic or OpenAI-compatible model when `OPENAI_API_KEY` is set |

**Request flow.** Route handlers wrap services in `handleApi`, which maps thrown `ApiError`s to `{ error: { code, message, fieldErrors? } }` with the right HTTP status, and uses `requireUser` / `requireRole` before calling a service. Services re-check ownership and roles so that IDOR and privilege bugs cannot slip through even if a route forgets a check (see [Security model](#security-model)).

**UI system.** Tailwind v4 design tokens in `src/app/globals.css`; app and admin surfaces use a deep charcoal/violet dark theme, public pages are wrapped in a `.theme-light` scope. UI primitives live in `src/components/ui/*` (button, badge, card, dialog, tabs, sliders, switch, progress, pagination, avatar, etc.); fonts are Space Grotesk (display) and Manrope (body) self-hosted via `@fontsource-variable`. Level-ups trigger a deterministic confetti burst via `celebrateLevelUp()` and `CelebrationHost`.

---

## Environment variables

Copy `.env.example` to `.env.local` and fill in only what you need. **All variables are optional for local development.**

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public | Canonical origin used for OAuth redirects, password-reset links, metadata and `sitemap.xml`. Defaults to the request origin. Set to `https://your-domain` in production. |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL. Together with the anon key, switches auth to Supabase Auth. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon/publishable key (used only for Auth). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Uploads/reads private evidence via Storage and deletes auth users on account deletion. Never expose to the client. |
| `DATABASE_URL` | **Server only** | Postgres connection string (Supabase direct or session-pooler connection, port 5432 recommended). When set, the app uses Postgres instead of SQLite. |
| `ASCEND_DB_PATH` | Server | Local SQLite path override (default `data/ascend.db`; `:memory:` for ephemeral runs). |
| `ASCEND_STORAGE_DIR` | Server | Local private evidence directory override (default `data/private-evidence`). |
| `SEED_DEMO_DATA` | Server | `false` disables demo seeds in local mode (default `true`). Ignored when `DATABASE_URL` is set. |
| `EVIDENCE_SIGNING_SECRET` | Server | HMAC secret for local signed evidence URLs. Falls back to a key derived from `SUPABASE_SERVICE_ROLE_KEY`, then to an auto-generated `data/.signing-secret`. |
| `OPENAI_API_KEY` | Server | Optional. Enables model-backed AI pre-assessment via an OpenAI-compatible chat completions endpoint. |
| `OPENAI_BASE_URL` | Server | Optional. Defaults to `https://api.openai.com/v1`. |
| `AI_MODEL` | Server | Optional. Defaults to `gpt-4o-mini`. |
| `RESEND_API_KEY` | Server | Optional. Sends password-reset emails in local-auth mode through Resend. |
| `EMAIL_FROM` | Server | From address for Resend (e.g. `AVATAR <noreply@yourdomain>`). |
| `CRON_SECRET` | Server | Bearer secret protecting `/api/cron/snapshots`. When unset, only signed-in admins may trigger snapshots. |

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server at <http://localhost:3000>. |
| `npm run build` / `npm start` | Production build and server. |
| `npm run lint` | ESLint (flat config, Next core-web-vitals + React Compiler rules). |
| `npm run typecheck` | `tsc --noEmit` across app, services and tests. |
| `npm test` / `npm run test:watch` | Vitest suite (71 tests in 8 files). |
| `npm run smoke` | HTTP smoke test (`scripts/smoke-test.mjs`) against a running server (`SMOKE_BASE_URL`, default `http://localhost:3000`). Signs in with the demo staff accounts and walks the full journey — 102 checks. Creates a throwaway member, achievement and benchmark profile, so run it against local/staging only (then `npm run db:reset` to get a clean demo database back). |
| `npm run db:reset` | Delete the local SQLite DB + local evidence files (refuses to run when `DATABASE_URL` is set). Flags: `--keep-evidence`. |
| `node scripts/generate-seed-sql.mjs` | Regenerate `supabase/migrations/0002_seed_content.sql` from `src/server/seed/content.json` + the default level curve/weights. |

---

## Security model

- **Authentication:** Supabase Auth in hosted mode; local mode uses scrypt-hashed passwords (`salt:hash`), opaque 256-bit session tokens stored as SHA-256 hashes, HttpOnly + SameSite=Lax cookies, and single-use expiring password-reset tokens.
- **Authorization on the server, twice:** every app page calls `requireUser()`/`requireRole()`/`getSessionUser()`; every API route enforces roles; services additionally check resource ownership (evidence, withdrawal, comments, missions, claims) and staff roles (report moderation, claim decisions) so IDOR/privilege mistakes fail closed.
- **Suspended accounts:** can still be recognised by `getSessionUser()` so the proxy redirects them to `/login?error=suspended`, but every data call rejects them and their content is hidden from the public.
- **Row Level Security (Supabase):** `0001_initial_schema.sql` enables RLS on all 32 tables, revokes default privileges from `anon`/`authenticated`, and grants least-privilege access with owner-scoped policies. Server-only tables (users' ledgers are read-only to their owner, `audit_logs`, `platform_settings`, `achievement_reviews`, `rate_limits`, `ledger_delete_guard`, local auth tables) are never writable by browser roles. The app itself connects through `DATABASE_URL` (table owner, bypasses RLS) — RLS is the second line of defence for anyone using the anon key against PostgREST.
- **Private evidence by default:** files live in a private bucket/directory; the API only returns evidence metadata to the owner and staff; downloads go through short-lived signed URLs. Magic-byte validation rejects disguised files (e.g. an executable renamed `.pdf`).
- **Immutable money trail:** `xp_ledger` and `audit_logs` are append-only via triggers; XP idempotency keys prevent duplicate awards under concurrency; admin XP adjustments and all staff actions are audited.
- **Rate limiting:** credential and write-heavy endpoints are throttled through a database-backed sliding-window `rateLimit()` helper (`rate_limits` table) with `429` + `Retry-After`.
- **Input validation:** every mutation is parsed with zod schemas (`src/lib/validation.ts`); usernames, URLs (http/https only), slugs, dates, hex colours, proof notes and limits are validated server-side. Dynamic user content is rendered as text by React (no `dangerouslySetInnerHTML`).
- **Headers:** `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`; `poweredByHeader` disabled. Evidence downloads set `Cache-Control: private, no-store`.
- **Secrets:** none are committed. `.env*.local` and `/data/` are git-ignored; the service-role key and `DATABASE_URL` are only read in server modules.
- **Account export & deletion:** `/api/account/export` returns the member's own data as JSON; `/api/account` deletion requires typing `DELETE` (and the password in local mode), removes personal rows with the ledger guard, deletes private evidence files/prefix and the auth user, and leaves an `account.delete` audit entry.\n- **Public read surface:** only the landing page, `/people*`, `/search`, `/@username`, auth pages and `/achievements/[id]` are reachable signed-out. The achievement page asks the service layer for the record *with the anonymous viewer*, so it is null (→ 404) unless the achievement is approved, public and its author is not suspended; the response then contains no evidence metadata, AI assessment or internal review history. The proxy only skips its login bounce for that path — the page and service still decide.

---

## Supabase setup & migrations

Migrations live in `supabase/migrations/`:

| File | Contents |
| --- | --- |
| `0001_initial_schema.sql` | All 32 tables, indexes, partial unique active-fingerprint index, append-only trigger functions for `xp_ledger`/`audit_logs`, RLS enablement + grants + policies, and the private `evidence` storage bucket (10 MB limit; PDF/JPEG/PNG/WebP MIME allow-list). |
| `0002_seed_content.sql` | Idempotent reference content generated from `src/server/seed/content.json`: categories, achievement types, skills, 100 level thresholds, platform settings (`xp_weights`, `seed_version`), missions, and 9 benchmark profiles with milestones and sources. No demo members, achievements or XP. |

### Steps

1. **Create a Supabase project** (or any Postgres 14+ database).
2. **Apply migrations in order** using one of:
   - Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`
   - SQL editor: paste `0001_initial_schema.sql`, run it, then paste and run `0002_seed_content.sql`
   - `psql "$DATABASE_URL" -f supabase/migrations/0001_initial_schema.sql` then `-f supabase/migrations/0002_seed_content.sql`
3. **Auth settings** (Supabase dashboard → Authentication):
   - Enable Email provider. Decide whether email confirmation is required.
   - Set **Site URL** to `NEXT_PUBLIC_APP_URL` and add `https://<your-domain>/auth/callback` to the redirect allow-list.
   - Optional Google login: enable the Google provider with your OAuth client ID/secret and add the Supabase callback URL to Google Cloud. No code changes are needed; the "Continue with Google" button appears automatically when Supabase Auth is configured.
4. **Storage:** the migration creates the private `evidence` bucket when the `storage` schema exists. If you ran the SQL on plain Postgres, create the bucket in the Supabase dashboard as private with a 10 MB file limit and allowed MIME types `application/pdf`, `image/jpeg`, `image/png`, `image/webp` (do **not** add public `storage.objects` policies).
5. **Configure the app** with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` (direct or session-pooler connection, **not** the transaction pooler), `NEXT_PUBLIC_APP_URL`.
6. **First admin:** register a normal account, complete onboarding, then run:

   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE username = 'your_username';
   ```

   Sign out and back in. Grant `reviewer` / `moderator` roles the same way or from `/admin/users`. Reviewers can review; moderators can handle reports (`/admin/moderation`); admins can do everything.
7. **Cron (optional):** set `CRON_SECRET` and schedule a daily `GET /api/cron/snapshots` with `Authorization: Bearer <CRON_SECRET>`. The included `vercel.json` does this on Vercel.

> **Verification status:** the migrations were authored carefully against the same schema the app uses, and the SQLite equivalents are covered by the test suite, but **no live Postgres/Supabase instance was available while building this project**, so `0001`/`0002` have not been executed against a real Postgres server here. Before going live, run them on a Supabase branch or local `supabase start` + `supabase db reset` and click through registration, onboarding, submission, review approval, leaderboards and evidence download once.

---

## Deploying to production

### Option A — Vercel + Supabase (recommended serverless setup)

1. Push this repository to GitHub/GitLab.
2. Complete [Supabase setup](#supabase-setup--migrations) (migrations + storage bucket + Auth URLs).
3. Import the repo in Vercel. Framework preset: **Next.js** (build `npm run build`, install `npm install`).
4. Add environment variables in Vercel (Production + Preview):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`, and optionally `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AI_MODEL`, `RESEND_API_KEY`, `EMAIL_FROM`.
5. Deploy, then set `NEXT_PUBLIC_APP_URL` and Supabase Auth redirect URLs to your production domain and redeploy if needed.
6. Promote your account to admin with the SQL in step 6 above.
7. `vercel.json` schedules the leaderboard snapshot cron daily at 00:15 UTC. Vercel automatically sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is configured (Pro plan or adjust the schedule as needed).

**Why hosted mode is required on serverless:** Vercel functions have an ephemeral filesystem — the default SQLite file and local evidence directory will not persist. Set `DATABASE_URL` and the Supabase variables so data lives in Postgres and evidence in Supabase Storage.

### Option B — Any Node host with a persistent disk (VPS, container, VM)

```bash
npm ci
npm run build
NODE_ENV=production npm start
```

You can run either:
- **Hosted mode** (same env vars as Vercel), or
- **Local mode** with a persistent volume for `data/` (`ASCEND_DB_PATH`, `ASCEND_STORAGE_DIR`), a strong `EVIDENCE_SIGNING_SECRET`, `SEED_DEMO_DATA=false`, and `NEXT_PUBLIC_APP_URL` set. Local mode is single-node: SQLite serialises writes inside one process; it is not designed for multi-instance deployments. Put it behind HTTPS (reverse proxy) so the `Secure` cookie flag is active.

Set `CRON_SECRET` and call `GET /api/cron/snapshots` from system cron / GitHub Actions daily.

---

## Testing

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm test            # vitest run — 71 tests, 8 files
npm run build       # production build
```

The Vitest suite runs against an isolated in-memory SQLite database with local auth/storage adapters, demo seeding off by default and a fixed test signing secret (`tests/setup.ts`). `tests/helpers.ts` provides direct user creation, a minimal PDF/PNG generator and a fresh-DB reset.

| File | Coverage |
| --- | --- |
| `tests/seed.test.ts` | Demo seed runs cleanly through the real XP engine and creates the expected members, achievements, ledger rows, follows, reactions and comments. |
| `tests/xp-levels.test.ts` | Weight validation, weighted score formula, XP rounding and clamping, season/day/week keys; level curve anchors (L1–L100), boundary levels, progress maths, admin threshold validation, milestone drift, skill curve, level titles. |
| `tests/ledger.test.ts` | Append on ledger + profile totals + level in one transaction; idempotent duplicate key never double-awards; verified vs. unverified separation; negative/inconsistent flows rejected; append-only triggers on `xp_ledger` and `audit_logs`; guarded deletion during account removal; audited/notified admin adjustments with bounds. |
| `tests/workflow.test.ts` | Full submission lifecycle: creation at 0 XP with AI pre-assessment, duplicate fingerprint on the partial unique index, visibility rules, magic-byte evidence validation, start review locking, approve → exact XP once → level/ledger, re-decision refusal, self-review block, request-evidence → resubmit → reject, withdraw, invalid category/type pairs. |
| `tests/security.test.ts` | File magic-byte detection for PDF/JPEG/PNG/WebP, empty/oversized/spoofed/mismatched uploads, filename sanitisation, signed URL tamper resistance, traversal rejection, rate-limit window and 429, IDOR attempts on evidence/withdrawal, account export, suspension hiding content, self-modification guards, full account deletion incl. evidence files, ledger guard cleanup and audit. |
| `tests/missions.test.ts` | Deterministic 3 daily + 2 weekly assignment, proof requirement and link validation, cross-user IDOR refusal, double-completion and expired-window rejection, daily 75 / weekly 220 caps, unverified ledger entries, next-day rollover. |
| `tests/social.test.ts` | Follow/unfollow + notification + audit, reactions (valid types, toggling, switching, self-reaction, disabled reactions), comments (add, ownership/moderator soft-delete, disabled comments, unapproved targets), two-way blocks, reports (self-report, duplicates, moderator-only resolution, comment hiding, previews), discovery/search/compare, private profile hiding. |
| `tests/platform.test.ts` | Leaderboard normalisation, verified vs. total ranking, private/suspended exclusions, country/region/category scopes, weekly/monthly/season windows, pagination, rank summary, snapshots; admin XP weights (validation, audit, applied to next review), level-curve replacement and profile recomputation, taxonomy/mission/skill CRUD + audit actions, public-figure create/edit with derived estimated XP, full claim workflow (pending → approved/rejected, duplicate refusal, notifications, audits), admin user search and audit log filters. |

**Automated HTTP smoke test:** with a server running on seeded local data (`npm run dev`, or `npm run build && npm start`), run `npm run smoke` (set `SMOKE_BASE_URL` if not on `http://localhost:3000`). It exercises 102 checks against the real HTTP surface: public pages and 404s, anonymous redirects, registration → onboarding → dashboard, submission → magic-byte PDF upload (and a disguised-executable rejection) → evidence lock while under review → reviewer approval → exact XP → level-up → duplicate decision refused, signed evidence URL + tamper rejection, public visibility before/after approval (including anonymous 404 for a pending achievement), evidence access control for another member/anonymous, reactions/comments/follow, leaderboards (global, country, category), logout, the full admin console, benchmark-profile create/edit at runtime, and role redirects for reviewers/moderators. It creates throwaway rows, so run it on local/staging data only.

**Manual smoke test** (after `npm run dev`, demo data seeded): sign in as `demo@avatar.demo` → dashboard shows verified and provisional XP → submit an achievement with a PDF → sign in as `reviewer@avatar.demo` → `/reviews` → open the submission, adjust sliders, approve → sign back in as the member and confirm XP/level/leaderboard updated and evidence still opens only for the owner/staff. Then check `/admin` pages as `admin@avatar.demo`, and `/admin/moderation` as `moderator@avatar.demo`.

**Not covered by automated tests:** live Supabase Auth (email confirmation, Google OAuth), Postgres execution of `0001`/`0002`, Supabase Storage signed URLs, real OpenAI/Resend calls, and browser-level end-to-end tests (there is no Playwright/Cypress suite; the UI was verified via typecheck, lint, build and HTTP smoke checks).

---

## Project structure

```
├─ src/
│  ├─ app/
│  │  ├─ (public)/          landing, people, people/[slug], [handle] (→ /@username), search
│  │  ├─ (auth)/            login, register, forgot-password, reset-password, onboarding
│  │  ├─ (app)/             dashboard, feed, achievements (list + new), skills, missions,
│  │  │                     leaderboard[/category], discover, compare, notifications,
│  │  │                     settings, reviews, admin/{,users,economy,taxonomy,figures,audit,moderation}
│  │  ├─ achievements/[id]/ achievement detail (public for approved achievements; app shell when signed in)
│  │  ├─ api/               49 route handlers (auth, account, achievements, evidence, reviews,
│  │  │                     social, missions, leaderboards, claims, admin, cron)
│  │  ├─ auth/callback/     Supabase OAuth / email-confirmation code exchange
│  │  ├─ globals.css        Tailwind v4 tokens, themes, base styles
│  │  ├─ error.tsx, not-found.tsx, robots.ts, sitemap.ts, layout.tsx
│  ├─ components/           ui primitives, layout shells, auth, achievements, reviews,
│  │                        leaderboard, social, admin, public components
│  ├─ lib/                  pure helpers shared by client & server: xp, levels, skills,
│  │                        validation (zod), constants, countries, types, client fetch helpers
│  ├─ server/
│  │  ├─ db/                dialect interface, SqliteDb, PostgresDb, schema-sqlite.ts, getDb/withTransaction
│  │  ├─ auth/              session resolution, local + Supabase register/login/reset services
│  │  ├─ services/          achievements, reviews, xp, assessment, missions, social, leaderboards,
│  │  │                     profiles, public-figures, admin, taxonomy, levels, settings, notifications, audit
│  │  ├─ seed/              content.json + content seeder + demo seed data
│  │  ├─ evidence-files.ts  magic-byte validation & metadata
│  │  ├─ storage.ts         local private storage + signed URLs | Supabase Storage adapter
│  │  ├─ http.ts            handleApi, rate limiting, pagination, JSON helpers
│  │  └─ env.ts, errors.ts, mappers.ts, crypto.ts, email.ts
│  └─ proxy.ts              optimistic cookie-based redirects (Next 16 replacement for middleware)
├─ supabase/migrations/     0001_initial_schema.sql, 0002_seed_content.sql
├─ scripts/                 generate-seed-sql.mjs, reset-local-db.mjs
├─ tests/                   Vitest suite + setup + helpers
├─ docs/                    SECURITY.md, OPERATIONS.md
├─ vercel.json              daily leaderboard-snapshot cron
├─ .env.example
└─ archive/nexora/          previous unrelated project (archived, git-ignored)
```

---

## Status, limitations & troubleshooting

### What is implemented and verified here

- All 20+ required pages and flows exist and build: landing, login, register, onboarding, dashboard, public profile, submission, achievement detail/history, skill tree, global & category leaderboards, discover, benchmark directory & profile, missions, notifications, settings, review dashboard, admin console (overview, users, economy, taxonomy, figures, claims, moderation, audit), feed, search, compare, password reset.
- `npm run typecheck`, `npm run lint`, `npm test` (71 passing) and `npm run build` succeed in this environment.
- Local mode (SQLite + local auth + local private evidence + demo data) is fully functional end to end.

### Honest limitations

- **No hosted credentials were available during development.** Supabase Auth/Signup with email confirmation, Google OAuth, Supabase Storage signed URLs, Resend email and OpenAI-compatible pre-assessment are implemented as adapters but have not been exercised against live services.
- **The Postgres migrations have not been executed against a live Postgres/Supabase database here** (no Docker/psql/Supabase CLI available). They are the first thing to validate in staging (`supabase db reset` or SQL editor). If Postgres rejects any statement, fix it in `supabase/migrations/` rather than in the app SQL.
- **In-process background work:** AI pre-assessment runs inline during the create/rerun request (with failure isolation) rather than in a job queue.
- **Evidence previews:** image and PDF evidence open via signed URLs in a new tab; there is no inline PDF renderer or image annotation.
- **Avatars:** preset gradient/initial avatars only (no user avatar uploads).
- **Search:** SQL `LIKE`-based search suited to the dataset sizes here; swap in Postgres full-text search/trigram indexes for large communities.
- **Rate limiting:** stored in the `rate_limits` table via `rateLimit()`; behind a proxy, ensure client IP headers are forwarded so per-IP limits are meaningful.
- **Local-mode password reset without Resend:** the reset link is returned to the requesting browser and logged on the server as a development convenience — do not run local-auth mode publicly without setting `RESEND_API_KEY` (or use Supabase Auth).
- **Demo personas:** all demo accounts, their achievements, synthetic evidence files, reviews and benchmark-profile data are fictional/synthetic and labelled as such in the UI.

### Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Postgres is reachable but the AVATAR schema is missing` | Apply `supabase/migrations/0001_initial_schema.sql` and `0002_seed_content.sql` (see [Supabase setup](#supabase-setup--migrations)). |
| `no such module: node:sqlite` or SQLite errors on startup | Use Node.js 22.13+ (Node 24/26 recommended). |
| Demo accounts missing | Demo seeding only runs in local mode on an empty database. Run `npm run db:reset` and restart with `SEED_DEMO_DATA` unset/`true`. |
| Signed evidence links expire quickly | That is intentional (short TTL). Re-open the achievement to mint a fresh URL via `/api/achievements/[id]/evidence/[evidenceId]/url`. |
| `db:reset` refuses to run | It will not touch Postgres. Unset `DATABASE_URL` or use `supabase db reset` instead. |
| Forgot-password shows no email | Configure `RESEND_API_KEY` + `EMAIL_FROM` (local auth) or use the Supabase reset email. In local mode without Resend the response contains a development reset link. |
| Google button not visible on login | Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, enable Google in Supabase Auth, and restart. |

See [`docs/SECURITY.md`](docs/SECURITY.md) for the threat model and hardening checklist, and [`docs/OPERATIONS.md`](docs/OPERATIONS.md) for runbook notes (roles, XP corrections, migrations, cron, backups).
