-- ============================================================================
-- AVATAR — initial schema (Supabase / Postgres)
-- ============================================================================
-- Mirrors src/server/db/schema-sqlite.ts. The application talks to Postgres
-- through DATABASE_URL (the table owner / service connection), which bypasses
-- RLS; the policies below are defence-in-depth for direct PostgREST access
-- with the anon / authenticated Supabase roles.
--
-- Conventions (kept identical to SQLite so one SQL dialect serves both):
--   * ids            TEXT (UUID strings supplied by the application)
--   * timestamps     TEXT ISO-8601 UTC
--   * booleans       INTEGER 0/1 with CHECK constraints
--   * JSON payloads  TEXT (parsed by the application)
--
-- Apply with:  supabase db push   (or psql "$DATABASE_URL" -f this file)
-- Then:        supabase/migrations/0002_seed_content.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Reference / configuration
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  updated_by  TEXT
);

CREATE TABLE IF NOT EXISTS public.categories (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT 'sparkles',
  color       TEXT NOT NULL DEFAULT '#8b5cf6',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.achievement_types (
  id          TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES public.categories(id),
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_xp     INTEGER NOT NULL CHECK (base_xp BETWEEN 10 AND 10000),
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS achievement_types_category_idx ON public.achievement_types(category_id);

CREATE TABLE IF NOT EXISTS public.skills (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT 'sparkles',
  color       TEXT NOT NULL DEFAULT '#a78bfa',
  branch      TEXT NOT NULL DEFAULT 'general',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.level_thresholds (
  level       INTEGER PRIMARY KEY CHECK (level BETWEEN 1 AND 100),
  xp_required INTEGER NOT NULL UNIQUE CHECK (xp_required >= 0)
);

-- ----------------------------------------------------------------------------
-- People
-- ----------------------------------------------------------------------------

-- Profile ids equal auth.users.id for Supabase Auth users. Rows are created by
-- the application on first authenticated request (ensureProfileForAuthUser),
-- which also creates the matching profile_settings row.
CREATE TABLE IF NOT EXISTS public.profiles (
  id                   TEXT PRIMARY KEY,
  username             TEXT NOT NULL UNIQUE,
  display_name         TEXT NOT NULL,
  bio                  TEXT NOT NULL DEFAULT '',
  avatar_url           TEXT NOT NULL DEFAULT 'preset:violet',
  country_code         TEXT,
  region               TEXT,
  role                 TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'reviewer', 'moderator', 'admin')),
  total_xp             INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
  verified_xp          INTEGER NOT NULL DEFAULT 0 CHECK (verified_xp >= 0 AND verified_xp <= total_xp),
  level                INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
  onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0, 1)),
  is_public            INTEGER NOT NULL DEFAULT 1 CHECK (is_public IN (0, 1)),
  is_suspended         INTEGER NOT NULL DEFAULT 0 CHECK (is_suspended IN (0, 1)),
  is_demo              INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  interests            TEXT NOT NULL DEFAULT '[]',
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS profiles_verified_xp_idx ON public.profiles(verified_xp DESC);
CREATE INDEX IF NOT EXISTS profiles_country_idx ON public.profiles(country_code);
CREATE INDEX IF NOT EXISTS profiles_region_idx ON public.profiles(region);

CREATE TABLE IF NOT EXISTS public.profile_settings (
  profile_id         TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  profile_visibility TEXT NOT NULL DEFAULT 'public' CHECK (profile_visibility IN ('public', 'followers', 'private')),
  discoverable       INTEGER NOT NULL DEFAULT 1 CHECK (discoverable IN (0, 1)),
  show_country       INTEGER NOT NULL DEFAULT 1 CHECK (show_country IN (0, 1)),
  show_region        INTEGER NOT NULL DEFAULT 1 CHECK (show_region IN (0, 1)),
  show_skills        INTEGER NOT NULL DEFAULT 1 CHECK (show_skills IN (0, 1)),
  show_followers     INTEGER NOT NULL DEFAULT 1 CHECK (show_followers IN (0, 1)),
  allow_comments     INTEGER NOT NULL DEFAULT 1 CHECK (allow_comments IN (0, 1)),
  allow_reactions    INTEGER NOT NULL DEFAULT 1 CHECK (allow_reactions IN (0, 1)),
  allow_follows      INTEGER NOT NULL DEFAULT 1 CHECK (allow_follows IN (0, 1)),
  notify_follows     INTEGER NOT NULL DEFAULT 1 CHECK (notify_follows IN (0, 1)),
  notify_reactions   INTEGER NOT NULL DEFAULT 1 CHECK (notify_reactions IN (0, 1)),
  notify_comments    INTEGER NOT NULL DEFAULT 1 CHECK (notify_comments IN (0, 1)),
  notify_reviews     INTEGER NOT NULL DEFAULT 1 CHECK (notify_reviews IN (0, 1)),
  updated_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.user_skills (
  user_id    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  skill_id   TEXT NOT NULL REFERENCES public.skills(id),
  xp         INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level      INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 20),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, skill_id)
);
CREATE INDEX IF NOT EXISTS user_skills_skill_idx ON public.user_skills(skill_id);

-- ----------------------------------------------------------------------------
-- Achievements, evidence and reviews
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.achievements (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id         TEXT NOT NULL REFERENCES public.categories(id),
  achievement_type_id TEXT NOT NULL REFERENCES public.achievement_types(id),
  title               TEXT NOT NULL,
  description         TEXT NOT NULL,
  completion_date     TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'submitted'
                      CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected', 'more_evidence_requested', 'withdrawn')),
  is_public           INTEGER NOT NULL DEFAULT 1 CHECK (is_public IN (0, 1)),
  is_project          INTEGER NOT NULL DEFAULT 0 CHECK (is_project IN (0, 1)),
  fingerprint         TEXT NOT NULL,
  xp_awarded          INTEGER NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  ai_score            DOUBLE PRECISION,
  ai_recommendation   TEXT,
  ai_confidence       DOUBLE PRECISION,
  submitted_at        TEXT NOT NULL,
  under_review_at     TEXT,
  approved_at         TEXT,
  rejected_at         TEXT,
  withdrawn_at        TEXT,
  updated_at          TEXT NOT NULL
);
-- One active (non-rejected, non-withdrawn) submission per user + fingerprint.
CREATE UNIQUE INDEX IF NOT EXISTS achievements_active_fingerprint
  ON public.achievements(user_id, fingerprint)
  WHERE status NOT IN ('rejected', 'withdrawn');
CREATE INDEX IF NOT EXISTS achievements_user_idx ON public.achievements(user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS achievements_status_idx ON public.achievements(status, submitted_at);
CREATE INDEX IF NOT EXISTS achievements_category_idx ON public.achievements(category_id, status);
CREATE INDEX IF NOT EXISTS achievements_approved_idx ON public.achievements(approved_at);
CREATE INDEX IF NOT EXISTS achievements_project_idx ON public.achievements(user_id, is_project);

CREATE TABLE IF NOT EXISTS public.achievement_skills (
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  skill_id       TEXT NOT NULL REFERENCES public.skills(id),
  PRIMARY KEY (achievement_id, skill_id)
);

-- Private evidence metadata. File bytes live in the private `evidence` bucket
-- (or local private storage in zero-config mode); storage_path is never exposed
-- to anyone except the owner and staff, and only via short-lived signed URLs.
CREATE TABLE IF NOT EXISTS public.achievement_evidence (
  id             TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  uploaded_by    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('file', 'link')),
  label          TEXT NOT NULL DEFAULT '',
  file_name      TEXT,
  storage_path   TEXT,
  mime_type      TEXT,
  size_bytes     INTEGER,
  sha256         TEXT,
  link_url       TEXT,
  created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS evidence_achievement_idx ON public.achievement_evidence(achievement_id);

-- AI pre-assessments and human review decisions. Internal: never exposed to
-- anon/authenticated roles directly (served through the application).
CREATE TABLE IF NOT EXISTS public.achievement_reviews (
  id               TEXT PRIMARY KEY,
  achievement_id   TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  reviewer_id      TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_type    TEXT NOT NULL CHECK (reviewer_type IN ('ai', 'human', 'system')),
  action           TEXT NOT NULL CHECK (action IN ('ai_assessment', 'under_review', 'approved', 'rejected', 'more_evidence_requested', 'withdrawn', 'resubmitted', 'note')),
  scores           TEXT,
  weighted_score   DOUBLE PRECISION,
  recommendation   TEXT,
  confidence       DOUBLE PRECISION,
  missing_evidence TEXT NOT NULL DEFAULT '[]',
  fraud_indicators TEXT NOT NULL DEFAULT '[]',
  notes            TEXT NOT NULL DEFAULT '',
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reviews_achievement_idx ON public.achievement_reviews(achievement_id, created_at);

-- ----------------------------------------------------------------------------
-- XP ledger (append-only)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.xp_ledger (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount          INTEGER NOT NULL CHECK (amount <> 0),
  kind            TEXT NOT NULL CHECK (kind IN ('achievement', 'mission', 'admin_adjustment')),
  source_id       TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  verified        INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  season          TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  created_by      TEXT,
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS xp_ledger_user_idx ON public.xp_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS xp_ledger_verified_idx ON public.xp_ledger(verified, created_at);
CREATE INDEX IF NOT EXISTS xp_ledger_kind_idx ON public.xp_ledger(kind, source_id);

-- Internal guard: lets the account-deletion transaction remove ledger rows while
-- blocking every other DELETE. Never exposed through the API.
CREATE TABLE IF NOT EXISTS public.ledger_delete_guard (
  id INTEGER PRIMARY KEY CHECK (id = 1)
);

CREATE OR REPLACE FUNCTION public.xp_ledger_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND EXISTS (SELECT 1 FROM public.ledger_delete_guard WHERE id = 1) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'xp_ledger is append-only' USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS xp_ledger_no_update_delete ON public.xp_ledger;
CREATE TRIGGER xp_ledger_no_update_delete
  BEFORE UPDATE OR DELETE ON public.xp_ledger
  FOR EACH ROW EXECUTE FUNCTION public.xp_ledger_block_mutation();

-- ----------------------------------------------------------------------------
-- Social graph
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.follows (
  follower_id  TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS follows_following_idx ON public.follows(following_id);

CREATE TABLE IF NOT EXISTS public.blocks (
  blocker_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS blocks_blocked_idx ON public.blocks(blocked_id);

CREATE TABLE IF NOT EXISTS public.reactions (
  id             TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  user_id        TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type           TEXT NOT NULL CHECK (type IN ('respect', 'inspired', 'fire', 'clap')),
  created_at     TEXT NOT NULL,
  UNIQUE (achievement_id, user_id)
);
CREATE INDEX IF NOT EXISTS reactions_achievement_idx ON public.reactions(achievement_id);

CREATE TABLE IF NOT EXISTS public.comments (
  id             TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  user_id        TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body           TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 800),
  status         TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden', 'deleted')),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_achievement_idx ON public.comments(achievement_id, created_at);

CREATE TABLE IF NOT EXISTS public.leaderboard_snapshots (
  id           TEXT PRIMARY KEY,
  scope        TEXT NOT NULL,
  scope_key    TEXT NOT NULL,
  period       TEXT NOT NULL,
  metric       TEXT NOT NULL,
  entries      TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  created_by   TEXT
);
CREATE INDEX IF NOT EXISTS snapshots_scope_idx ON public.leaderboard_snapshots(scope, scope_key, generated_at DESC);

-- ----------------------------------------------------------------------------
-- Benchmark profiles (curated famous-people profiles — estimates, not members)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.public_figures (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  headline     TEXT NOT NULL,
  category     TEXT NOT NULL,
  country_code TEXT,
  bio          TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#7c3aed',
  skills       TEXT NOT NULL DEFAULT '[]',
  claim_status TEXT NOT NULL DEFAULT 'unclaimed' CHECK (claim_status IN ('unclaimed', 'claim_pending', 'claimed_verified')),
  claimed_by   TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_featured  INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.public_figure_milestones (
  id               TEXT PRIMARY KEY,
  public_figure_id TEXT NOT NULL REFERENCES public.public_figures(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  description      TEXT NOT NULL,
  period_label     TEXT NOT NULL,
  category_id      TEXT,
  estimated_xp     INTEGER NOT NULL DEFAULT 0 CHECK (estimated_xp >= 0),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS milestones_figure_idx ON public.public_figure_milestones(public_figure_id, sort_order);

CREATE TABLE IF NOT EXISTS public.public_figure_sources (
  id               TEXT PRIMARY KEY,
  public_figure_id TEXT NOT NULL REFERENCES public.public_figures(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  url              TEXT NOT NULL,
  publisher        TEXT NOT NULL DEFAULT '',
  published_label  TEXT NOT NULL DEFAULT '',
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sources_figure_idx ON public.public_figure_sources(public_figure_id);

CREATE TABLE IF NOT EXISTS public.public_figure_claims (
  id                  TEXT PRIMARY KEY,
  public_figure_id    TEXT NOT NULL REFERENCES public.public_figures(id) ON DELETE CASCADE,
  user_id             TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  relationship        TEXT NOT NULL CHECK (relationship IN ('self', 'authorized_representative')),
  statement           TEXT NOT NULL,
  contact_email       TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  reviewed_by         TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at         TEXT,
  admin_notes         TEXT NOT NULL DEFAULT '',
  created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS claims_status_idx ON public.public_figure_claims(verification_status, created_at);

-- ----------------------------------------------------------------------------
-- Notifications, reports, audit log
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  link       TEXT,
  actor_id   TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON public.notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS public.reports (
  id               TEXT PRIMARY KEY,
  reporter_id      TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_type      TEXT NOT NULL CHECK (target_type IN ('achievement', 'comment', 'profile', 'public_figure_claim')),
  target_id        TEXT NOT NULL,
  reason           TEXT NOT NULL CHECK (reason IN ('spam', 'fraud', 'harassment', 'fake_evidence', 'impersonation', 'other')),
  details          TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  resolution_notes TEXT NOT NULL DEFAULT '',
  resolved_by      TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_status_idx ON public.reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_target_idx ON public.reports(target_type, target_id);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id             TEXT PRIMARY KEY,
  actor_id       TEXT,
  actor_username TEXT,
  actor_role     TEXT,
  action         TEXT NOT NULL,
  target_type    TEXT,
  target_id      TEXT,
  metadata       TEXT NOT NULL DEFAULT '{}',
  ip             TEXT,
  user_agent     TEXT,
  created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON public.audit_logs(actor_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.audit_logs_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only' USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS audit_logs_no_update_delete ON public.audit_logs;
CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_logs_block_mutation();

-- ----------------------------------------------------------------------------
-- Missions
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.missions (
  id             TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  title          TEXT NOT NULL,
  description    TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('daily', 'weekly')),
  category       TEXT NOT NULL DEFAULT 'growth',
  xp_reward      INTEGER NOT NULL CHECK (xp_reward BETWEEN 1 AND 120),
  requires_proof INTEGER NOT NULL DEFAULT 0 CHECK (requires_proof IN (0, 1)),
  proof_hint     TEXT NOT NULL DEFAULT '',
  min_level      INTEGER NOT NULL DEFAULT 1,
  active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.user_missions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mission_id   TEXT NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  period_key   TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  proof_note   TEXT,
  proof_link   TEXT,
  completed_at TEXT,
  xp_awarded   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  UNIQUE (user_id, mission_id, period_key)
);
CREATE INDEX IF NOT EXISTS user_missions_user_idx ON public.user_missions(user_id, period_key);

-- ----------------------------------------------------------------------------
-- Local-mode tables (unused when Supabase Auth is configured; kept so the same
-- schema works for self-hosted Postgres without Supabase Auth)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL,
  window_start TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.local_users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.local_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES public.local_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  ip         TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS local_sessions_user_idx ON public.local_sessions(user_id);

CREATE TABLE IF NOT EXISTS public.password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES public.local_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL
);

-- ============================================================================
-- Row Level Security
-- ============================================================================
-- Every table in the exposed `public` schema has RLS enabled. Tables without a
-- policy below are server-only: anon/authenticated get no rows and no writes.
-- The application server connects as the table owner (DATABASE_URL) or uses
-- the service role, both of which bypass RLS.

ALTER TABLE public.platform_settings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_types       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.level_thresholds        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_settings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_skills             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_skills      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_evidence    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_reviews     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_ledger               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_delete_guard     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reactions               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_snapshots   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_figures          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_figure_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_figure_sources   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_figure_claims    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_missions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_sessions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_resets         ENABLE ROW LEVEL SECURITY;

-- Start from a clean slate: strip Supabase's default ALL grants, then grant
-- back only what each role needs. (service_role keeps its own bypass grants.)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- ---- Public reference data (read-only) -------------------------------------

GRANT SELECT ON public.categories, public.achievement_types, public.skills, public.level_thresholds, public.missions TO anon, authenticated;
GRANT SELECT ON public.public_figures, public.public_figure_milestones, public.public_figure_sources, public.leaderboard_snapshots TO anon, authenticated;

CREATE POLICY categories_public_read ON public.categories
  FOR SELECT TO anon, authenticated USING (active = 1);
CREATE POLICY achievement_types_public_read ON public.achievement_types
  FOR SELECT TO anon, authenticated USING (active = 1);
CREATE POLICY skills_public_read ON public.skills
  FOR SELECT TO anon, authenticated USING (active = 1);
CREATE POLICY level_thresholds_public_read ON public.level_thresholds
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY missions_public_read ON public.missions
  FOR SELECT TO anon, authenticated USING (active = 1);
CREATE POLICY public_figures_public_read ON public.public_figures
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY public_figure_milestones_public_read ON public.public_figure_milestones
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY public_figure_sources_public_read ON public.public_figure_sources
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY leaderboard_snapshots_public_read ON public.leaderboard_snapshots
  FOR SELECT TO anon, authenticated USING (true);

-- ---- Profiles --------------------------------------------------------------

GRANT SELECT ON public.profiles TO anon, authenticated;
-- Members may edit only presentation fields on their own row. Role, XP, level,
-- suspension and demo flags are server-managed and not grantable.
GRANT UPDATE (username, display_name, bio, avatar_url, country_code, region, is_public, interests, onboarding_completed, updated_at)
  ON public.profiles TO authenticated;

CREATE POLICY profiles_public_read ON public.profiles
  FOR SELECT TO anon, authenticated
  USING (onboarding_completed = 1 AND is_public = 1 AND is_suspended = 0);
CREATE POLICY profiles_owner_read ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid()::text);
CREATE POLICY profiles_owner_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid()::text)
  WITH CHECK (id = auth.uid()::text);

-- ---- Profile settings (owner only) -----------------------------------------

GRANT SELECT, UPDATE ON public.profile_settings TO authenticated;
CREATE POLICY profile_settings_owner_read ON public.profile_settings
  FOR SELECT TO authenticated USING (profile_id = auth.uid()::text);
CREATE POLICY profile_settings_owner_update ON public.profile_settings
  FOR UPDATE TO authenticated
  USING (profile_id = auth.uid()::text)
  WITH CHECK (profile_id = auth.uid()::text);

-- ---- Skills XP (read-only; written by the XP engine only) ------------------

GRANT SELECT ON public.user_skills TO anon, authenticated;
CREATE POLICY user_skills_public_read ON public.user_skills
  FOR SELECT TO anon, authenticated
  USING (
    user_id = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_skills.user_id AND p.onboarding_completed = 1 AND p.is_public = 1 AND p.is_suspended = 0
    )
  );

-- ---- Achievements ----------------------------------------------------------

GRANT SELECT ON public.achievements TO anon, authenticated;
GRANT INSERT, UPDATE ON public.achievements TO authenticated;

CREATE POLICY achievements_public_read ON public.achievements
  FOR SELECT TO anon, authenticated
  USING (
    status = 'approved' AND is_public = 1
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = achievements.user_id AND p.is_suspended = 0)
  );
CREATE POLICY achievements_owner_read ON public.achievements
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);
-- Direct inserts are always unverified submissions: no XP, no AI verdict, no approval timestamps.
CREATE POLICY achievements_owner_insert ON public.achievements
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()::text
    AND status = 'submitted'
    AND xp_awarded = 0
    AND ai_score IS NULL AND ai_recommendation IS NULL AND ai_confidence IS NULL
    AND approved_at IS NULL AND rejected_at IS NULL AND under_review_at IS NULL
  );
-- Owners may edit or withdraw while a submission is still open; never set XP or approve.
CREATE POLICY achievements_owner_update ON public.achievements
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid()::text AND status IN ('submitted', 'more_evidence_requested'))
  WITH CHECK (
    user_id = auth.uid()::text
    AND xp_awarded = 0
    AND status IN ('submitted', 'more_evidence_requested', 'withdrawn')
  );

GRANT SELECT ON public.achievement_skills TO anon, authenticated;
CREATE POLICY achievement_skills_public_read ON public.achievement_skills
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.achievements a
      JOIN public.profiles p ON p.id = a.user_id
      WHERE a.id = achievement_skills.achievement_id
        AND a.status = 'approved' AND a.is_public = 1 AND p.is_suspended = 0
    )
  );

-- Evidence metadata: owner may see rows they uploaded; nobody else (staff read
-- through the server). No client writes — uploads go through validated routes.
GRANT SELECT ON public.achievement_evidence TO authenticated;
CREATE POLICY achievement_evidence_owner_read ON public.achievement_evidence
  FOR SELECT TO authenticated
  USING (
    uploaded_by = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.achievements a WHERE a.id = achievement_evidence.achievement_id AND a.user_id = auth.uid()::text)
  );

-- achievement_reviews: no grants, no policies (server-only).

-- ---- XP ledger (owner can read; nobody can write) --------------------------

GRANT SELECT ON public.xp_ledger TO authenticated;
CREATE POLICY xp_ledger_owner_read ON public.xp_ledger
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);

-- ---- Social graph ----------------------------------------------------------

GRANT SELECT ON public.follows TO anon, authenticated;
GRANT INSERT, DELETE ON public.follows TO authenticated;
CREATE POLICY follows_public_read ON public.follows
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY follows_owner_insert ON public.follows
  FOR INSERT TO authenticated WITH CHECK (follower_id = auth.uid()::text);
CREATE POLICY follows_owner_delete ON public.follows
  FOR DELETE TO authenticated USING (follower_id = auth.uid()::text);

-- Blocks are private to the blocker.
GRANT SELECT, INSERT, DELETE ON public.blocks TO authenticated;
CREATE POLICY blocks_owner_read ON public.blocks
  FOR SELECT TO authenticated USING (blocker_id = auth.uid()::text);
CREATE POLICY blocks_owner_insert ON public.blocks
  FOR INSERT TO authenticated WITH CHECK (blocker_id = auth.uid()::text);
CREATE POLICY blocks_owner_delete ON public.blocks
  FOR DELETE TO authenticated USING (blocker_id = auth.uid()::text);

-- Reactions: readable on publicly visible achievements; members manage their own.
GRANT SELECT ON public.reactions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reactions TO authenticated;
CREATE POLICY reactions_public_read ON public.reactions
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.achievements a
      JOIN public.profiles p ON p.id = a.user_id
      WHERE a.id = reactions.achievement_id
        AND a.status = 'approved' AND a.is_public = 1 AND p.is_suspended = 0
    )
  );
CREATE POLICY reactions_owner_insert ON public.reactions
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY reactions_owner_update ON public.reactions
  FOR UPDATE TO authenticated USING (user_id = auth.uid()::text) WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY reactions_owner_delete ON public.reactions
  FOR DELETE TO authenticated USING (user_id = auth.uid()::text);

-- Comments: visible comments on public achievements are readable; authors edit their own.
GRANT SELECT ON public.comments TO anon, authenticated;
GRANT INSERT, UPDATE ON public.comments TO authenticated;
CREATE POLICY comments_public_read ON public.comments
  FOR SELECT TO anon, authenticated
  USING (
    status = 'visible'
    AND EXISTS (
      SELECT 1 FROM public.achievements a
      JOIN public.profiles p ON p.id = a.user_id
      WHERE a.id = comments.achievement_id
        AND a.status = 'approved' AND a.is_public = 1 AND p.is_suspended = 0
    )
  );
CREATE POLICY comments_author_read ON public.comments
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY comments_author_insert ON public.comments
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid()::text AND status = 'visible');
CREATE POLICY comments_author_update ON public.comments
  FOR UPDATE TO authenticated USING (user_id = auth.uid()::text) WITH CHECK (user_id = auth.uid()::text);

-- ---- Public figure claims (members submit and read their own) --------------

GRANT SELECT, INSERT ON public.public_figure_claims TO authenticated;
CREATE POLICY claims_owner_read ON public.public_figure_claims
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY claims_owner_insert ON public.public_figure_claims
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()::text AND verification_status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL);

-- ---- Notifications (owner only) --------------------------------------------

GRANT SELECT, UPDATE (read_at) ON public.notifications TO authenticated;
CREATE POLICY notifications_owner_read ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY notifications_owner_update ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()::text) WITH CHECK (user_id = auth.uid()::text);

-- ---- Reports (members file and read their own; staff work the queue) -------

GRANT SELECT, INSERT ON public.reports TO authenticated;
CREATE POLICY reports_reporter_read ON public.reports
  FOR SELECT TO authenticated USING (reporter_id = auth.uid()::text);
CREATE POLICY reports_reporter_insert ON public.reports
  FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid()::text AND status = 'open' AND resolved_by IS NULL);

-- ---- Missions progress (owner can read; completion goes through the server) -

GRANT SELECT ON public.user_missions TO authenticated;
CREATE POLICY user_missions_owner_read ON public.user_missions
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);

-- ---- Server-only tables (explicitly no grants / no policies) ---------------
-- platform_settings, achievement_reviews, ledger_delete_guard, audit_logs,
-- rate_limits, local_users, local_sessions, password_resets.
-- (REVOKE ALL above already removed anon/authenticated access; RLS default-denies.)

-- ============================================================================
-- Private evidence bucket (Supabase Storage)
-- ============================================================================
-- The bucket is private: no storage.objects policies are created for anon or
-- authenticated, so only the service role (used by the server to upload and to
-- mint short-lived signed URLs) can read or write objects. The size limit and
-- MIME allow-list mirror the server-side validation in src/server/evidence-files.ts.

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('evidence', 'evidence', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO UPDATE
      SET public = EXCLUDED.public,
          file_size_limit = EXCLUDED.file_size_limit,
          allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END $$;
