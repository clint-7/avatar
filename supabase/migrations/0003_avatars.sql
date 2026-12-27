-- ============================================================================
-- 0003_avatars.sql — AVATAR identity system
-- ============================================================================
-- Adds the `user_avatars` table that stores each member's avatar look:
--   mode          'illustrated' (composable SVG portrait) or 'photo' (uploaded picture)
--   config        JSON of the illustrated layers (skin, hair, hair_color, outfit,
--                 accessory, background, frame, effect)
--   frame/effect  active frame + effect (also applied on top of photos)
--   photo_path    object key in the private `evidence` storage bucket, under
--                 `avatars/<user id>/<uuid>.<ext>` (validated JPG/PNG/WebP, <= 4 MB)
--
-- The chosen look is also denormalised into `profiles.avatar_url` as a token:
--   art:v1:<skin>.<hair>.<hairColor>.<outfit>.<accessory>.<background>.<frame>.<effect>
--   photo:v1:<userId>:<versionMs>:<frame>.<effect>
-- so every existing query that selects `avatar_url` renders the full avatar
-- without joins.
--
-- Security model
--   * The app connects with DATABASE_URL as the table owner (bypasses RLS).
--   * RLS below is defence in depth for the anon/authenticated PostgREST roles:
--     authenticated members may read only their own avatar row; all writes go
--     through server routes (which enforce unlock rules, magic-byte validation,
--     rate limits and audit logging).
--   * Photos are stored in the existing private `evidence` bucket (no public
--     access, no storage.objects policies for anon/authenticated). The server
--     serves them through GET /api/avatar/photo/[userId] after a visibility
--     check (public profile, follower-only, owner or staff).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_avatars (
  user_id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'illustrated' CHECK (mode IN ('illustrated', 'photo')),
  config TEXT NOT NULL DEFAULT '{}',
  frame TEXT NOT NULL DEFAULT 'none',
  effect TEXT NOT NULL DEFAULT 'none',
  photo_path TEXT,
  photo_mime TEXT,
  photo_updated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE public.user_avatars ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_avatars FROM anon, authenticated;
GRANT SELECT ON public.user_avatars TO authenticated;

CREATE POLICY user_avatars_owner_read ON public.user_avatars
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
