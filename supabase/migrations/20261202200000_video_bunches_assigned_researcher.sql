-- Winner sourcing: assign a researcher per bunch.
-- A researcher (winner_sourcing:submit only) sees and fills only the bunches assigned to them.
-- Bunches with no researcher stay visible to every researcher, so nothing disappears on deploy.

ALTER TABLE public.video_bunches
  ADD COLUMN IF NOT EXISTS assigned_researcher_id text,
  ADD COLUMN IF NOT EXISTS assigned_researcher_name text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_video_bunches_assigned_researcher
  ON public.video_bunches (assigned_researcher_id);

COMMENT ON COLUMN public.video_bunches.assigned_researcher_id IS
  'Researcher who fills this bunch. Empty = any researcher with winner_sourcing:submit can see and fill it.';
