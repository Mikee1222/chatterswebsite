-- Lookalike Lists: one separate list of reference accounts per creator.
-- The researcher builds it; when a researcher is replaced the new one inherits the list.
-- Rows are never deleted: an account that stopped producing winners is marked 'dead',
-- so the next researcher does not look it up again.

CREATE TABLE IF NOT EXISTS public.lookalike_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id text NOT NULL,
  platform text NOT NULL DEFAULT 'instagram'
    CHECK (platform IN ('instagram', 'tiktok')),
  -- Stored without the leading @, lowercase.
  username text NOT NULL,
  profile_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'dead')),
  note text NOT NULL DEFAULT '',
  added_by_id text NOT NULL DEFAULT '',
  added_by_name text NOT NULL DEFAULT '',
  updated_by_id text NOT NULL DEFAULT '',
  updated_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Lists are independent per creator; a username is unique only within one creator + platform.
CREATE UNIQUE INDEX IF NOT EXISTS lookalike_accounts_model_platform_username_uidx
  ON public.lookalike_accounts (model_id, platform, username);

CREATE INDEX IF NOT EXISTS lookalike_accounts_model_status_idx
  ON public.lookalike_accounts (model_id, status);

-- Weekly "the list is up to date" confirmations (history is kept).
CREATE TABLE IF NOT EXISTS public.lookalike_list_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id text NOT NULL,
  reviewed_by_id text NOT NULL DEFAULT '',
  reviewed_by_name text NOT NULL DEFAULT '',
  active_count integer NOT NULL DEFAULT 0,
  dead_count integer NOT NULL DEFAULT 0,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lookalike_list_reviews_model_idx
  ON public.lookalike_list_reviews (model_id, reviewed_at DESC);

ALTER TABLE public.lookalike_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lookalike_list_reviews ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  REVOKE ALL ON TABLE public.lookalike_accounts FROM anon, authenticated;
  REVOKE ALL ON TABLE public.lookalike_list_reviews FROM anon, authenticated;
EXCEPTION WHEN undefined_object THEN
  NULL;
END $$;

COMMENT ON TABLE public.lookalike_accounts IS
  'Per-creator lookalike (reference) accounts the researcher watches (service-role only).';
COMMENT ON TABLE public.lookalike_list_reviews IS
  'Weekly confirmations that a creator''s lookalike list is up to date (service-role only).';
