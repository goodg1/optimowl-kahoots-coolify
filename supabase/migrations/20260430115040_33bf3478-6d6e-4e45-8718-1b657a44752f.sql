-- Cache niche-date suggestions to avoid repeated AI calls
CREATE TABLE public.niche_date_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  niche TEXT NOT NULL,
  region TEXT NOT NULL,
  month_key TEXT NOT NULL,
  dates JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (niche, region, month_key)
);
ALTER TABLE public.niche_date_cache ENABLE ROW LEVEL SECURITY;
-- No policies: server-only via service role

-- Track generation runs
CREATE TABLE public.calendar_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  created_by UUID NOT NULL,
  input JSONB NOT NULL,
  proposal JSONB NOT NULL DEFAULT '[]'::jsonb,
  committed_post_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.calendar_generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "calgen select members" ON public.calendar_generations
  FOR SELECT TO authenticated
  USING (is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "calgen insert editor+" ON public.calendar_generations
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid() AND
    has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[])
  );

CREATE POLICY "calgen update editor+" ON public.calendar_generations
  FOR UPDATE TO authenticated
  USING (has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]))
  WITH CHECK (has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

CREATE POLICY "calgen delete editor+" ON public.calendar_generations
  FOR DELETE TO authenticated
  USING (has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

CREATE TRIGGER calgen_updated_at
  BEFORE UPDATE ON public.calendar_generations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX idx_calgen_workspace ON public.calendar_generations(workspace_id, created_at DESC);