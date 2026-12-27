# Operations runbook

Day-to-day notes for running AVATAR: roles, common admin tasks, cron, backups and data migration.

## Roles at a glance

| Role | Member app | `/reviews` | `/admin/moderation` | Other `/admin/*` pages & admin APIs |
| --- | --- | --- | --- | --- |
| `user` | ✔ | – | – | – |
| `reviewer` | ✔ | ✔ (cannot review own submissions) | – | – |
| `moderator` | ✔ | – | ✔ (reports, hide comments) | – |
| `admin` | ✔ | ✔ | ✔ | ✔ |

- Staff console shell (`/admin` layout) is visible to `admin` and `moderator`; admin-only pages live in the `(console)` group and redirect other roles to `/admin/moderation`.
- Change roles in `/admin/users` (admins cannot change their own role or suspend themselves) or with SQL:

  ```sql
  UPDATE public.profiles SET role = 'reviewer' WHERE username = 'username';
  ```

- Every role change, suspension, XP adjustment, taxonomy edit, economy edit, claim decision and report resolution is written to `audit_logs` (visible in `/admin/audit`).

## Routine tasks

### Reviewing a submission

1. Sign in as a reviewer/admin and open `/reviews`.
2. Pick a bucket (`Submitted`, `Under review`, `More evidence requested`, or all) and open a submission.
3. Read the AI advisory card (it is decision support only) and open evidence files (signed URLs expire after 2 minutes; re-open to refresh).
4. Click **Start review** to lock the submission, set the five scores (the weighted score and XP preview update live), add notes, then **Approve**, **Reject** or **Request more evidence**.
5. Approving mints verified XP once, updates level/skills, and notifies the member. Re-running the AI pre-assessment never changes the status.

### Correcting XP

- Use **Admin → Users → Adjust XP** (or `POST /api/admin/xp/adjust` with `{ userId, amount, reason }`).
- Adjustments are **unverified** provisional XP, between −10,000 and +10,000, require a reason of at least a few characters, are audited (`xp.adjust`) and notify the member.
- The ledger can never go inconsistent: an adjustment that would push total XP below verified XP or below zero is rejected (`XP_FLOW_INVALID`).
- There is intentionally no way to edit or delete ledger rows. To reverse a mistaken approval, record a negative adjustment (and, if needed, reject/hide the content through the review/moderation workflow).

### Changing the economy

- **Admin → Economy** edits scoring weights (must sum to 100) and the 100 level thresholds (must start at 0 at Level 1 and strictly increase with no level gaps). Anchor milestones (L2 100, L3 250, L5 750, L10 3000, L20 12000, L30 30000, L50 100000, L75 250000, L100 500000) show a drift badge when changed from the published defaults.
- Saving thresholds recomputes every member's level from their total XP in the same transaction and reports how many profiles changed.
- New weights apply to reviews decided after the save; already-awarded XP is not recalculated.
- API: `PUT /api/admin/xp/config`, `PUT /api/admin/levels`.

### Taxonomy

- **Admin → Taxonomy** manages achievement types (base XP 10–10,000, active flag), categories, skills and missions (daily/weekly, reward 1–120, requires-proof, min level, active).
- Deactivating a type/category/skill/mission hides it from new submissions/mission assignment without removing historical data.
- API: `POST/PATCH /api/admin/achievement-types[/:id]`, `PATCH /api/admin/categories/:id`, `POST /api/admin/skills`, `POST /api/admin/missions`.

### Benchmark profiles & claims

- **Admin → Figures** creates and edits public-figure profiles (bio ≥ 20 chars, milestones with estimated XP, sources with http(s) URLs, estimated skills 1–20). Only curated/vetted sources should be used; estimated XP is always labelled as an estimate.
- **Admin → Figures & claims → Ownership claims** (`/admin/figures#claims`) approves or rejects claims. Approving links the profile to the member (`claimed_verified`) and auto-rejects other pending claims for that profile. Rejecting the last pending claim returns the profile to `unclaimed`.
- If `content.json` public-figure content changes, regenerate the seed SQL (`node scripts/generate-seed-sql.mjs`) and apply it; existing rows are left untouched (`ON CONFLICT DO NOTHING`).

### Moderation

- Members can report achievements, comments, profiles and figure claims; duplicates while a report is open/reviewing are blocked.
- **Admin → Moderation** lists reports by status. Moving to `reviewing`/`resolved`/`dismissed` stores resolution notes; resolving a comment report can also hide the comment. Moderators can delete comments directly from the report context via the API (`DELETE /api/comments/:id`) — comment deletion is a soft delete kept for audit.
- Suspending a member (Admin → Users) hides their public content and blocks their access on the next request; their data is retained.

### Leaderboard snapshots & cron

- Snapshots capture the top boards so historical rankings can be shown later.
- Trigger from the admin overview (`Generate snapshots`) or via cron:

  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/snapshots
  ```

- `vercel.json` schedules `GET /api/cron/snapshots` daily at 00:15 UTC. Without `CRON_SECRET`, only a signed-in admin session can trigger it.

### Account deletion

- Members delete their own account in **Settings** (type `DELETE`, enter password in local mode). The transaction removes personal rows (profile cascades to achievements, evidence rows, social rows, notifications, skills, missions), uses the internal ledger guard to remove the member's ledger rows, deletes stored evidence files, deletes the Supabase auth user in hosted mode, and records an `account.delete` audit entry.
- Audit logs are intentionally retained (actor id/username recorded in metadata).

## Local development operations

- `npm run db:reset` deletes `data/ascend.db*` and `data/private-evidence/` (unless `--keep-evidence`); refuses when `DATABASE_URL` is set. Restart `npm run dev` to recreate schema, content and demo data.
- To run without demo data: set `SEED_DEMO_DATA=false` in `.env.local`, run `npm run db:reset`, restart. You can then register your own account; in local mode the first registered user is a normal `user`.
- To promote a local user to admin (SQLite):

  ```bash
  node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('data/ascend.db');db.prepare(\"UPDATE profiles SET role='admin' WHERE username=?\").run('your_username');db.close()"
  ```

- The local database is WAL-mode SQLite with foreign keys enabled. Copy `data/ascend.db` (plus `-wal`/`-shm`, or run a checkpoint) and `data/private-evidence/` together for a backup.

## Hosted operations

### Applying schema changes

- Add new numbered files under `supabase/migrations/` (never edit an applied migration in a shared environment). Apply with `supabase db push` or the SQL editor, then deploy the app.
- The app connects via `DATABASE_URL`; use the direct connection or session pooler.

### Backups

- Supabase: enable Point-in-Time Recovery / scheduled backups on the database and rely on Storage versioning/backup for the `evidence` bucket.
- Local mode: back up `data/` as described above.

### Migrating from local mode to hosted

The data models are identical; there is no automated SQLite → Postgres export script. For a real community, start hosted mode empty (reference content comes from `0002_seed_content.sql`), create the first admin, and re-submit content. Demo rows must not be migrated to production.

### Regenerating reference content SQL

```bash
node scripts/generate-seed-sql.mjs
```

Reads `src/server/seed/content.json`, the default level curve and the default XP weights, and rewrites `supabase/migrations/0002_seed_content.sql` with deterministic IDs and `ON CONFLICT DO NOTHING`. Already-seeded rows are not overwritten — use the admin console to edit them afterwards.

### Logs & health

- Server errors are logged with `[ascend:*]` prefixes (e.g. `[ascend:ai] pre-assessment failed ...`, `[ascend:auth] ...`). AI pre-assessment failures never block submission; the deterministic heuristic result is still stored.
- A missing Postgres schema fails fast at startup with a clear message; check that migrations were applied.
- `GET /robots.txt` and `GET /sitemap.xml` are generated dynamically from `NEXT_PUBLIC_APP_URL`.
