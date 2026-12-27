/**
 * Local SQLite schema. Mirrors supabase/migrations/0001_initial_schema.sql.
 * Timestamps are ISO-8601 UTC strings; booleans are integers 0/1; JSON is TEXT.
 */
export const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'sparkles',
  color TEXT NOT NULL DEFAULT '#8b5cf6',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS achievement_types (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_xp INTEGER NOT NULL CHECK (base_xp BETWEEN 10 AND 10000),
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS achievement_types_category_idx ON achievement_types(category_id);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'sparkles',
  color TEXT NOT NULL DEFAULT '#a78bfa',
  branch TEXT NOT NULL DEFAULT 'general',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS level_thresholds (
  level INTEGER PRIMARY KEY CHECK (level BETWEEN 1 AND 100),
  xp_required INTEGER NOT NULL UNIQUE CHECK (xp_required >= 0)
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT 'preset:violet',
  country_code TEXT,
  region TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','reviewer','moderator','admin')),
  total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
  verified_xp INTEGER NOT NULL DEFAULT 0 CHECK (verified_xp >= 0 AND verified_xp <= total_xp),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  is_public INTEGER NOT NULL DEFAULT 1,
  is_suspended INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  interests TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS profiles_verified_xp_idx ON profiles(verified_xp DESC);
CREATE INDEX IF NOT EXISTS profiles_country_idx ON profiles(country_code);
CREATE INDEX IF NOT EXISTS profiles_region_idx ON profiles(region);

CREATE TABLE IF NOT EXISTS profile_settings (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  profile_visibility TEXT NOT NULL DEFAULT 'public' CHECK (profile_visibility IN ('public','followers','private')),
  discoverable INTEGER NOT NULL DEFAULT 1,
  show_country INTEGER NOT NULL DEFAULT 1,
  show_region INTEGER NOT NULL DEFAULT 1,
  show_skills INTEGER NOT NULL DEFAULT 1,
  show_followers INTEGER NOT NULL DEFAULT 1,
  allow_comments INTEGER NOT NULL DEFAULT 1,
  allow_reactions INTEGER NOT NULL DEFAULT 1,
  allow_follows INTEGER NOT NULL DEFAULT 1,
  notify_follows INTEGER NOT NULL DEFAULT 1,
  notify_reactions INTEGER NOT NULL DEFAULT 1,
  notify_comments INTEGER NOT NULL DEFAULT 1,
  notify_reviews INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_avatars (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'illustrated' CHECK (mode IN ('illustrated','photo')),
  config TEXT NOT NULL DEFAULT '{}',
  frame TEXT NOT NULL DEFAULT 'none',
  effect TEXT NOT NULL DEFAULT 'none',
  photo_path TEXT,
  photo_mime TEXT,
  photo_updated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_skills (
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 20),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, skill_id)
);
CREATE INDEX IF NOT EXISTS user_skills_skill_idx ON user_skills(skill_id);

CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  achievement_type_id TEXT NOT NULL REFERENCES achievement_types(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  completion_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','under_review','approved','rejected','more_evidence_requested','withdrawn')),
  is_public INTEGER NOT NULL DEFAULT 1,
  is_project INTEGER NOT NULL DEFAULT 0,
  fingerprint TEXT NOT NULL,
  xp_awarded INTEGER NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  ai_score REAL,
  ai_recommendation TEXT,
  ai_confidence REAL,
  submitted_at TEXT NOT NULL,
  under_review_at TEXT,
  approved_at TEXT,
  rejected_at TEXT,
  withdrawn_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS achievements_active_fingerprint ON achievements(user_id, fingerprint) WHERE status NOT IN ('rejected','withdrawn');
CREATE INDEX IF NOT EXISTS achievements_user_idx ON achievements(user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS achievements_status_idx ON achievements(status, submitted_at);
CREATE INDEX IF NOT EXISTS achievements_category_idx ON achievements(category_id, status);
CREATE INDEX IF NOT EXISTS achievements_approved_idx ON achievements(approved_at);
CREATE INDEX IF NOT EXISTS achievements_project_idx ON achievements(user_id, is_project);

CREATE TABLE IF NOT EXISTS achievement_skills (
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id),
  PRIMARY KEY (achievement_id, skill_id)
);

CREATE TABLE IF NOT EXISTS achievement_evidence (
  id TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('file','link')),
  label TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  storage_path TEXT,
  mime_type TEXT,
  size_bytes INTEGER,
  sha256 TEXT,
  link_url TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS evidence_achievement_idx ON achievement_evidence(achievement_id);

CREATE TABLE IF NOT EXISTS achievement_reviews (
  id TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  reviewer_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  reviewer_type TEXT NOT NULL CHECK (reviewer_type IN ('ai','human','system')),
  action TEXT NOT NULL CHECK (action IN ('ai_assessment','under_review','approved','rejected','more_evidence_requested','withdrawn','resubmitted','note')),
  scores TEXT,
  weighted_score REAL,
  recommendation TEXT,
  confidence REAL,
  missing_evidence TEXT NOT NULL DEFAULT '[]',
  fraud_indicators TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reviews_achievement_idx ON achievement_reviews(achievement_id, created_at);

CREATE TABLE IF NOT EXISTS xp_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount <> 0),
  kind TEXT NOT NULL CHECK (kind IN ('achievement','mission','admin_adjustment')),
  source_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0,1)),
  season TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS xp_ledger_user_idx ON xp_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS xp_ledger_verified_idx ON xp_ledger(verified, created_at);
CREATE INDEX IF NOT EXISTS xp_ledger_kind_idx ON xp_ledger(kind, source_id);

-- Internal guard: lets the account-deletion transaction remove ledger rows while
-- blocking every other DELETE. The table is never exposed through the API.
CREATE TABLE IF NOT EXISTS ledger_delete_guard (
  id INTEGER PRIMARY KEY CHECK (id = 1)
);

CREATE TRIGGER IF NOT EXISTS xp_ledger_no_update
BEFORE UPDATE ON xp_ledger
BEGIN
  SELECT RAISE(ABORT, 'xp_ledger is append-only');
END;

CREATE TRIGGER IF NOT EXISTS xp_ledger_no_delete
BEFORE DELETE ON xp_ledger
WHEN NOT EXISTS (SELECT 1 FROM ledger_delete_guard WHERE id = 1)
BEGIN
  SELECT RAISE(ABORT, 'xp_ledger is append-only');
END;

CREATE TABLE IF NOT EXISTS follows (
  follower_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS follows_following_idx ON follows(following_id);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS blocks_blocked_idx ON blocks(blocked_id);

CREATE TABLE IF NOT EXISTS reactions (
  id TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('respect','inspired','fire','clap')),
  created_at TEXT NOT NULL,
  UNIQUE (achievement_id, user_id)
);
CREATE INDEX IF NOT EXISTS reactions_achievement_idx ON reactions(achievement_id);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 800),
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','hidden','deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_achievement_idx ON comments(achievement_id, created_at);

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  period TEXT NOT NULL,
  metric TEXT NOT NULL,
  entries TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS snapshots_scope_idx ON leaderboard_snapshots(scope, scope_key, generated_at DESC);

CREATE TABLE IF NOT EXISTS public_figures (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  headline TEXT NOT NULL,
  category TEXT NOT NULL,
  country_code TEXT,
  bio TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#7c3aed',
  skills TEXT NOT NULL DEFAULT '[]',
  claim_status TEXT NOT NULL DEFAULT 'unclaimed' CHECK (claim_status IN ('unclaimed','claim_pending','claimed_verified')),
  claimed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  is_featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public_figure_milestones (
  id TEXT PRIMARY KEY,
  public_figure_id TEXT NOT NULL REFERENCES public_figures(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  period_label TEXT NOT NULL,
  category_id TEXT,
  estimated_xp INTEGER NOT NULL DEFAULT 0 CHECK (estimated_xp >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS milestones_figure_idx ON public_figure_milestones(public_figure_id, sort_order);

CREATE TABLE IF NOT EXISTS public_figure_sources (
  id TEXT PRIMARY KEY,
  public_figure_id TEXT NOT NULL REFERENCES public_figures(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT '',
  published_label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sources_figure_idx ON public_figure_sources(public_figure_id);

CREATE TABLE IF NOT EXISTS public_figure_claims (
  id TEXT PRIMARY KEY,
  public_figure_id TEXT NOT NULL REFERENCES public_figures(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL CHECK (relationship IN ('self','authorized_representative')),
  statement TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending','approved','rejected')),
  reviewed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS claims_status_idx ON public_figure_claims(verification_status, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT,
  actor_id TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('achievement','comment','profile','public_figure_claim')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('spam','fraud','harassment','fake_evidence','impersonation','other')),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  resolution_notes TEXT NOT NULL DEFAULT '',
  resolved_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_target_idx ON reports(target_type, target_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_username TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs(actor_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

CREATE TRIGGER IF NOT EXISTS audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

CREATE TABLE IF NOT EXISTS missions (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('daily','weekly')),
  category TEXT NOT NULL DEFAULT 'growth',
  xp_reward INTEGER NOT NULL CHECK (xp_reward BETWEEN 1 AND 120),
  requires_proof INTEGER NOT NULL DEFAULT 0,
  proof_hint TEXT NOT NULL DEFAULT '',
  min_level INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_missions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  mission_id TEXT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')),
  proof_note TEXT,
  proof_link TEXT,
  completed_at TEXT,
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, mission_id, period_key)
);
CREATE INDEX IF NOT EXISTS user_missions_user_idx ON user_missions(user_id, period_key);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS local_sessions_user_idx ON local_sessions(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
`;
